import {importTable, spreadsheet} from '../engine-studio/reconcile.mjs';

const LIMIT = 2 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_FINDINGS = 125000;
const STATES = new Set(['in_stock', 'out_of_stock', 'preorder', 'backorder']);
// Active alphabetic codes from SIX (ISO 4217 Maintenance Agency), List One dated 2026-09-17.
// Test/no-currency markers are not prices. This is not a Google country-eligibility list.
const CURRENCY_CODES = new Set((
 'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BOV BRL BSD BTN BWP BYN BZD ' +
 'CAD CDF CHE CHF CHW CLF CLP CNY COP COU CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP ' +
 'GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR ' +
 'KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN ' +
 'MXV MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD ' +
 'SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX ' +
 'USD USN UYI UYU UYW UZS VED VES VND VUV WST XAD XAF XAG XAU XBA XBB XBC XBD XCD XCG XDR XOF XPD ' +
 'XPF XPT XSU XUA YER ZAR ZMW ZWG'
).split(' '));
const WATCH = ['price', 'sale_price', 'availability', 'availability_date', 'link', 'image_link', 'gtin'];
const trimmed = value => String(value ?? '').trim();
const clip = (value, max = 180) => {
 const s = String(value ?? '');
 return s.length > max ? s.slice(0,max - 1) + '…' : s;
};
const URL_DATA_SPEC = 'https://support.google.com/merchants/answer/7052112';

export const spec = {
 id:'feed-change-auditor',
 title:'Google Shopping Feed Change Auditor',
 category:'Marketing',
 description:'Compare two Merchant Center CSV or TSV exports. Find new and fixed problems, changed prices and stock status, and rows whose IDs cannot be paired.',
 keywords:'google shopping merchant center compare product feed csv tsv fixes disapproval gtin stock price audit catalog',
 instructions:[
  'Use earlier and later exports for the same product catalog. Retain the Google column names such as id, title, description, link, image_link, price and availability.',
  'Compare up to 5,000 products and 2 MiB per file. IDs are matched exactly after trimming surrounding spaces. Duplicate IDs are not paired.',
  'This checks selected rules locally, including calendar and currency-code formats. It does not visit your URLs, verify GTIN ownership or a currency’s availability in each market, or predict Google approval.'
 ],
 files:[
  {id:'earlier',label:'Earlier product feed',accept:'.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain',maxMiB:2},
  {id:'later',label:'Later product feed',accept:'.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain',maxMiB:2}
 ],
 fields:[{id:'currency',label:'Expected currency (optional)',type:'text',value:'',placeholder:'USD',help:'Adds a review flag when a price uses a different currency. Each price is also checked against the local ISO currency-code list.'}],
 action:'Compare feeds',
 references:[['Google product data specification',URL_DATA_SPEC],['Google GTIN requirements','https://support.google.com/merchants/answer/6324461'],['Google availability date format','https://support.google.com/merchants/answer/6324470']]
};

// Use decimal strings so formatting alone (09.00 vs 9.0) is not a price change.
function parsePrice(value){
 const m = /^(\d{1,18})(?:\.(\d{1,12}))?[ \t]+([A-Z]{3})$/.exec(value);
 if(!m) return null;
 const [_,integer,fraction = '',currency] = m;
 const whole = integer.replace(/^0+(?=\d)/,'');
 const significant = fraction.replace(/0+$/,'');
 return {
  currency, knownCurrency:CURRENCY_CODES.has(currency),digits:fraction.length,
  magnitude:BigInt(integer) * 1000000000000n + BigInt(fraction.padEnd(12,'0')),
  key:whole + (significant ? '.' + significant : '') + ' ' + currency
 };
}
function validAvailabilityDate(value){
 // Merchant Center accepts a date-only form; a supplied date/time must be a real
 // calendar value with a bounded zone offset, rather than just nonempty text.
 const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?: ?(Z|([+-])(\d{2}):?(\d{2})))?)?$/.exec(value);
 if(!m)return false;
 const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
 if(!year||month<1||month>12||day<1)return false;
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
 if(day>days||Number(m[4]??0)>23||Number(m[5]??0)>59||Number(m[6]??0)>59)return false;
 const hours=Number(m[9]??0),minutes=Number(m[10]??0);
 return hours<=14&&minutes<=59&&(hours!==14||minutes===0);
}
function webUrl(value){
 if(value.length > 2000 || !/^https?:\/\//i.test(value) || /\s/u.test(value)) return false;
 try {
  const u = new URL(value);
  return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname && !u.username && !u.password;
 } catch { return false; }
}
function gtinCheck(token){
 const s = token.replace(/[ -]/g,'');
 if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(s)) return false;
 let sum = 0;
 for(let i = s.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) sum += Number(s[i]) * weight;
 return (10 - sum % 10) % 10 === Number(s.at(-1));
}
function selectValues(table){
 const indices = new Map(table.headers.map((key,i) => [key,i]));
 const names = [...new Set(['id','title','structured_title','description','structured_description','link','image_link','availability','availability_date','price','sale_price','gtin',...WATCH])];
 const columns = names.map(name => [name,indices.get(name)]);
 const products = new Map(), blanks = [];
 for(const row of table.rows){
  const values = Object.fromEntries(columns.map(([name,index]) => [name, trimmed(row.values[index])]));
  const record = {row:row.record,id:values.id,values};
  if(!values.id){blanks.push(record);continue;}
  const entries=products.get(values.id);
  if(entries) entries.push(record);
  else products.set(values.id,[record]);
 }
 return {indices,products,blanks,length:table.rows.length};
}
function findings(product, currency){
 const out = new Map();
 const v = product.values;
 function flag(key,field,level,detail,action){out.set(key,{field,level,detail,action});}
 const textFields = [['title','structured_title',150],['description','structured_description',5000]];
 for(const [field, alternative, max] of textFields){
  if(!v[field]&&!v[alternative]) flag(field+'-missing',field,'Needs fix','Required text is blank.','Supply '+field+' or '+alternative+' for this product.');
  else if(v[field]&&Array.from(v[field]).length>max) flag(field+'-long',field,'Needs fix','Plain text exceeds '+max+' characters.','Shorten '+field+' to at most '+max+' characters.');
 }
 if(Array.from(product.id).length>50) flag('id-long','id','Needs fix','ID exceeds 50 characters.','Review the upstream ID with your team. Changing a published ID may break its history.');
 for(const field of ['link','image_link']){
  if(!v[field]||!webUrl(v[field])) flag(field+(v[field]?'-invalid':'-missing'),field,'Needs fix',v[field]?'Not an absolute HTTP(S) URL.':'Required URL is blank.','Provide a direct, absolute HTTP(S) URL without embedded credentials.');
 }
 if(!STATES.has(v.availability)) flag('availability'+(v.availability?'-invalid':'-missing'),'availability','Needs fix',v.availability?'Unsupported availability value.':'Required availability is blank.','Use in_stock, out_of_stock, preorder or backorder.');
 if((v.availability==='backorder'||v.availability==='preorder')&&!v.availability_date) flag('availability-date-missing','availability_date','Needs fix','No availability date for '+v.availability+'.','Add the expected availability date and confirm it matches the landing page.');
 else if(v.availability_date&&!validAvailabilityDate(v.availability_date)) flag('availability-date-invalid','availability_date','Needs fix','Invalid calendar date, time, or time zone.','Use a real ISO date such as 2027-02-28 or 2027-02-28T10:00-0500.');
 const regular=parsePrice(v.price), sale=parsePrice(v.sale_price);
 for(const [field,p] of [['price',regular],['sale_price',sale]]){
  if(field==='sale_price'&&!v[field]) continue;
  if(!p){flag(field+(v[field]?'-invalid':'-missing'),field,'Needs fix',v[field]?'Price is not in amount + three-letter currency format.':'Required regular price is blank.','Use a decimal amount, a space and a three-letter uppercase currency code, for example 12.50 USD.'); continue;}
  if(!p.knownCurrency){flag(field+'-unknown-currency',field,'Needs fix','Unknown or unsupported ISO 4217 currency code: '+p.currency+'.','Use the valid currency code for this offer, such as USD or JPY.');continue;}
  if(p.magnitude===0n) flag(field+'-zero',field,'Review','Zero price: accepted only in restricted use cases.','Confirm Google supports zero for your offer type.');
  if(p.digits>2) flag(field+'-precision',field,'Review','More than two decimal digits may be rounded by Google.','Review the price Google will display.');
  if(currency&&currency!==p.currency) flag(field+'-currency',field,'Review','Price currency is not '+currency+'.','Check currency against the destination and the landing page.');
 }
 if(regular?.knownCurrency&&sale?.knownCurrency){
  if(regular.currency!==sale.currency) flag('sale-currency','sale_price','Needs fix','Sale and regular prices use different currencies.','Use the same currency for both prices.');
  else if(sale.magnitude>=regular.magnitude) flag('sale-comparison','sale_price','Needs fix','Sale price is not lower than the regular price.','Lower the sale price or remove it if there is no sale.');
 }
 if(v.gtin){
  const codes=v.gtin.split(',').map(trimmed);
  if(!codes.every(gtinCheck)) flag('gtin-invalid','gtin','Needs fix','A supplied GTIN has an unsupported length, invalid characters or a failed check digit.','Verify your supplier or GS1 identifier; this tool cannot confirm assignment or eligibility.');
 }
 return out;
}
function comparable(field, value){
 return ['price','sale_price'].includes(field) ? parsePrice(value)?.key ?? value : value;
}
const HEAD=['Status','Priority','Product ID','Field','Earlier record','Later record','Details','Earlier value','Later value','Fix or follow-up'];
const PRIORITY=['New issue','Ambiguous ID','Resolved issue','Changed value','Added product','Removed product','Existing issue'];

export function compareFeeds(earlierText,laterText,currency=''){
 if(typeof currency !== 'string' || (currency && !CURRENCY_CODES.has(currency))) throw Error('Use three uppercase letters from the ISO 4217 list for the expected currency, for example USD.');
 function read(text,label){
  try {
   const table=importTable(text);
   if(!table.headers.includes('id')) throw Error('A Google product id column is required.');
   if(table.rows.length>MAX_ROWS) throw Error('This preview accepts up to 5,000 product records per feed.');
   return selectValues(table);
  } catch(e){throw Error(label+' feed: '+e.message);}
 }
 const early=read(earlierText,'Earlier'), later=read(laterText,'Later');
 const groups=Object.fromEntries(PRIORITY.map(key=>[key,[]]));
 const counts={earlier:early.length,later:later.length,newIssues:0,resolvedIssues:0,existingIssues:0,changedProducts:0,priceChanges:0,availabilityChanges:0,added:0,removed:0,ambiguousRows:0};
 let size=0;
 function note(status,level,id,field,before,after,detail,oldValue='',newValue='',fix=''){
  if(++size>MAX_FINDINGS) throw Error('This comparison has too many findings. Split the two exports into matching smaller groups.');
  groups[status].push([status,level,clip(id),field,before?.row??'',after?.row??'',detail,clip(oldValue),clip(newValue),fix]);
 }
 for(const [label,ds] of [['Earlier',early],['Later',later]]){
  for(const x of ds.blanks){
   counts.ambiguousRows++;
   note('Ambiguous ID','Needs fix','','id',label==='Earlier'?x:null,label==='Later'?x:null,label+' record has no ID. It was not paired.','','','Set a unique product ID in the source feed.');
  }
 }
 for(const id of new Set([...early.products.keys(),...later.products.keys()])){
  const a=early.products.get(id)??[], b=later.products.get(id)??[];
  if(a.length>1||b.length>1){
   counts.ambiguousRows+=a.length+b.length;
   const detail='Duplicate ID group ('+a.length+' earlier, '+b.length+' later). None were paired.';
   for(const x of a)note('Ambiguous ID','Needs fix',id,'id',x,null,detail,'','','Keep one unique ID per product, then compare again.');
   for(const x of b)note('Ambiguous ID','Needs fix',id,'id',null,x,detail,'','','Keep one unique ID per product, then compare again.');
   continue;
  }
  const lhs=a[0],rhs=b[0];
  if(!rhs){
   counts.removed++;
   note('Removed product','Review',id,'id',lhs,null,'ID is absent from the later feed.','','','Confirm the product was intentionally removed from this export.');
   continue;
  }
  if(!lhs){
   counts.added++;
   note('Added product','Info',id,'id',null,rhs,'ID appears only in the later feed.');
  }
  const oldProblems=lhs?findings(lhs,currency):new Map(), newProblems=findings(rhs,currency);
  for(const [key,item] of newProblems){
   const now=!oldProblems.has(key);
   counts[now?'newIssues':'existingIssues']++;
   note(now?'New issue':'Existing issue',item.level,id,item.field,lhs,rhs,item.detail,
    Object.hasOwn(lhs?.values??{},item.field)?lhs.values[item.field]:'',
    rhs.values[item.field]??'',item.action);
  }
  for(const [key,item] of oldProblems){
   if(newProblems.has(key))continue;
   counts.resolvedIssues++;
   note('Resolved issue','Info',id,item.field,lhs,rhs,'Earlier check no longer flags this field: '+item.detail,lhs.values[item.field]??'',rhs.values[item.field]??'');
  }
  if(!lhs)continue;
  let altered=false;
  for(const field of WATCH){
   // A field introduced only in one export is assessed by validation, not a fabricated value history.
   if(!early.indices.has(field)||!later.indices.has(field))continue;
   const previous=lhs.values[field], current=rhs.values[field];
   if(comparable(field,previous)===comparable(field,current))continue;
   altered=true;
   if(field==='price'||field==='sale_price')counts.priceChanges++;
   if(field==='availability')counts.availabilityChanges++;
   note('Changed value','Review',id,field,lhs,rhs,'Tracked field changed between matching IDs.',previous,current,'Verify the change was intentional.');
  }
  if(altered)counts.changedProducts++;
 }
 return {counts,rows:PRIORITY.flatMap(key=>groups[key]),headers:HEAD};
}

async function textOf(files,id,label){
 const file=files?.[id]?.[0];
 if(!(file instanceof Blob)||!file.size)throw Error('Choose the '+label+' feed.');
 if(file.size>LIMIT)throw Error('The '+label+' feed exceeds 2 MiB. Compare smaller matching sets.');
 try { return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
 catch { throw Error('The '+label+' feed is not valid UTF-8. Re-export it as UTF-8 CSV or TSV.'); }
}

export async function run({files, values={}, progress=()=>{}}){
 const currency=trimmed(values.currency).toUpperCase();
 const [before,after]=await Promise.all([textOf(files,'earlier','earlier'),textOf(files,'later','later')]);
 const report=compareFeeds(before,after,currency);
 const c=report.counts;
 let csv;
 try { csv=spreadsheet(report.headers,report.rows); }
 catch { throw Error('The full fix list is larger than 10 MiB. Compare matching smaller groups of products and run the audit again.'); }
 return {
  summary:`Compared ${c.earlier} earlier and ${c.later} later records. ${c.newIssues} new and ${c.resolvedIssues} resolved issue(s); ${c.ambiguousRows} ambiguous record(s) were not paired.`,
  metrics:[
   ['New issues',c.newIssues],['Resolved issues',c.resolvedIssues],['Existing issues',c.existingIssues],
   ['Products with tracked changes',c.changedProducts],['Price fields changed',c.priceChanges],
   ['Availability fields changed',c.availabilityChanges],['Products added',c.added],['Products removed',c.removed],
   ['Ambiguous records',c.ambiguousRows]
  ],
  table:{headers:['Status','Priority','Product ID','Field','Details','Fix or follow-up'],rows:report.rows.slice(0,45).map(r=>[r[0],r[1],r[2],r[3],r[6],r[9]])},
  downloads:[{name:'google-feed-change-fix-list.csv',blob:new Blob([csv],{type:'text/csv;charset=utf-8'})}],
  warnings:[
   'The downloadable fix list contains all findings. This is not a replacement upload feed and does not edit your products.',
   'Selected Google attributes only: no site or image fetching, GTIN ownership verification, category-specific rules, or approval guarantees.',
   ...(report.rows.length>45?['The preview shows only the first 45 findings. Use the CSV for the complete list.']:[])
  ]
 };
}

export function sample(){
 const header='id,title,description,link,image_link,availability,price,gtin\n';
 const a='001,,Blue work top,https://example.com/blue,https://example.com/blue.jpg,in_stock,29.99 USD,4006381333931\n'
  +'002,Plant pot,Clay pot,https://example.com/pot,https://example.com/pot.jpg,in_stock,12.00 USD,4006381333931\n'
  +'003,Old tote,Cotton tote,https://example.com/tote,https://example.com/tote.jpg,in_stock,8.00 USD,\n'
  +'d001,Wall light,Wall light,https://example.com/lamp,https://example.com/lamp.jpg,in_stock,19.00 USD,\n';
 const b='001,Blue work top,Blue work top,https://example.com/blue,https://example.com/blue.jpg,out_of_stock,31.49 USD,4006381333931\n'
  +'002,Plant pot,Clay pot,https://example.com/pot,,in_stock,12.0 USD,4006381333932\n'
  +'004,Desk mat,Desk mat,https://example.com/mat,https://example.com/mat.jpg,in_stock,22.00 USD,\n'
  +'d001,Wall light,Wall light,https://example.com/lamp,https://example.com/lamp.jpg,in_stock,19.00 USD,\n'
  +'d001,Table light,Table light,https://example.com/table,https://example.com/table.jpg,in_stock,20.00 USD,\n'
  +',Unknown,Unassigned,https://example.com/unknown,https://example.com/u.jpg,in_stock,9.00 USD,\n';
 return {files:{
  earlier:[new File([header+a],'synthetic-feed-earlier.csv',{type:'text/csv'})],
  later:[new File([header+b],'synthetic-feed-later.csv',{type:'text/csv'})]
 },values:{currency:'USD'}};
}
