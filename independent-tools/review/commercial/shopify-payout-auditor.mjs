import {importTable, spreadsheet} from '../engine-studio/reconcile.mjs';
import {makeZip} from '../zip-write.mjs';

const SHOPIFY_GUIDE = 'https://help.shopify.com/en/manual/payments/shopify-payments/payouts/view-details';
const MB = 1048576;
const DAY = 86400000;
const SCALE = 1000000n;
const MAX_WINDOW = 14;
const MONEY_SYMBOLS = {
 USD:['US$','$'], EUR:['€'], GBP:['£'], INR:['₹'], CAD:['CA$','C$','$'],
 AUD:['AU$','A$','$'], NZD:['NZ$','$'], SGD:['SG$','S$','$'], HKD:['HK$','$'],
 JPY:['¥','￥'], CNY:['CN¥','¥','￥'], KRW:['₩'], BRL:['R$'], MXN:['MX$','$']
};

export const spec = {
 id:'shopify-payout-auditor', title:'Shopify Payout Auditor', category:'Accounting',
 description:'Compare your Shopify Payments payout export with bank credits and download a reviewable reconciliation.',
 keywords:'shopify payouts payments bank deposit reconcile audit fees refunds monthly bookkeeping merchant finance csv',
 instructions:[
  'Export your payouts (one row per payout) from Shopify Payments, plus one bank-account CSV covering the same period and the expected deposit days after it. Unzip a Shopify ZIP export first.',
  'The review uses exact amounts, currency, and the date window. Unique shared bank references are stronger evidence. Credits with references claimed by other payout rows are not reassigned by amount and date.',
  'Optional transaction details may explain payout composition; they never change the payout or bank totals.'
 ],
 files:[
  {id:'payouts',label:'Shopify payout CSV',accept:'.csv,.tsv,text/csv',maxMiB:2,help:'Payout Date, Total, and Currency; Shopify’s Bank Reference and Status columns are supported.'},
  {id:'bank',label:'Bank statement CSV',accept:'.csv,.tsv,text/csv',maxMiB:2,help:'Needs a posting date, a signed Amount or a Credit column, and Currency or the currency setting below.'},
  {id:'transactions',label:'Shopify transaction CSV (optional)',accept:'.csv,.tsv,text/csv',maxMiB:2,optional:true,help:'Adds fees and transaction group detail using the Payout ID, Payout Date, Type, Currency, and Net columns.'}
 ],
 fields:[
  {id:'bankCurrency',label:'Bank currency if missing from CSV',type:'text',value:'',placeholder:'Example: USD',help:'Three-letter code for this bank account. Used only on bank rows without a currency. No FX conversion.'},
  {id:'dateFormat',label:'Bank date format',type:'select',value:'ymd',options:[['ymd','Year first (YYYY-MM-DD or YYYY/MM/DD)'],['mdy','Month / day / year'],['dmy','Day / month / year']]},
  {id:'days',label:'Days after payout to check',type:'number',value:'5',min:0,max:MAX_WINDOW,step:1,required:true,help:'Calendar days, including the payout date. A wider window can make matches less certain.'},
  {id:'bankMemo',label:'Filter bank memo (optional)',type:'text',value:'',placeholder:'Example: Shopify',help:'Only consider credit rows whose description contains this text. Leave blank if naming varies.'}
 ],
 action:'Audit payouts',
 references:[['Shopify payout export instructions',SHOPIFY_GUIDE]]
};

const enc = new TextEncoder();
const normalizeHeader = s => String(s).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
const normalizeRef = s => s.trim().normalize('NFKC').toUpperCase().replace(/\s+/g,'');
const normWord = s => s.trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
const S = row => String(row ?? '').trim();

async function tableFile(files,id,label,required=true) {
 const selection=files?.[id] ?? [];
 if(!selection.length && !required) return null;
 if(selection.length!==1 || !(selection[0] instanceof Blob)) throw Error('Choose one '+label+' CSV file.');
 const file=selection[0];
 if(!file.size || file.size>2*MB) throw Error(label+' CSV must be nonempty and at most 2 MiB.');
 try {
  const result=importTable(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
  if(!result.rows.length && required) throw Error('No data rows were found.');
  result.keys=result.headers.map(normalizeHeader);
  if(result.keys.some(x=>!x) || new Set(result.keys).size!==result.keys.length) throw Error('English column names must remain unique when spacing and punctuation are removed.');
  return result;
 } catch(error){ throw Error(label+': '+error.message); }
}
function resolve(t,names,must='') {
 for(const name of names){const i=t.keys.indexOf(normalizeHeader(name));if(i>=0)return i;}
 if(must)throw Error(must+' column not found.');
 return -1;
}
const read=(row,i)=>i<0?'':S(row.values[i]);
const valueBy=(t,names,required='')=>{const i=resolve(t,names,required);return row=>read(row,i);};

function currency(s, label) {
 const c=S(s).toUpperCase();
 if(!/^[A-Z]{3}$/.test(c))throw Error(label+' needs a three-letter currency code (for example, USD).');
 return c;
}
export function parseAmount(text, c) {
 let s=S(text).replace(/\u2212/g,'-');
 if(!s)throw Error('Amount is blank.');
 let negative=false, signed=false;
 if(s.startsWith('(') && s.endsWith(')')){negative=true;s=s.slice(1,-1).trim();signed=true;}
 const sign=()=>{
  if(/^[+-]/.test(s)){
   if(signed)throw Error('Amount contains more than one sign.');
   signed=true;negative=s[0]==='-';s=s.slice(1).trim();
  }
 };
 sign();
 const prefix=/^([A-Z]{3})\s+/i.exec(s);
 const suffix=/\s+([A-Z]{3})$/i.exec(s);
 if(prefix || suffix){
  if((prefix && prefix[1].toUpperCase()!==c)||(suffix && suffix[1].toUpperCase()!==c))throw Error('Amount currency conflicts with the row currency.');
  if(prefix)s=s.slice(prefix[0].length).trim();
  if(suffix)s=s.slice(0,-suffix[0].length).trim();
 } else {
  const symbol=(MONEY_SYMBOLS[c]||[]).find(x=>s.startsWith(x));
  if(symbol)s=s.slice(symbol.length).trim();
 }
 sign();
 if(!/^(?:(?:\d{1,13}|\d{1,3}(?:,\d{3}){1,4})(?:\.\d{1,6})?|\.\d{1,6})$/.test(s))throw Error('Use a decimal point, at most 6 fractional digits, and optional thousands commas.');
 const [whole,fraction='']=s.replaceAll(',','').split('.');
 const amount=BigInt(whole||'0')*SCALE+BigInt(fraction.padEnd(6,'0')||'0');
 return negative?-amount:amount;
}
function money(n) {
 if(n==null)return '';
 const t=n<0n?-n:n;
 let fraction=(t%SCALE).toString().padStart(6,'0').replace(/0+$/,'');
 fraction=fraction.padEnd(2,'0');
 return (n<0n?'-':'')+(t/SCALE)+'.'+fraction;
}
export function parseDay(raw,format='ymd') {
 const text=S(raw);
 let y,m,d;
 const iso=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:(?:T| )\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?(?:Z|[+-]\d{2}:?\d{2}))?)?$/.exec(text);
 if(iso){[,y,m,d]=iso.map(Number);}
 else if(format==='dmy'||format==='mdy'){
  const local=/^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(text);
  if(local){y=Number(local[4]);m=Number(local[format==='mdy'?1:3]);d=Number(local[format==='mdy'?3:1]);}
 }
 if(!y||y<1900||y>2199||!m||!d)throw Error('Date does not match the specified format.');
 const ms=Date.UTC(y,m-1,d), check=new Date(ms);
 if(check.getUTCFullYear()!==y || check.getUTCMonth()!==m-1 || check.getUTCDate()!==d)throw Error('Date is not a valid calendar day.');
 return ms/DAY;
}
const dateText=day=>new Date(day*DAY).toISOString().slice(0,10);
const limitText=(v, limit=180)=>S(v).slice(0,limit);
const group=(rows,key)=>{const m=new Map();for(const r of rows){const k=key(r);if(!k)continue;if(m.has(k))m.get(k).push(r);else m.set(k,[r]);}return m;};
const kref=(c,ref)=>ref?c+'|'+ref:'';
const kamt=(r,day=r.day)=>r.currency+'|'+r.amount+'|'+day;
const kday=(r,day=r.day)=>r.currency+'|'+day;
const uniq=(items)=>new Set(items.filter(Boolean)).size;
function range(map,r,start,end){
 let count=0, sample=[];
 for(let d=start;d<=end;d++){
  const group=map.get(kamt(r,d));
  if(group){count+=group.length;if(sample.length<8)sample.push(...group.slice(0,8-sample.length));}
 }
 return {count,sample};
}
const ids=(rows)=>rows.map(x=>x.record).join(' / ');
const showIds=(result)=>ids(result.sample)+(result.count>result.sample.length?' (+'+(result.count-result.sample.length)+' more)':'');

const ENTITY_COLUMNS=['Business Entity ID','Business Entity Name'];
function entityValues(table, header){return new Set(table.rows.map(valueBy(table,[header])).filter(Boolean));}
function assertSingleEntity(table, label){
 for (const col of ENTITY_COLUMNS)if(entityValues(table,col).size>1)throw Error('Export Shopify '+label+' for one business entity at a time.');
}
function assertCompatibleEntities(payoutTable, txTable){
 if(!txTable)return;
 for(const col of ENTITY_COLUMNS){
  const [a]=entityValues(payoutTable,col), [b]=entityValues(txTable,col);
  if(a&&b&&a!==b)throw Error('The Shopify CSVs name different business entities. Use matching exports.');
 }
}

function parsePayouts(t,issues) {
 const when=valueBy(t,['Payout Date','Date','Date sent'],'Shopify Payout Date');
 const total=valueBy(t,['Total','Payout Amount','Payout Total','Net Payout','Net Amount','Net'],'Shopify Total');
 const curr=valueBy(t,['Currency','Payout Currency','Currency Code'],'Shopify Currency');
 const ref=valueBy(t,['Bank Reference','Bank Reference Number','Bank Transfer Reference','Trace Number']);
 const payoutId=valueBy(t,['Payout ID','Payout Identifier']);
 assertSingleEntity(t, 'payouts');
 const stIx=resolve(t,['Status','Payout Status']);
 const breakdown=[
  ['charges',valueBy(t,['Charges','Sales'])], ['refunds',valueBy(t,['Refunds'])],
  ['adjustments',valueBy(t,['Adjustments'])], ['fees',valueBy(t,['Fees','Total Fees'])],
  ['marketplaceTax',valueBy(t,['Marketplace Sales Tax'])], ['advances',valueBy(t,['Advances'])],
  ['reserve',valueBy(t,['Reserved Funds','Reserves'])], ['retried',valueBy(t,['Retried Amount','Retried Payouts'])],
  ['duties',valueBy(t,['Duties and import taxes'])], ['labels',valueBy(t,['Labels'])]
 ];
 const rows=[];
 for(const row of t.rows){
  const id=payoutId(row),rawRef=ref(row),status=limitText(read(row,stIx),100);
  const details={};
  try{
   const day=parseDay(when(row)), c=currency(curr(row),'Shopify payout');
   const amount=parseAmount(total(row),c);
   for(const [key,getter] of breakdown){
    const val=getter(row);
    try{details[key]=val?parseAmount(val,c):null;}
    catch{details[key]=null;issues.push(['Shopify payouts',row.record,id,'Invalid '+key+' breakdown; the reported Total is used unchanged.']);}
   }
   const eligible=amount>0n&&(stIx<0||['deposited','paid','sent','paid out','completed','succeeded'].includes(normWord(status)));
   rows.push({record:row.record,id,rawRef,ref:normalizeRef(rawRef),day,currency:c,amount,status,details,eligible,duplicate:false});
  } catch(error){
   issues.push(['Shopify payouts',row.record,id,error.message]);
  }
 }
 if(!rows.length)throw Error('No valid payout rows. Check Payout Date, Total, and Currency.');
 return {rows,hasStatus:stIx>=0};
}
function parseBank(t,settings,issues){
 const when=valueBy(t,['Posting Date','Date Posted','Posted Date','Transaction Date','Booking Date','Booked Date','Date','Value Date'],'Bank posting date');
 const amount=valueBy(t,['Signed Amount','Amount','Transaction Amount','Net Amount','Amount (USD)','Amount (EUR)','Amount (INR)','Amount (GBP)']);
 const hasAmount=resolve(t,['Signed Amount','Amount','Transaction Amount','Net Amount','Amount (USD)','Amount (EUR)','Amount (INR)','Amount (GBP)'])>=0;
 const credit=valueBy(t,['Credit','Credit Amount','Money In','Deposit','Deposits','Amount Credit']);
 const hasCredit=resolve(t,['Credit','Credit Amount','Money In','Deposit','Deposits','Amount Credit'])>=0;
 const debit=valueBy(t,['Debit','Debit Amount','Money Out','Withdrawal','Withdrawals','Amount Debit']);
 if(!hasCredit&&!hasAmount)throw Error('Bank CSV needs either a signed Amount column or a Credit column.');
 const direction=valueBy(t,['Credit Debit','Credit or Debit','Debit Credit','Credit Debit Indicator','Dr Cr','Cr Dr','Transaction Direction','Direction','CR/DR','Transaction Type','Type']);
 const curr=valueBy(t,['Currency','Bank Currency','Currency Code','Transaction Currency']);
 const ref=valueBy(t,['Bank Reference','Bank Reference Number','Bank Transfer Reference','Transfer Reference','Reference','Reference Number','Reference ID','Trace Number']);
 const desc=valueBy(t,['Description','Memo','Narrative','Narration','Details','Transaction Description','Bank Description','Payee','Name']);
 const acct=valueBy(t,['Bank Account','Bank Account ID','Account Number','Account ID']);
 if(uniq(t.rows.map(acct))>1)throw Error('Export one bank account at a time.');
 const memo=S(settings.bankMemo).toLowerCase(), format=S(settings.dateFormat)||'ymd';
 if(memo.length>100)throw Error('The memo filter may contain at most 100 characters.');
 if(memo&&resolve(t,['Description','Memo','Narrative','Narration','Details','Transaction Description','Bank Description','Payee','Name'])<0)throw Error('The memo filter requires a bank Description, Memo, or similar column.');
 const selected=S(settings.bankCurrency);
 const fallback=selected?currency(selected,'Bank currency setting'):'';
 if(!fallback&&t.rows.every(row=>!curr(row)))throw Error('Bank CSV has no currency values. Set the Bank currency field.');
 const rows=[],coverage=new Map();
 let filtered=0,nonCredits=0,defaulted=0;
 for(const row of t.rows){
  const rawRef=ref(row), description=limitText(desc(row),240);
  try{
   const explicit=curr(row);
   const c=currency(explicit||fallback,'Bank row');
   if(!explicit)defaulted++;
   const day=parseDay(when(row),format), old=coverage.get(c);
   coverage.set(c,old?[Math.min(old[0],day),Math.max(old[1],day)]:[day,day]);
   const mode=normWord(direction(row)), isDebit=['d','dr','debit','withdrawal','money out'].includes(mode), isCredit=['c','cr','credit','deposit','money in'].includes(mode);
   let n;
   if(hasCredit){
    const cr=credit(row), dr=debit(row);
    if(cr && dr){
     const lc=parseAmount(cr,c),ld=parseAmount(dr,c);
     if(lc!==0n&&ld!==0n)throw Error('Both credit and debit values are nonzero.');
    }
    if(!cr) {nonCredits++;continue;}
    n=parseAmount(cr,c);
    if(isDebit && n>0n)throw Error('Credit column conflicts with a debit direction.');
    if(n<0n)throw Error('Credit column contains a negative value.');
   }else{
    n=parseAmount(amount(row),c);
    if(isDebit&&n>0n)n=-n;
    if(isCredit&&n<0n)throw Error('Negative amount conflicts with a credit direction.');
   }
   if(n<=0n){nonCredits++;continue;}
   if(memo&&!description.toLowerCase().includes(memo)){filtered++;continue;}
   rows.push({record:row.record,rawRef,ref:normalizeRef(rawRef),description,day,currency:c,amount:n});
  }catch(error){issues.push(['Bank statement',row.record,rawRef,error.message]);}
 }
 if(!coverage.size)throw Error('No valid bank dates and currencies. Check the date format and statement currency.');
 return {rows,coverage,filtered,nonCredits,defaulted};
}

function matchPayouts(payouts,bank,days){
 const eligible=payouts.filter(x=>x.eligible), bankRows=bank.rows, decisions=new Map(), claimed=new Set();
 const byPayoutRef=group(eligible,r=>kref(r.currency,r.ref)), byPayoutId=group(eligible,r=>kref(r.currency,normalizeRef(r.id)));
 const byBankRef=group(bankRows,r=>kref(r.currency,r.ref));
 const bankByAmt=group(bankRows,r=>kamt(r));
 const matched=(p,b,kind)=>{
  decisions.set(p.record,{result:kind,b,lag:b.day-p.day,candidates:String(b.record),reason:kind==='Reference match'?'Unique matching bank reference, amount, currency and date window.':'Amount and date fit on both sides; review the source records.'});
  claimed.add(b.record);
 };
 for(const p of payouts){
  if(!p.eligible){
   decisions.set(p.record,{result:'Not a confirmed payout',reason:p.amount<=0n?'Only positive payouts can match bank credits.':'The Shopify payout status is not a sent/deposited status.'});
   continue;
  }
  const refGroup=byPayoutRef.get(kref(p.currency,p.ref)) ?? [];
  const idGroup=byPayoutId.get(kref(p.currency,normalizeRef(p.id))) ?? [];
  if(refGroup.length>1 || idGroup.length>1){
   p.duplicate=true;decisions.set(p.record,{result:'Review duplicate payout',reason:'Payout ID or bank reference occurs more than once in this currency. No automatic assignment.'});continue;
  }
  if(!p.ref)continue;
  const exact=byBankRef.get(kref(p.currency,p.ref)) ?? [];
  if(exact.length===1){
   const b=exact[0];
   if(b.amount===p.amount && b.day>=p.day && b.day<=p.day+days)matched(p,b,'Reference match');
   else decisions.set(p.record,{result:'Review reference discrepancy',candidates:String(b.record),reason:'Bank reference exists, but the amount, date window, or both differ. Bank: '+b.currency+' '+money(b.amount)+' on '+dateText(b.day)+'.'});
  }else if(exact.length>1){
   decisions.set(p.record,{result:'Review duplicate bank reference',candidates:showIds({count:exact.length,sample:exact.slice(0,8)}),reason:'Same bank reference occurs on more than one credit. No automatic assignment.'});
  }else{
   const dayGroup=range(bankByAmt,p,p.day,p.day+days);
   if(dayGroup.count===1 && dayGroup.sample[0].ref)decisions.set(p.record,{result:'Review reference discrepancy',candidates:String(dayGroup.sample[0].record),reason:'Amount and timing fit, but two supplied bank references disagree.'});
  }
 }
 // Preserve undecided and blocked payouts as competing candidates: a bank credit still plausibly belongs to them.
 const remainingP=group(eligible.filter(p=>!decisions.get(p.record)?.b),r=>kamt(r));
 // A same-currency explicit reference remains spoken for even when its payout wasn't assigned.
 // Keep exact-reference confirmations above; do not give unresolved reference claims to another
 // payout just because its amount and date happen to fit. Unrelated bank references stay available.
 const ownedRefs=new Set(payouts.map(p=>kref(p.currency,p.ref)).filter(Boolean));
 const available=[], reserved=[];
 for(const b of bankRows){
  if(claimed.has(b.record))continue;
  if(b.ref&&ownedRefs.has(kref(b.currency,b.ref)))reserved.push(b);
  else available.push(b);
 }
 const remainingB=group(available,r=>kamt(r)), reservedB=group(reserved,r=>kamt(r));
 for(const p of eligible){
  if(decisions.has(p.record))continue;
  const options=range(remainingB,p,p.day,p.day+days);
  if(!options.count){
   const reservedOptions=range(reservedB,p,p.day,p.day+days);
   if(reservedOptions.count){
    decisions.set(p.record,{result:'Review ambiguous credit',candidates:showIds(reservedOptions),reason:'Amount and timing fit, but the bank reference is claimed by another payout. No match assigned.'});
    continue;
   }
   const earlier=range(remainingB,p,p.day-days,p.day-1),later=range(remainingB,p,p.day+days+1,p.day+days+7);
   const bounds=bank.coverage.get(p.currency),incomplete=!bounds||bounds[0]>p.day||bounds[1]<p.day+days;
   if(earlier.count||later.count){
    decisions.set(p.record,{result:'Review timing difference',candidates:[showIds(earlier),showIds(later)].filter(Boolean).join(' / '),reason:'Same-amount credits are visible outside the chosen deposit window. No match assigned.'});
   } else {
    decisions.set(p.record,{result:'No matching credit',reason:incomplete?'The bank CSV may not cover this full currency/date window.':'No unused same-currency credit has the exact amount within the selected dates.'});
   }
  } else if(options.count>1){
   decisions.set(p.record,{result:'Review ambiguous credit',candidates:showIds(options),reason:options.count+' exact-amount credits fit the currency and date window.'});
  } else {
   const b=options.sample[0];
   if(p.ref&&b.ref&&p.ref!==b.ref){decisions.set(p.record,{result:'Review reference discrepancy',candidates:String(b.record),reason:'Amount and timing fit, but two supplied bank references disagree.'});continue;}
   const other=range(remainingP,b,b.day-days,b.day);
   if(other.count!==1 || claimed.has(b.record)){
    decisions.set(p.record,{result:'Review ambiguous credit',candidates:String(b.record),reason:'This bank credit could belong to more than one payout.'});
   } else {
    matched(p,b,'Likely match');
   }
  }
 }
 return {decisions,claimed};
}

function transactionDetails(t,payouts,issues) {
 if(!t)return {groups:[],lines:[]};
 const id=valueBy(t,['Payout ID','Payout Identifier'],'Transaction Payout ID');
 const date=valueBy(t,['Payout Date','Date Sent'],'Transaction Payout Date');
 const net=valueBy(t,['Net','Net Amount'],'Transaction Net');
 const amount=valueBy(t,['Amount','Transaction Amount']);
 const fee=valueBy(t,['Fee','Fees']);
 const curr=valueBy(t,['Currency','Payout Currency','Currency Code'],'Transaction Currency');
 const type=valueBy(t,['Type','Transaction Type'],'Transaction Type');
 const order=valueBy(t,['Order','Order ID','Order Number']);
 const transactionId=valueBy(t,['Transaction ID','Transaction Reference','Transaction Identifier']);
 const status=valueBy(t,['Payout Status']);
 assertSingleEntity(t, 'transactions');
 const lines=[], failures=new Set();
  for(const row of t.rows){
  const pId=id(row),rawId=transactionId(row);
  try{
   if(!pId){
    if(normWord(status(row))==='pending')continue;
    throw Error('Missing Payout ID; this transaction was not assigned.');
   }
   const c=currency(curr(row),'Transaction');
   const day=parseDay(date(row)), netValue=parseAmount(net(row),c);
   const optional=fn=>{const value=fn(row);return value?parseAmount(value,c):null;};
   const txType=limitText(type(row),100);if(!txType)throw Error('Transaction Type is blank.');
   const amountValue=optional(amount), feeValue=optional(fee);
   // Shopify's detailed transaction CSV defines Net as Amount minus the signed Fee.
   // A genuinely missing operand is unknown, not zero. This does not validate summary fees.
   const expectedNet=amountValue!==null&&feeValue!==null?amountValue-feeValue:null;
   const inconsistentNet=expectedNet!==null&&netValue!==expectedNet;
   if(inconsistentNet)issues.push(['Shopify transactions',row.record,rawId||pId,
    'Transaction Net must equal Amount minus Fee: expected '+c+' '+money(expectedNet)+', reported '+c+' '+money(netValue)+'. The group was not attached.']);
   lines.push({record:row.record,id:pId,rawId,day,currency:c,net:netValue,amount:amountValue,fee:feeValue,type:txType,order:limitText(order(row)),group:undefined,inconsistentNet});
  }catch(error){
   if(pId)failures.add(normalizeRef(pId));issues.push(['Shopify transactions',row.record,rawId||pId,error.message]);
  }
 }
 const byLine=group(lines,r=>kref(r.currency,normalizeRef(r.id)));
 const byPayoutId=group(payouts,p=>kref(p.currency,normalizeRef(p.id)));
 const byPayoutDay=group(payouts.filter(p=>p.eligible),p=>kday(p));
 const groups=[];
 for(const records of byLine.values()){
  const first=records[0];
  let total=0n,feeSum=0n,fees=0, mismatchDays=false;
  const detail=new Map(),seenIds=new Set();
  let duplicate=false;
  for(const l of records){
   l.group=groups.length;
   total+=l.net;
   if(l.fee!=null){feeSum+=l.fee;fees++;}
   if(l.day!==first.day)mismatchDays=true;
   if(l.rawId){
    const n=normalizeRef(l.rawId);
    if(seenIds.has(n))duplicate=true;
    seenIds.add(n);
   }
   const tp=normWord(l.type), d=detail.get(tp)||{type:tp,net:0n,count:0};
   d.net+=l.net;d.count++;detail.set(tp,d);
  }
  const linked=byPayoutId.get(kref(first.currency,normalizeRef(first.id)))||[];
  let result='Unattached', attach=null;
  if(records.some(l=>l.inconsistentNet)){
   result='Transaction Net differs from Amount minus Fee; not attached';
  }else if(failures.has(normalizeRef(first.id))||mismatchDays||duplicate){
   result='Incomplete, duplicate, or inconsistent transactions; not attached';
  }else if(linked.length===1&&linked[0].day===first.day&&!linked[0].duplicate){
   attach=linked[0];result='Linked by Payout ID';
  }else if(linked.length){
   result='Payout ID exists, but date or uniqueness could not be verified';
  }
  groups.push({id:first.id,day:first.day,currency:first.currency,total,fees:fees===records.length?feeSum:null,partialFees:fees>0&&fees<records.length,records:records.length,detail:[...detail.values()],attach,result});
 }
 const byGroupDay=group(groups,g=>kday(g));
 for(const g of groups){
  if(g.result!=='Unattached')continue;
  const ps=byPayoutDay.get(kday(g))||[];
  const gs=byGroupDay.get(kday(g))||[];
  // Shopify's default payout CSV has no Payout ID. Infer a group only for one payout and one complete
  // transaction group on that day, with exact same-currency totals and no competing explicit ID.
  if(ps.length===1 && gs.length===1 && !ps[0].id && !ps[0].duplicate && ps[0].amount===g.total){
   g.attach=ps[0];g.result='Likely group: unique date, currency and exact net total';
  }else{
   g.result='No unique payout and transaction group with the same date, currency and net';
  }
 }
 // Never attribute multiple independently grouped transaction IDs to one payout.
 for(const bucket of group(groups,g=>g.attach ? String(g.attach.record) : '').values()){
  if(bucket.length<2)continue;
  for(const g of bucket){g.attach=null;g.result='Multiple transaction groups target one payout; not attached';}
 }
 return {groups,lines};
}

const HEAD=['Outcome','Shopify CSV record','Payout ID','Shopify payout date','Currency','Payout total','Shopify status','Shopify bank reference','Bank CSV record','Bank posting date','Bank credit','Bank reference','Calendar-day lag','Review note','Shopify charges','Shopify refunds','Shopify adjustments','Shopify fees','Shopify marketplace sales tax','Shopify advances','Shopify reserved funds','Shopify retried amount','Shopify duties and import taxes','Shopify labels','Transaction group','Optional transaction net','Net minus Shopify total','Transaction fee total (all provided rows have fees)'];

function exportPayouts(payouts,match,extra){
 const by=group(extra.groups,g=>g.attach ? String(g.attach.record) : '');
 return payouts.map(p=>{
  const d=match.decisions.get(p.record), b=d.b, g=(by.get(String(p.record))||[])[0], v=p.details;
  return [d.result,p.record,p.id,dateText(p.day),p.currency,money(p.amount),p.status,p.rawRef,b?.record??d.candidates??'',b?dateText(b.day):'',b?money(b.amount):'',b?.rawRef??'',d.lag??'',d.reason,money(v.charges),money(v.refunds),money(v.adjustments),money(v.fees),money(v.marketplaceTax),money(v.advances),money(v.reserve),money(v.retried),money(v.duties),money(v.labels),g?.id??'',g?money(g.total):'',g?money(g.total-p.amount):'',g?money(g.fees):''];
 });
}
function makeReadme(settings,b,tx){
 return [
  'YORPHIVES | SHOPIFY PAYOUT AUDIT','',
  'Review aid only. Nothing was posted to a ledger or sent to a bank or Shopify.',
  'Compare the original records before treating a candidate as a verified bank deposit.',
  'No FX conversion or tax calculation is performed. Signed component amounts are shown as provided, not inferred.',
  '',
  'Date window: payout date through '+settings.days+' calendar day(s) after it.',
  'Eligible: positive payouts with sent/deposited status, or positive rows if no status column was present, against positive bank credits.',
  'Reference match: unambiguous matching reference plus exact amount, currency and date window.',
  'Likely match: a unique exact-amount candidate in both directions and currency; not proof.',
  'Credits with an explicit bank reference present on another same-currency payout stay unassigned if that reference does not resolve to a match.',
  'Non-credits and memo-filtered bank credits are not matched. Unassigned credits are not assumed to be Shopify.',
  'Bank rows filtered by memo: '+b.filtered+'. Bank rows skipped as non-credits: '+b.nonCredits+'.',
  '',
  '“CSV record” counts logical records with the header as record 1, not physical lines in a multiline CSV.',
  'Bank record lists on ambiguous rows are examples, not the complete set if more than 8 qualify.',
  'If your spreadsheet strips leading zeros from references, import those columns as text.',
  tx.groups.length?'Optional transactions are grouped by Shopify Payout ID and payout currency. Transaction sums use only the records supplied. When both Amount and Fee are present, an inconsistent Net prevents attachment. A date-based group is never attributed without a unique exact net total.':'No usable transaction groups were supplied; summary-component columns remain Shopify-exported totals.',
  '',
  'Shopify source format reference: '+SHOPIFY_GUIDE
 ].join('\n')+'\n';
}

export async function run({files,values={},progress}={}) {
 const textDays=S(values.days??'5');
 if(!/^\d{1,2}$/.test(textDays)||Number(textDays)>MAX_WINDOW)throw Error('Choose a whole matching window from 0 to '+MAX_WINDOW+' days.');
 const days=Number(textDays), fmt=S(values.dateFormat)||'ymd';
 if(!['ymd','mdy','dmy'].includes(fmt))throw Error('Choose a supported bank date format.');
 const [pTable,bTable,tTable]=await Promise.all([tableFile(files,'payouts','Shopify payouts'),tableFile(files,'bank','Bank statement'),tableFile(files,'transactions','Shopify transactions',false)]);
 const issues=[];
 if(typeof progress==='function')progress('Comparing payout and bank records…');
 const payout=parsePayouts(pTable,issues),bank=parseBank(bTable,{...values,dateFormat:fmt},issues);
 const match=matchPayouts(payout.rows,bank,days);
 assertCompatibleEntities(pTable,tTable);
 const tx=transactionDetails(tTable,payout.rows,issues);
 const rows=exportPayouts(payout.rows,match,tx);
 const confirmed=rows.filter(r=>r[0]==='Reference match').length;
 const likely=rows.filter(r=>r[0]==='Likely match').length;
 const ineligible=rows.filter(r=>r[0]==='Not a confirmed payout').length;
 const review=rows.length-confirmed-likely-ineligible;
 const unmatched=bank.rows.length-match.claimed.size;
 const warnings=[
  'A likely match is not proof of deposit. Review both source records before closing the books.',
  'Unassigned bank credits can include deposits unrelated to Shopify.'
 ];
 if(!payout.hasStatus)warnings.push('No Shopify Status column was found. Positive payout rows were treated as eligible.');
 if(ineligible)warnings.push(ineligible+' payout row(s) had a non-sent status, zero, or negative amount and were not matched.');
 if(issues.length)warnings.push(issues.length+' source or breakdown issue(s) are listed in source-issues.csv.');
 if(bank.defaulted)warnings.push('Bank rows without a currency used the statement currency you supplied.');
 if(bank.filtered)warnings.push(bank.filtered+' positive bank credit(s) did not meet the memo filter.');
 if(tTable)warnings.push('Optional transaction details only cover rows you supplied. They never change totals or decide bank matches. Groups that cannot be linked appear in the ZIP.');
 const bankOutcome=new Map();
 for(const [record,d] of match.decisions)if(d.b)bankOutcome.set(d.b.record,[d.result,record]);
 const bankRows=bank.rows.map(b=>[
  ...(bankOutcome.get(b.record)||['Unassigned credit','']),b.record,dateText(b.day),b.currency,money(b.amount),b.rawRef,b.description
 ]);
 const lines=[
  ['payout-audit.csv',spreadsheet(HEAD,rows)],
  ['bank-review.csv',spreadsheet(['Outcome','Shopify CSV record','Bank CSV record','Posting date','Currency','Amount','Reference','Description'],bankRows)],
  ['source-issues.csv',spreadsheet(['Source','CSV record','Identifier','Issue'],issues)],
  ['readme.txt',makeReadme({days},bank,tx)]
 ];
 if(tTable){
  const groupRows=[],types=[];
  for(const g of tx.groups){
   groupRows.push([g.id,dateText(g.day),g.currency,g.records,g.result,g.attach?.record??'',money(g.total),money(g.attach?.amount),g.attach?money(g.total-g.attach.amount):'',money(g.fees),g.partialFees?'Partial fee information; total omitted':'']);
   for(const d of g.detail)types.push([g.id,dateText(g.day),g.currency,d.type,d.count,money(d.net)]);
  }
  lines.push(
   ['transaction-groups.csv',spreadsheet(['Payout ID','Payout date','Currency','Records','Link confidence','Shopify summary CSV record','Net from provided rows','Shopify payout total','Difference','Fee total','Fee note'],groupRows)],
   ['transaction-types.csv',spreadsheet(['Payout ID','Payout date','Currency','Transaction type','Count','Net'],types)],
   ['transaction-records.csv',spreadsheet(['Transactions CSV record','Transaction ID','Payout ID','Payout date','Currency','Type','Order','Amount','Fee','Net','Shopify summary CSV record'],tx.lines.map(l=>[l.record,l.rawId,l.id,dateText(l.day),l.currency,l.type,l.order,money(l.amount),money(l.fee),money(l.net),tx.groups[l.group]?.attach?.record??'']))]
  );
 }
 if(typeof progress==='function')progress('Preparing the audit downloads…');
 const bytes=await makeZip(new Map(lines.map(([name,body])=>[name,enc.encode(body)])));
 const peek=[...rows.filter(r=>!['Reference match','Likely match'].includes(r[0])),...rows.filter(r=>['Reference match','Likely match'].includes(r[0]))].slice(0,20);
 return {
  summary:'Reviewed '+payout.rows.length+' payout row(s) against '+bank.rows.length+' eligible bank credit(s). Download the full audit, including unmatched credits and CSV record links.',
  metrics:[['Reference matches',String(confirmed)],['Likely matches',String(likely)],['Needs review',String(review)],['Unassigned credits',String(unmatched)]],
  table:{headers:['Outcome','Payout date','Currency','Shopify total','Bank credit','Source records (Shopify / bank)','Review note'],rows:peek.map(r=>[r[0],r[3],r[4],r[5],r[10],r[1]+' / '+(r[8]||'—'),r[13]])},
  downloads:[
   {name:'shopify-payout-audit.zip',blob:new Blob([bytes],{type:'application/zip'})},
   {name:'payout-audit.csv',blob:new Blob([lines[0][1]],{type:'text/csv;charset=utf-8'})}
  ],
  warnings
 };
}

export function sample(){
 const payouts=[
  'Payout Date,Status,Charges,Refunds,Adjustments,Marketplace Sales Tax,Advances,Reserved Funds,Fees,Retried Amount,Total,Currency,Bank Reference',
  '2026-11-02,Deposited,600.00,-70.00,-10.00,0,0,0,-20.00,0,500.00,USD,SHP-2001',
  '2026-11-04,Deposited,165.00,-10.00,0,0,0,0,-5.00,0,150.00,USD,',
  '2026-11-05,Deposited,81.00,0,0,0,0,0,-3.00,0,78.00,USD,',
  '2026-11-06,Deposited,340.00,0,0,0,0,0,-9.00,0,331.00,USD,',
  '2026-11-07,Scheduled,96.00,0,0,0,0,0,-4.00,0,92.00,USD,',
  ''
 ].join('\n');
 const bank=[
  'Posting Date,Credit,Currency,Bank Reference,Description',
  '2026-11-04,500.00,USD,SHP-2001,SHOPIFY PAYMENTS',
  '2026-11-06,150.00,USD,,SHOPIFY PAYMENT',
  '2026-11-06,78.00,USD,,BANK CREDIT A',
  '2026-11-07,78.00,USD,,BANK CREDIT B',
  '2026-11-15,25.00,USD,,OTHER DEPOSIT',
  ''
 ].join('\n');
 const tx=[
  'Transaction Date,Type,Order,Payout Status,Payout Date,Payout ID,Amount,Fee,Net,Currency',
  '2026-11-01 11:00:00 -0400,charge,#1009,paid,2026-11-02,po_demo01,600.00,20.00,580.00,USD',
  '2026-11-01 14:00:00 -0400,refund,#1010,paid,2026-11-02,po_demo01,-70.00,0,-70.00,USD',
  '2026-11-01 16:00:00 -0400,adjustment,,paid,2026-11-02,po_demo01,-10.00,0,-10.00,USD',
  ''
 ].join('\n');
 return {files:{
  payouts:[new File([payouts],'sample-shopify-payouts.csv',{type:'text/csv'})],
  bank:[new File([bank],'sample-bank-credits.csv',{type:'text/csv'})],
  transactions:[new File([tx],'sample-shopify-transactions.csv',{type:'text/csv'})]
 },values:{bankCurrency:'',dateFormat:'ymd',days:'5',bankMemo:''}};
}
