// One-carrier invoice audit. All parsing, exact arithmetic, and exports run locally.
import {importTable, spreadsheet} from '../engine-studio/reconcile.mjs';

const INVOICE = ['invoice_id', 'line_id', 'tracking_number', 'service', 'zone', 'charge_code', 'currency', 'charged_amount'];
const RATE = ['service', 'zone', 'charge_code', 'currency', 'expected_amount'];
const WEIGHTS = ['billed_weight', 'expected_billed_weight', 'min_billed_weight', 'max_billed_weight'];
const SCALE = 1000000n;
const MiB = 1024 * 1024;
const MAX_FILE = MiB;
const MAX_ROWS = 4000;
const MAX_VALUE = 999999999999n * SCALE;
const abs = n => n < 0n ? -n : n;
const normalizeCode = s => s.normalize('NFC').trim().toUpperCase();
const key = (...values) => JSON.stringify(values);

export const spec = {
 id: 'shipping-bill-auditor',
 title: 'Shipping Bill Auditor',
 category: 'Operations',
 description: 'Compare one carrier’s invoice with your contracted rates to spot duplicate charges, rate mismatches, and weight differences.',
 keywords: 'shipping parcel invoice fedex ups carrier contract rate audit surcharge duplicate billed weight',
 instructions: [
  'Use one carrier, billing period, and rate contract. Export the invoice and your rate sheet as CSV, then rename the columns to match the template below. Other columns are ignored.',
  'Invoice columns: invoice_id, line_id, tracking_number, service, zone, charge_code, currency, charged_amount. Optional: billed_weight, expected_billed_weight. Enter an expected billed weight from your own shipping records only when available.',
  'Rate columns: service, zone, charge_code, currency, expected_amount. Optional: min_billed_weight and max_billed_weight (inclusive, both required for a tier). A flat rate has both blank. No overlapping ranges or flat-and-tiered mixtures for the same service, zone, charge code, and currency.',
  'Use the same weight unit in both files, three-letter currency codes, and unformatted decimal numbers with a dot. This tool does not fetch carrier rates, calculate dimensional weight, or determine refund eligibility.'
 ],
 files: [
  {id: 'invoice', label: 'Carrier invoice CSV', accept: '.csv,.tsv,text/csv,text/tab-separated-values', maxMiB: 1, help: 'One row per billed line. Include unique invoice and line IDs, and keep tracking numbers as text.'},
  {id: 'rates', label: 'Contract rates CSV', accept: '.csv,.tsv,text/csv,text/tab-separated-values', maxMiB: 1, help: 'Your expected all-in amount for each charge code. Enter separate rows for the base rate and each surcharge when billed separately.'}
 ],
 fields: [
  {id: 'amountTolerance', label: 'Charge tolerance', type: 'number', value: '0.00', min: '0', max: '100', step: '0.000001', help: 'Maximum absolute difference in currency units, applied separately to each line.'},
  {id: 'weightUnit', label: 'Weight unit used in both files', type: 'select', value: 'kg', options: [['kg', 'Kilograms (kg)'], ['lb', 'Pounds (lb)']]},
  {id: 'weightTolerance', label: 'Weight tolerance', type: 'number', value: '0', min: '0', max: '100', step: '0.000001', help: 'Maximum absolute difference in the selected weight unit.'}
 ],
 action: 'Audit shipping bill',
 references: [['UPS: shipping dimensions and weight', 'https://www.ups.com/us/en/support/shipping-support/shipping-dimensions-weight']]
};

const exampleInvoice = [
 'invoice_id,line_id,tracking_number,service,zone,charge_code,currency,charged_amount,billed_weight,expected_billed_weight',
 'INV-100,L1,001,Ground,04,BASE,USD,12.00,5,5',
 'INV-100,L2,001,Ground,04,FUEL,USD,2.10,,',
 'INV-100,L3,002,Ground,04,BASE,USD,20.00,8,7',
 'INV-100,L4,002,Ground,04,FUEL,USD,2.10,,',
 'INV-100,L4,002,Ground,04,FUEL,USD,2.10,,',
 'INV-100,L5,003,Ground,04,ADDRESS,USD,7.50,,',
 'INV-100,L6,004,Ground,04,BASE,EUR,11.00,5,5'
].join('\n') + '\n';
const exampleRates = [
 'service,zone,charge_code,currency,expected_amount,min_billed_weight,max_billed_weight',
 'Ground,04,BASE,USD,12.00,0,5',
 'Ground,04,BASE,USD,18.50,5.000001,10',
 'Ground,04,FUEL,USD,2.10,,'
].join('\n') + '\n';

export function sample() {
 return {files: {
  invoice: [new File([exampleInvoice], 'sample-shipping-invoice.csv', {type: 'text/csv'})],
  rates: [new File([exampleRates], 'sample-contract-rates.csv', {type: 'text/csv'})]
 }, values: {amountTolerance: '0.00', weightTolerance: '0', weightUnit: 'kg'}};
}

// Fixed-point decimal amounts. Signed charges and manual credits are supported.
function decimal(value, label, {optional=false, nonnegative=false}={}) {
 const raw=String(value ?? '').trim();
 if (!raw && optional) return null;
 const m=/^([+-]?)([0-9]{1,12})(?:\.([0-9]{1,6}))?$/.exec(raw);
 if (!m) throw Error(label + ' must be a plain decimal with up to six decimal places.');
 let n=(BigInt(m[2])*SCALE+BigInt((m[3]||'').padEnd(6,'0')))*(m[1]==='-'?-1n:1n);
 if (abs(n)>MAX_VALUE || (nonnegative&&n<0n)) throw Error(label+' is outside the supported range.');
 return n;
}
function display(n, min=2) {
 if (n===null || n===undefined) return '';
 const a=abs(n),neg=n<0n?'-':'', fraction=String(a%SCALE).padStart(6,'0').replace(/0+$/,'').padEnd(min,'0');
 return neg+String(a/SCALE)+(fraction ? '.'+fraction:'');
}
function token(s,label) {
 const t=String(s??'').trim();
 if(!t||t.length>100||/[\u0000-\u001f\u007f]/.test(t)) throw Error(label+' must be nonblank, 100 characters or less, with no control characters.');
 return t;
}
function ccy(s) {
 const value=normalizeCode(String(s??''));
 if(!/^[A-Z]{3}$/.test(value)) throw Error('currency must be a three-letter code such as USD.');
 return value;
}
function contextTable(text,required,label) {
 let table;
 try {table=importTable(text);}
 catch(e){throw Error(label+': '+e.message);}
 const map=new Map(table.headers.map((h,i)=>[h,i]));
 const missing=required.filter(h=>!map.has(h));
 if(missing.length) throw Error(label+': missing '+missing.join(', ')+'. Rename the headers as shown in the instructions.');
 if(!table.rows.length) throw Error(label+' contains no data records.');
 if(table.rows.length>MAX_ROWS) throw Error(label+' exceeds '+MAX_ROWS.toLocaleString('en-US')+' data records. Use a smaller billing period.');
 return table.rows.map(row=>({record:row.record, get:h=>row.values[map.get(h)]??''}));
}
function rateKey(src) {
 return key(normalizeCode(token(src.get('service'),'service')),normalizeCode(token(src.get('zone'),'zone')),normalizeCode(token(src.get('charge_code'),'charge_code')),ccy(src.get('currency')));
}
function groupRates(rows) {
 const groups=new Map();
 for(const src of rows){
  try {
   const k=rateKey(src), amount=decimal(src.get('expected_amount'),'expected_amount');
   const min=decimal(src.get('min_billed_weight'),'min_billed_weight',{optional:true,nonnegative:true});
   const max=decimal(src.get('max_billed_weight'),'max_billed_weight',{optional:true,nonnegative:true});
   if((min===null)!==(max===null) || (min!==null&&min>max)) throw Error('Weight bounds must both be blank for a flat rate, or both present with min no higher than max.');
   const row={record:src.record,amount,min,max};
   if(!groups.has(k))groups.set(k,{flat:[],tiers:[],ambiguous:false});
   groups.get(k)[min===null?'flat':'tiers'].push(row);
  } catch(e){throw Error('Rate sheet record '+src.record+': '+e.message);}
 }
 for(const group of groups.values()){
  group.tiers.sort((a,b)=>a.min<b.min?-1:a.min>b.min?1:0);
  group.ambiguous=(group.flat.length>1 || group.flat.length>0&&group.tiers.length>0 || group.tiers.some((r,i)=>i>0&&r.min<=group.tiers[i-1].max));
  if(group.ambiguous) {
   const all=[...group.flat,...group.tiers].map(v=>v.record).sort((a,b)=>a-b);
   group.trace=all.slice(0,10).join('; ')+(all.length>10?' (+'+(all.length-10)+' more)':'');
  }
 }
 return groups;
}
function findRate(row,groups){
 const g=groups.get(row.rateKey);
 if(!g)return {reason:'No rate for this service, zone, charge code, and currency'};
 if(g.ambiguous)return {reason:'Rate key has overlapping or duplicate terms',trace:g.trace};
 if(g.flat.length)return {rate:g.flat[0]};
 if(row.weight===null)return {reason:'Billed weight needed to select a rate tier'};
 // Ambiguous ranges were excluded; binary search selects the unique possible tier.
 let lo=0,hi=g.tiers.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(g.tiers[mid].min<=row.weight)lo=mid+1;else hi=mid;}
 const tier=g.tiers[lo-1];
 if(!tier||row.weight>tier.max)return {reason:'Billed weight falls outside the available rate tiers'};
 return {rate:tier};
}
function add(map,k,v) {
 if(!map.has(k))map.set(k,[]);
 map.get(k).push(v);
}
function parseInvoice(rows){
 const idGroups=new Map(), repeated=new Map(), compiled=[];
 for(const src of rows){
  const get=h=>src.get(h).trim(), invoice=get('invoice_id'),line=get('line_id');
  const init={src,invoice,line,tracking:get('tracking_number'),reason:null,currency:get('currency')};
  // Collect reused IDs even if one of their other fields is invalid.
  if(invoice&&line)add(idGroups,key(invoice,line),init);
  try {
   const rk=rateKey(src), tracking=token(init.tracking,'tracking_number'), currency=ccy(init.currency);
   token(invoice,'invoice_id');token(line,'line_id');
   const charged=decimal(get('charged_amount'),'charged_amount');
   const weight=decimal(get('billed_weight'),'billed_weight',{optional:true,nonnegative:true});
   const wantWeight=decimal(get('expected_billed_weight'),'expected_billed_weight',{optional:true,nonnegative:true});
   Object.assign(init,{rateKey:rk,currency,tracking,charged,weight,wantWeight});
   add(repeated,key(tracking,rk,String(charged),weight===null?'':String(weight)),init);
  }catch(e){init.reason=e.message;}
  compiled.push(init);
 }
 for(const group of idGroups.values()){
  if(group.length>1){
   const records=group.slice(0,8).map(r=>r.src.record).join('; ')+(group.length>8?' (+'+(group.length-8)+' more)':'');
   for(const r of group)r.duplicate='Repeated invoice and line ID (records '+records+')';
  }
 }
 for(const group of repeated.values()){
  const first=group[0];
  if(group.some(r=>r.line!==first.line||r.invoice!==first.invoice)){
   const records=group.slice(0,8).map(r=>r.src.record).join('; ')+(group.length>8?' (+'+(group.length-8)+' more)':'');
   for(const r of group)if(!r.duplicate)r.duplicate='Possible repeated parcel charge (records '+records+')';
  }
 }
 return compiled;
}

const CSV_HEADER=['Invoice record','Invoice ID','Line ID','Tracking number','Service','Zone','Charge code','Currency','Charged amount','Expected amount at billed weight','Charge variance (charged minus expected)','Billed weight','Expected billed weight','Weight unit','Rate sheet record(s)','Review flags'];
const SUMMARY_HEADER=['Currency','Compared lines (excludes possible duplicates)','Compared charged amount','Compared expected amount','Net variance (charged minus expected)'];

export function auditShipping(invoiceText,ratesText,values={}) {
 const amountTolerance=decimal(values.amountTolerance??'0','Charge tolerance',{nonnegative:true});
 const weightTolerance=decimal(values.weightTolerance??'0','Weight tolerance',{nonnegative:true});
 if(amountTolerance>100n*SCALE||weightTolerance>100n*SCALE)throw Error('Tolerances cannot exceed 100.');
 const weightUnit=values.weightUnit??'kg';
 if(!['kg','lb'].includes(weightUnit))throw Error('Choose kg or lb; both files must use the same unit.');
 const invoice=parseInvoice(contextTable(invoiceText,INVOICE,'Invoice'));
 const groups=groupRates(contextTable(ratesText,RATE,'Rate sheet'));
 const totals=new Map();
 let flagged=0,duplicateRows=0,rateIssues=0,weightIssues=0,priceIssues=0,invalidRows=0;
 const out=[];
 for(const row of invoice){
  const flags=[];
  let rate=null,delta=null,rateTrace='';
  if(row.duplicate){flags.push(row.duplicate);duplicateRows++;}
  if(row.reason){invalidRows++;flags.push('Invalid invoice record: '+row.reason);}
  else {
   const found=findRate(row,groups);rate=found.rate??null;rateTrace=rate?.record??found.trace??'';
   if(!rate){rateIssues++;flags.push(found.reason);}
   else {
    delta=row.charged-rate.amount;
    if(abs(delta)>amountTolerance){priceIssues++;flags.push(delta>0n?'Charged above rate sheet':'Charged below rate sheet');}
    if(!row.duplicate){
     if(!totals.has(row.currency))totals.set(row.currency,{count:0,charged:0n,expected:0n});
     const sum=totals.get(row.currency);sum.count++;sum.charged+=row.charged;sum.expected+=rate.amount;
    }
   }
   if(row.wantWeight!==null&&(row.weight===null||abs(row.weight-row.wantWeight)>weightTolerance)){
    weightIssues++;
    flags.push(row.weight===null?'Billed weight is missing for provided weight reference':'Billed weight differs from supplied reference');
   }
  }
  if(flags.length)flagged++;
  const src=row.src;
  const charged=row.reason?src.get('charged_amount'):display(row.charged);
  const actualWeight=row.reason?src.get('billed_weight'):display(row.weight,0);
  const expectWeight=row.reason?src.get('expected_billed_weight'):display(row.wantWeight,0);
  const line=[
   src.record,row.invoice,row.line,row.tracking,src.get('service'),src.get('zone'),src.get('charge_code'),row.currency,
   charged,display(rate?.amount),display(delta),actualWeight,expectWeight,weightUnit,rateTrace,flags.join(' · ')||'No discrepancy found'
  ];
  out.push({line,flags});
 }
 const summary=[...totals.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([currency,t])=>
  [currency,t.count,display(t.charged),display(t.expected),display(t.charged-t.expected)]);
 return {out,summary,flagged,duplicateRows,rateIssues,weightIssues,priceIssues,invalidRows};
}
async function load(list,label){
 if(!Array.isArray(list)||list.length!==1||!(list[0] instanceof Blob))throw Error('Choose one '+label+' CSV.');
 const f=list[0];
 if(f.size<1||f.size>MAX_FILE)throw Error(label+' must be a nonempty CSV no larger than 1 MiB.');
 try{return new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());}
 catch{throw Error(label+' must be UTF-8 encoded.');}
}

export async function run({files,values={},progress}){
 progress?.('Reading invoice and rates');
 const [invoiceText,rateText]=await Promise.all([load(files?.invoice,'carrier invoice'),load(files?.rates,'contract rates')]);
 const a=auditShipping(invoiceText,rateText,values);
 progress?.('Writing the downloadable review');
 const all=a.out.map(r=>r.line), reviewed=a.out.filter(r=>r.flags.length).map(r=>r.line), clean=a.out.filter(r=>!r.flags.length).map(r=>r.line);
 const blob=(header,rows)=>new Blob([spreadsheet(header,rows)],{type:'text/csv;charset=utf-8'});
 return {
  summary:a.flagged+' of '+all.length+' invoice lines need review. Charge differences are against your supplied rates, not confirmed overcharges or refunds.',
  metrics:[
   ['Invoice lines',all.length],['Need review',a.flagged],['Possible duplicate rows',a.duplicateRows],
   ['Rate exceptions',a.rateIssues],['Different charges',a.priceIssues],['Weight concerns',a.weightIssues]
  ],
  table:{headers:['Invoice record','Tracking number','Charge code','Currency','Charged','Expected','Difference','Review'],
   rows:[...reviewed,...clean].slice(0,30).map(x=>[x[0],x[3],x[6],x[7],x[8],x[9],x[10],x[15]])},
  downloads:[
   {name:'shipping-bill-audit.csv',blob:blob(CSV_HEADER,all)},
   {name:'shipping-bill-exceptions.csv',blob:blob(CSV_HEADER,reviewed)},
   {name:'shipping-bill-totals-by-currency.csv',blob:blob(SUMMARY_HEADER,a.summary)}
  ],
  warnings:[
   'Comparisons assume both CSVs use one carrier and the same agreed billing period, currencies and weight unit. Surcharges not in the sheet are flagged, not estimated.',
   'Rates with weight tiers use the carrier’s billed weight. A weight discrepancy does not automatically reprice a charge.',
   'Totals are separated by currency and include only lines with one rate match, excluding possible duplicate rows. Never file a claim without checking your contract.',
   'Record numbers count CSV records (the header is record 1). The table previews up to 30; CSVs contain all records.'
  ]
 };
}
