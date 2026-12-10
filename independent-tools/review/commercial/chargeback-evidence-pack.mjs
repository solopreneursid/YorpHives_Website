// First-party case organizer. No network, evidence extraction, claims synthesis or submission.
import {makeZip} from '../zip-write.mjs';
import {crc32} from '../safe-zip.mjs';
import {createPdf,fontStyles} from '../pdf-output.mjs';

const MB=1048576, MAX_FILES=12, MAX_FILE=4*MB, MAX_TOTAL=16*MB, T=new TextEncoder();
const ACCEPT='.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg';
const evidence = Object.freeze([
 {id:'purchase',label:'Purchase records',slug:'purchase',prompt:'Order receipt, item or service details, or payment receipt'},
 {id:'fulfillment',label:'Delivery or fulfillment',slug:'fulfillment',prompt:'Carrier record, access or usage log, or service completion record'},
 {id:'communication',label:'Customer correspondence',slug:'correspondence',prompt:'Relevant messages only, with unrelated details removed'},
 {id:'terms',label:'Terms or product description',slug:'terms-and-listing',prompt:'Listing, applicable policy, or cancellation terms shown at purchase'},
 {id:'billing',label:'Billing, refunds, or cancellation',slug:'billing',prompt:'Redacted charge and refund receipts, or cancellation confirmation'},
 {id:'authorization',label:'Payment or authorization records',slug:'authorization',prompt:'Redacted payment verification, relevant activity logs, or a record of genuine authorization'}
]);
const kinds = Object.freeze({
 physical:'Physical goods',
 digital:'Digital goods',
 service:'Services',
 recurring:'Recurring subscription',
 other:'Other or not sure'
});
const kindsDelivery = Object.freeze({
 physical:'Carrier tracking and proof of delivery tied to the disputed order.',
 digital:'Dated access or download logs tied to the purchase.',
 service:'Dated records of the work performed or the appointment completed.',
 recurring:'Dated records of account access or use during the disputed period.',
 other:'Dated records showing what was actually delivered or provided.'
});
const reasons = Object.freeze({
 'not-received':{label:'Product or service not received',slots:['purchase','fulfillment','communication'],notes:['Check the promised delivery or completion date against the actual timeline.','Tie the evidence to this order and acknowledge any documented delay or delivery failure.']},
 'not-as-described':{label:'Product unacceptable or not as described',slots:['purchase','terms','communication','fulfillment'],notes:['Compare the listing or agreement shown at purchase with what was delivered.','Include the customer’s specific complaint and any documented repair, return, replacement, or refund.']},
 'unauthorized':{label:'Payment not recognized or unauthorized',slots:['purchase','authorization','fulfillment','communication'],notes:['Check any authentication details supplied by your processor. Do not infer consent from the absence of evidence.','Use only necessary, redacted account activity or communication linked to this transaction.']},
 'duplicate':{label:'Duplicate charge',slots:['purchase','billing'],notes:['Compare both charge references, amounts, currencies, dates, and order references.','If there were two distinct purchases, use records for both. If a charge was reversed, attach the actual refund record.']},
 'credit-not-processed':{label:'Credit or refund not processed',slots:['purchase','billing','terms','communication'],notes:['If a refund was actually issued, record its date, amount, and processor reference. Distinguish requested, pending, and completed.','If no refund was issued, describe the documented state and the policy shown at purchase.']},
 'subscription-canceled':{label:'Subscription canceled',slots:['purchase','terms','communication','billing'],notes:['Compare the cancellation request or confirmation time with the disputed billing period.','If applicable, include the terms disclosed at signup and records of any credit or cancellation.']},
 'other':{label:'Other or unsure',slots:['purchase','communication'],notes:['Read the actual claim and reason code in the processor portal.','Add only verifiable facts and attachments relevant to that claim.']}
});
const limitNote='PDF, JPG, or PNG only. Up to 4 MiB each, 12 files and 16 MiB total. Use redacted copies.';
const privacyNote='Do not enter full card numbers, security codes, passwords, bank statements, or identity documents. The tool does not redact or inspect the contents of attachments.';

export const spec = {
 id:'chargeback-evidence-pack',
 title:'Chargeback Evidence Pack',
 category:'Merchant',
 description:'Organize your actual records into a reason-specific checklist and a draft response packet. Review and submit manually in your payment portal.',
 keywords:'chargeback dispute response evidence receipt stripe shopify payments proof of delivery refund duplicate unauthorized order',
 instructions:[
  'Use the reason and, if available, the deadline shown in your processor portal. Enter only facts you can support.',
  'Add redacted evidence by type. A file’s presence is not proof that the evidence is sufficient.',
  'Download the working packet for review. It is not a submission file or a guarantee of recovery.'
 ],
 files:evidence.map(item=>({
  id:item.id,label:item.label,accept:ACCEPT,help:item.prompt+'. '+limitNote,optional:true,multiple:true,maxFiles:12,maxMiB:4
 })),
 fields:[
  {id:'reason',label:'Dispute reason',type:'select',value:'not-received',options:Object.entries(reasons).map(([id,s])=>[id,s.label]),required:true},
  {id:'productKind',label:'What was sold?',type:'select',value:'physical',options:Object.entries(kinds),required:true},
  {id:'processor',label:'Payment processor',type:'select',value:'stripe',options:[['stripe','Stripe'],['shopify','Shopify Payments'],['paypal','PayPal'],['other','Other']],required:true},
  {id:'orderRef',label:'Order or case reference',type:'text',value:'',placeholder:'ORDER-1042',help:'An order number or local case label, not a customer name or card number.',required:true},
  {id:'paymentDate',label:'Payment date (optional)',type:'date',value:''},
  {id:'deadline',label:'Response deadline from your portal (optional)',type:'date',value:'',help:'Copy the date from the portal. This tool does not determine the deadline or its time zone.'},
  {id:'timeline',label:'Factual timeline',type:'textarea',value:'',placeholder:'2026-11-03 — Order placed\n2026-11-04 — Order shipped; carrier reference recorded',help:'Use one dated event per line when possible. Include known gaps; do not guess. '+privacyNote,required:true},
  {id:'notes',label:'Additional facts or known gaps (optional)',type:'textarea',value:'',placeholder:'Explain what a document shows or what is still missing.'}
 ],
 action:'Build evidence pack',
 references:[
  ['Stripe: responding to disputes','https://docs.stripe.com/disputes/responding'],
  ['Stripe: evidence by dispute reason','https://docs.stripe.com/disputes/categories']
 ]
};
const processorLabels={stripe:'Stripe',shopify:'Shopify Payments',paypal:'PayPal',other:'Other'};
const getOwn=(obj,key)=>typeof key==='string'&&Object.prototype.hasOwnProperty.call(obj,key)?obj[key]:undefined;

function luhn(s) {
 if(/^([0-9])\1+$/.test(s)) return false;
 let sum=0,double=false;
 for(let i=s.length-1;i>=0;i--) {let d=s.charCodeAt(i)-48;if(double&&(d*=2)>9)d-=9;sum+=d;double=!double;}
 return sum%10===0;
}
function sensitiveText(input) {
 const strings=input.normalize('NFKC');
 if(/\b(?:cvv2?|cvc2?|card\s+security\s+code)\s*[:=#-]?\s*\d{3,4}\b/i.test(strings))return true;
 if(/\b(?:aadhaar|ssn|social\s+security\s+number|passport\s+number|bank\s+account\s+number)\s*[:=#-]?\s*[a-z]?\d{4,}/i.test(strings))return true;
 if(/\b(?:password|API[ _-]?key|access[ _-]?token)\s*[:=]\s*\S{3,}/i.test(strings))return true;
 for(const candidate of strings.matchAll(/(?<!\d)(?:\d[ -]?){12,18}\d(?![ -]?\d)/g)){
  const n=candidate[0].replace(/[ -]/g,'');if(n.length>=13&&luhn(n))return true;
 }
 return false;
}
function cleanText(s,label,limit,min=0){
 if(s==null)s='';
 if(typeof s!=='string')throw Error(label+' is invalid.');
 const out=s.replace(/\r\n?/g,'\n').trim();
 if(out.length<min||out.length>limit)throw Error(label+' must contain '+(min?min+'–':'at most ')+limit+' characters.');
 // Preserve Unicode and newlines; reject binary/control text and direction-overrides.
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(out))throw Error(label+' contains unsupported control characters.');
 if(sensitiveText(out))throw Error(label+' may contain sensitive payment or identity data. Remove it or use a redacted reference.');
 return out;
}
function dateOrEmpty(s,label) {
 if(s==null||s==='')return '';
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number(s.slice(0,4))<1900)throw Error(label+' must be a valid calendar date.');
 const date=new Date(s+'T00:00:00.000Z');
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==s)throw Error(label+' must be a valid calendar date.');
 return s;
}
function readSelection(values={}){
 const reason=values.reason??'not-received',productKind=values.productKind??'physical',processor=values.processor??'stripe';
 if(!getOwn(reasons,reason)||!getOwn(kinds,productKind)||!getOwn(processorLabels,processor))throw Error('Select a listed dispute reason, sale type, and processor.');
 const orderRef=cleanText(values.orderRef,'Order or case reference',60,1);
 if(!/^[\p{L}\p{N} ._#-]+$/u.test(orderRef)||!/[\p{L}\p{N}]/u.test(orderRef))throw Error('Use a simple order or case reference without contact details.');
 return {
  reason,productKind,processor,orderRef,
  paymentDate:dateOrEmpty(values.paymentDate,'Payment date'),deadline:dateOrEmpty(values.deadline,'Response deadline'),
  timeline:cleanText(values.timeline,'Factual timeline',7000,6),notes:cleanText(values.notes,'Additional facts',4000)
 };
}
function normalizedFileName(name) {
 return String(name??'').normalize('NFKC');
}
function identifyName(name){
 if(name.length<5||name.length>200||/[\x00-\x1f\x7f/\\\u202a-\u202e\u2066-\u2069]/u.test(name))throw Error('Rename the evidence file using a short, safe name.');
 if(sensitiveText(name)||/(?:credit|debit|payment|bank)[-_. ]*(?:card|statement)\b|\b(?:aadhaar|passport|driver[-_. ]*licen[cs]e|government[-_. ]*id|tax[-_. ]*return|full[-_. ]*card)\b/i.test(name))
  throw Error('An evidence filename appears to describe sensitive card, bank, or identity records. Choose a redacted, relevant copy instead.');
 const ext=/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
 if(!['pdf','png','jpg','jpeg'].includes(ext))throw Error('Use PDF, PNG, or JPEG evidence files only.');
 const cleaned=name.slice(0,-(ext.length+1)).replace(/[^\p{L}\p{N}._ -]+/gu,'-').trim().replace(/^[.-]+|[.-]+$/g,'');
 const leaf=Array.from(cleaned).slice(0,60).join('').replace(/[. -]+$/g,'')||'record';
 return {ext,leaf};
}
function pngBytes(b){
 if(b.length<45||![137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return false;
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 let image=false,count=0;
 for(let p=8;p+12<=b.length;){
  if(++count>8192)return false;
  const n=view.getUint32(p),end=p+12+n;if(end>b.length)return false;
  const type=String.fromCharCode(...b.subarray(p+4,p+8));
  if(!/^[A-Za-z]{4}$/.test(type)||crc32([b.subarray(p+4,p+8+n)])!==view.getUint32(p+8+n))return false;
  if(count===1){
   if(type!=='IHDR'||n!==13)return false;
   const w=view.getUint32(p+8),h=view.getUint32(p+12);
   if(!w||!h||w>12000||h>12000||w*h>16000000)return false;
  }else if(type==='IHDR'||['acTL','fdAT','fcTL'].includes(type))return false;
  if(type==='IDAT'&&n)image=true;
  if(type==='IEND')return n===0&&image&&end===b.length;
  p=end;
 }
 return false;
}
function jpegBytes(b){
 if(b.length<20||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return false;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 let frame=false;
 for(let p=2,segments=0;p+3<b.length&&++segments<8192;){
  if(b[p++]!==255)return false;
  while(b[p]===255)p++;
  const m=b[p++];
  if(p+2>b.length||m===0xd9)return false;
  const n=v.getUint16(p);if(n<2||p+n>b.length)return false;
  if(m===0xda)return frame&&n>=6&&p+n<b.length-2;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(m)){
   if(n<8)return false;
   const h=v.getUint16(p+3),w=v.getUint16(p+5);
   if(!w||!h||w>12000||h>12000||w*h>16000000)return false;
   frame=true;
  }
  p+=n;
 }
 return false;
}
function bytesMatch(bytes,ext){
 if(ext==='pdf'){
  if(bytes.length<35)return false;
  const head=new TextDecoder('ascii').decode(bytes.subarray(0,16));
  const tail=new TextDecoder('ascii').decode(bytes.subarray(Math.max(0,bytes.length-256)));
  const marker=/(?:^|[\r\n])startxref[\x09\x0a\x0c\x0d\x20]+([0-9]{1,10})[\x09\x0a\x0c\x0d\x20]+%%EOF[\x09\x0a\x0c\x0d\x20]*$/.exec(tail);
  return /^%PDF-[12]\.[0-9](?:\r\n?|\n)/.test(head)&&!!marker&&Number(marker[1])<bytes.length;
 }
 return ext==='png'?pngBytes(bytes):jpegBytes(bytes);
}
async function collect(files,progress){
 if(!files||typeof files!=='object')throw Error('Invalid evidence selection.');
 for(const k of Object.keys(files))if(!evidence.some(e=>e.id===k))throw Error('Use only the listed evidence attachment slots.');
 const selected=[];
 let total=0;
 for(const role of evidence){
  const list=files[role.id]??[];
  if(!Array.isArray(list))throw Error('Invalid evidence selection for '+role.label+'.');
  for(const [i,file] of list.entries()){
   if(!(file instanceof Blob)||typeof file.name!=='string'||!file.size||file.size>MAX_FILE)throw Error('Each file must be between 1 byte and 4 MiB.');
   total+=file.size;
   if(selected.length>=MAX_FILES||total>MAX_TOTAL)throw Error('Choose no more than 12 evidence files and 16 MiB combined.');
   const {ext,leaf}=identifyName(normalizedFileName(file.name));
   const match=({'pdf':'application/pdf','png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg'})[ext];
   if(file.type&&file.type!=='application/octet-stream'&&file.type!==match&&!(match==='image/jpeg'&&file.type==='image/jpg'))
    throw Error('An evidence file’s type does not match its extension.');
   selected.push({role:role.id,filename:'evidence/'+role.slug+'/'+String(i+1).padStart(2,'0')+'-'+leaf+'.'+(ext==='jpeg'?'jpg':ext),mime:match,size:file.size,ext,file});
  }
 }
 const packed=new Map(),index=[];
 for(const {role,filename,mime,size,ext,file} of selected){
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length!==size||!bytesMatch(bytes,ext))throw Error('An attachment does not match its supported PDF, PNG, or JPEG format.');
  packed.set(filename,bytes);
  index.push({role,filename,mime,size});
  progress('Checked '+index.length+' of '+selected.length+' evidence files.');
 }
 return {packed,index};
}
function slotHint(slot,productKind) {
 return slot.id==='fulfillment'?kindsDelivery[productKind]:slot.prompt+'.';
}
function checklistFor(form,index) {
 const selected=reasons[form.reason], counted=new Map();
 for(const file of index)counted.set(file.role,(counted.get(file.role)??0)+1);
 return evidence.map(slot=>({
  id:slot.id,label:slot.label,suggested:selected.slots.includes(slot.id),files:counted.get(slot.id)??0,hint:slotHint(slot,form.productKind)
 }));
}
function reviewWarningsFor(form) {
 // dateOrEmpty validates fixed-width ISO dates; compare calendar days without guessing a time zone.
 return form.paymentDate&&form.deadline&&form.deadline<form.paymentDate
  ?['The response deadline you entered is earlier than the payment date. Check both dates in your payment portal.']
  :[];
}
function asDraft(form,index,checklist,reviewWarnings) {
 const category=reasons[form.reason].label;
 return [
  'CHARGEBACK REVIEW DRAFT',
  'For merchant review only. This file was not submitted.',
  '',
  'Order or case reference: '+form.orderRef,
  'Payment processor: '+processorLabels[form.processor],
  'Reason selected: '+category,
  'What was sold: '+kinds[form.productKind],
  'Payment date: '+(form.paymentDate||'Not provided'),
  'Response deadline (copied by merchant): '+(form.deadline||'Not provided; confirm in your payment portal'),
  '',
  ...(reviewWarnings.length?['DATE REVIEW',...reviewWarnings,'']:[]),
  'FACTUAL TIMELINE — MERCHANT ENTRY',
  form.timeline,
  '',
  'ADDITIONAL FACTS OR KNOWN GAPS — MERCHANT ENTRY',
  form.notes||'Not provided.',
  '',
  'ATTACHMENTS ADDED',
  ...(index.length?index.map(x=>'• '+x.filename+' ('+x.size+' bytes)'):['No files attached.']),
  '',
  'SUGGESTED EVIDENCE TO REVIEW',
  ...checklist.filter(c=>c.suggested).map(c=>'• '+c.label+': '+(c.files?c.files+' file'+(c.files===1?'':'s')+' attached':'not attached')+'. '+c.hint),
  '',
  'Verify each statement against the actual record. Remove unrelated personal data.',
  'Do not submit this ZIP. Review the category and file requirements in your payment portal, and submit manually if appropriate.',
  ''
 ].join('\n');
}
function asChecklist(form,items,reviewWarnings){
 return [
  'EVIDENCE CHECKLIST — '+reasons[form.reason].label.toUpperCase(),
  'These are suggestions, not requirements or a judgment about this dispute.',
  '',
  ...(reviewWarnings.length?['DATE REVIEW',...reviewWarnings,'']:[]),
  ...reasons[form.reason].notes.map(n=>'• '+n),
  '',
  ...items.map(x=>[x.suggested?(x.files?'[Attached] ':'[Consider adding] '):'[Optional] ',x.label,': ',x.hint].join('')),
  '',
  'Before submission:',
  '• Check the reported reason, deadline, and time zone in your payment portal.',
  '• Review what the processor accepts for each evidence type. It may require one file per type.',
  '• Add only genuine records that relate to the actual dispute. Do not include full payment credentials or unrelated identity information.',
  '• Do not submit this ZIP; use it to review and prepare the individual files your processor requests.',
  '',
  'References (Stripe):',
  ...spec.references.map(([label,url])=>label+': '+url),
  ''
 ].join('\n');
}
export async function run({files={},values={},progress=()=>{}}={}){
 const form=readSelection(values),{packed,index}=await collect(files,progress);
 const checklist=checklistFor(form,index);
 const reviewWarnings=reviewWarningsFor(form);
 const draft=asDraft(form,index,checklist,reviewWarnings);
 const suggestions=checklist.filter(c=>c.suggested),gaps=suggestions.filter(c=>!c.files).length;
 packed.set('01-review-draft.txt',T.encode(draft));
 packed.set('02-evidence-checklist.txt',T.encode(asChecklist(form,checklist,reviewWarnings)));
 packed.set('03-attachment-index.json',T.encode(JSON.stringify({attachments:index,checklist:checklist.map(({id,suggested,files})=>({id,suggested,files}))},null,2)+'\n'));
 progress('Packing the local evidence bundle…');
 const zip=await makeZip(packed);
 return {
  summary:'Prepared a review packet for '+form.orderRef+'. The timeline is your own entry; nothing was submitted.',
  metrics:[['Evidence files',index.length],['Suggested evidence types',suggestions.length],['Suggested types without a file',gaps]],
  table:{headers:['Evidence type','For this reason','Files added','What to check'],rows:checklist.map(c=>[c.label,c.suggested?'Suggested':'Optional',String(c.files),c.hint])},
  downloads:[
   {name:'chargeback-evidence-pack.zip',blob:new Blob([zip],{type:'application/zip'})},
   {name:'chargeback-review-draft.txt',blob:new Blob([draft],{type:'text/plain;charset=utf-8'})}
  ],
  warnings:[
   ...reviewWarnings,
   gaps?'Some suggested evidence types have no attached file. Verify what your processor asks for.':'Files were organized by type; their relevance and sufficiency were not checked.',
   'This packet is for review. Do not submit the ZIP. Follow your payment portal’s instructions for individual evidence files.',
   'Review the contents of the packet for private information before sharing it.'
  ]
 };
}

function samplePdf(label,reference) {
 const pdf=createPdf(),page=pdf.addPage([595,842]),bold=pdf.embedFont(fontStyles.bold);
 page.drawText('SYNTHETIC EXAMPLE - NOT REAL EVIDENCE',{x:46,y:773,size:13,font:bold});
 page.drawText(label,{x:46,y:737,size:11});
 page.drawText('Fictitious example for '+reference,{x:46,y:715,size:11});
 return new File([pdf.save()],label.toLowerCase().replace(/\s+/g,'-')+'.pdf',{type:'application/pdf'});
}
export function sample() {
 const ref='SAMPLE-1042';
 return {
  files:{purchase:[samplePdf('Sample receipt',ref)],fulfillment:[samplePdf('Sample delivery record',ref)]},
  values:{
   reason:'not-received',productKind:'physical',processor:'stripe',orderRef:ref,paymentDate:'2026-11-03',deadline:'',
   timeline:'2026-11-03 — Sample order placed.\n2026-11-04 — Sample order shipped.\n2026-11-07 — Example carrier record shows delivery to the order address.',
   notes:'Synthetic demonstration only. No real customer or transaction details. Correspondence has not been attached.'
  }
 };
}
