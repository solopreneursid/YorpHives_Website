// Independent accuracy acceptance tests for the local dispute organizer.
// Baseline: https://docs.stripe.com/disputes/categories
// and https://docs.stripe.com/disputes/responding (Stripe Dashboard, not Issuing).
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {deflateSync, crc32} from 'node:zlib';
import {run, spec} from './chargeback-evidence-pack.mjs';

const settings = {
 reason: 'not-received', processor: 'stripe', productKind: 'physical',
 orderRef: 'V9-ACCURACY-1042', paymentDate: '2026-12-01', deadline: '2027-01-03',
 timeline: '2026-12-01 — ग्राहक ने पुष्टि की।\n2026-12-06 — Envío a 東京; اَلْعَرَبِيَّةُ 📦',
 notes: '待ち：配送の記録。 検証は未完了。'
};

// Independent fixture writers, not using the toolkit's PDF or PNG encoders.
function pdf(label) {
 const instructions = 'BT /F1 14 Tf 10 90 Td (' + label + ') Tj ET\n';
 const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 120] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
  '<< /Length ' + instructions.length + ' >>\nstream\n'+instructions+'endstream',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
 ];
 let file='%PDF-1.4\n'; const offsets=[];
 for(const [i, obj] of objects.entries()){
  offsets.push(file.length); file += (i+1)+' 0 obj\n'+obj+'\nendobj\n';
 }
 const offset=file.length;
 file += 'xref\n0 6\n0000000000 65535 f \n';
 for (const pos of offsets) file += String(pos).padStart(10,'0')+' 00000 n \n';
 file += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n';
 return Buffer.from(file,'ascii');
}
function png() {
 const makeChunk=(name,body)=>{
  const bytes=Buffer.concat([Buffer.from(name,'ascii'),body]), header=Buffer.alloc(4), checksum=Buffer.alloc(4);
  header.writeUInt32BE(body.length); checksum.writeUInt32BE(crc32(bytes));
  return Buffer.concat([header,bytes,checksum]);
 };
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(1,0);ihdr.writeUInt32BE(1,4);ihdr[8]=8;ihdr[9]=2;
 return Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),makeChunk('IHDR',ihdr),
  makeChunk('IDAT',deflateSync(Buffer.from([0,84,144,210]))),
  makeChunk('IEND',Buffer.alloc(0))
 ]);
}
// 2×2 RGB image independently generated with Pillow for this test.
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCUAEqe/9k=', 'base64');
async function inspectUsingPython(result){
 const archive=await result.downloads.find(x=>x.name.endsWith('.zip')).blob.arrayBuffer();
 const program=[
  'import zipfile, json, hashlib, sys, io',
  'with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:',
  '    assert z.testzip() is None, "independent CRC validation failed"',
  '    assert len(z.namelist()) == len(set(z.namelist())), "duplicate ZIP entry"',
  '    result = {n:{"size":len(z.read(n)),"sha256":hashlib.sha256(z.read(n)).hexdigest()} for n in z.namelist()}',
  '    for n in ["01-review-draft.txt","02-evidence-checklist.txt","03-attachment-index.json"]:',
  '        result[n]["text"] = z.read(n).decode("utf-8", "strict")',
  '    print(json.dumps(result,ensure_ascii=False))'
 ].join('\n');
 return JSON.parse(execFileSync('python3',['-c',program],{input:Buffer.from(archive),encoding:'utf8'}));
}
const hash=async b=>Buffer.from(await crypto.subtle.digest('SHA-256',b)).toString('hex');

test('accuracy/disputes: warn about an earlier response deadline without changing dates or blocking preparation',async()=>{
 const warning='The response deadline you entered is earlier than the payment date. Check both dates in your payment portal.';
 const cases=[
  ['2026-12-01','2026-11-25',true],
  ['2026-12-01','2026-12-01',false],
  ['2026-12-01','2026-12-02',false],
  ['2026-12-01','',false],
  ['','2026-11-25',false],
  ['','',false],
 ];
 for(const [paymentDate,deadline,flag] of cases){
  const result=await run({files:{},values:{...settings,paymentDate,deadline}});
  const label=JSON.stringify([paymentDate,deadline]);
  assert.equal(result.warnings.includes(warning),flag,label);
  const contents=await inspectUsingPython(result);
  const draft=await result.downloads.find(x=>x.name.endsWith('.txt')).blob.text();
  assert.equal(draft,contents['01-review-draft.txt'].text,label);
  assert.equal(draft.includes(warning),flag,label);
  assert.equal(contents['02-evidence-checklist.txt'].text.includes(warning),flag,label);
  assert.ok(draft.includes('Payment date: '+(paymentDate||'Not provided')+'\n'),label);
  assert.ok(draft.includes('Response deadline (copied by merchant): '+(deadline||'Not provided; confirm in your payment portal')+'\n'),label);
  assert.match(result.summary,/nothing was submitted/);
 }
});

test('accuracy/disputes: independent ZIP integrity and all attachment bytes; exact stated Unicode facts and deadline; missing evidence exposed',async()=>{
 const receipt=pdf('Test invoice, not real evidence'), track=png();
 const files={
  purchase:[new File([receipt],'invoice.pdf',{type:'application/pdf'})],
  fulfillment:[new File([track],'tracking.png',{type:'image/png'}),new File([jpeg],'delivery.jpeg',{type:'image/jpeg'})]
 };
 const result=await run({files,values:settings});
 const contents=await inspectUsingPython(result);
 const entries=[
  'evidence/purchase/01-invoice.pdf',
  'evidence/fulfillment/01-tracking.png',
  'evidence/fulfillment/02-delivery.jpg'
 ];
 assert.deepEqual(Object.keys(contents),[...entries,'01-review-draft.txt','02-evidence-checklist.txt','03-attachment-index.json']);
 for(const [i,payload] of [receipt,track,jpeg].entries()){
  assert.equal(contents[entries[i]].size,payload.length);
  assert.equal(contents[entries[i]].sha256,await hash(payload));
 }
 const index=JSON.parse(contents['03-attachment-index.json'].text);
 assert.deepEqual(index.attachments.map(x=>[x.role,x.filename,x.size]),[
  ['purchase',entries[0],receipt.length],['fulfillment',entries[1],track.length],
  ['fulfillment',entries[2],jpeg.length]
 ]);
 assert.deepEqual(index.checklist.find(x=>x.id==='communication'),{id:'communication',suggested:true,files:0});
 const draft=contents['01-review-draft.txt'].text;
 const external=await result.downloads.find(x=>x.name.endsWith('.txt')).blob.text();
 assert.equal(external,draft);
 assert.match(draft,/Order or case reference: V9-ACCURACY-1042\n/);
 assert.match(draft,/Payment date: 2026-12-01\n/);
 assert.match(draft,/Response deadline \(copied by merchant\): 2027-01-03\n/);
 assert.equal(draft.split('FACTUAL TIMELINE — MERCHANT ENTRY\n')[1].split('\n\nADDITIONAL FACTS')[0],settings.timeline);
 assert.equal(draft.split('ADDITIONAL FACTS OR KNOWN GAPS — MERCHANT ENTRY\n')[1].split('\n\nATTACHMENTS ADDED')[0],settings.notes);
 assert.match(draft,/Customer correspondence: not attached/);
 assert.match(draft,/This file was not submitted/);
 assert.match(draft,/Do not submit this ZIP/);
 assert.match(contents['02-evidence-checklist.txt'].text,/suggestions, not requirements/);
 assert.deepEqual(Object.fromEntries(result.metrics),{'Evidence files':3,'Suggested evidence types':3,'Suggested types without a file':1});
});

// Stripe's recommendations vary by network, product, and rebuttal. Below are
// core evidence concepts only; no "required" or acceptance assertion.
const cases = [
 ['not-received','physical','Delivery or fulfillment',/carrier tracking and proof of delivery/i],
 ['not-received','digital','Delivery or fulfillment',/access or download logs/i],
 ['not-received','service','Delivery or fulfillment',/work performed or the appointment/i],
 ['not-as-described','physical','Terms or product description',/listing.*policy/i],
 ['unauthorized','digital','Payment or authorization records',/payment verification.*activity logs/i],
 ['duplicate','physical','Billing, refunds, or cancellation',/charge and refund receipts/i],
 ['credit-not-processed','physical','Billing, refunds, or cancellation',/charge and refund receipts/i],
 ['subscription-canceled','recurring','Terms or product description',/cancellation terms/i],
 ['other','other','Customer correspondence',/relevant messages/i]
];
test('accuracy/disputes: Stripe-aligned core suggestions across reasons; optional fields not manufactured and no engine network access',async t=>{
 const originalFetch=globalThis.fetch;let attempted=0;
 globalThis.fetch=async()=>{attempted++;throw Error('Networking must not be attempted');};
 try{
  for(const [reason,kind,slot,hint] of cases){
   const result=await run({files:{},values:{...settings,reason,productKind:kind,paymentDate:'',deadline:'',notes:''}});
   const resultRow=result.table.rows.find(row=>row[0]===slot);
   assert.deepEqual(resultRow.slice(1,3),['Suggested','0'],reason+' / '+kind);
   assert.match(resultRow[3],hint);
   assert.equal(Object.fromEntries(result.metrics)['Evidence files'],0);
   assert.equal(Object.fromEntries(result.metrics)['Suggested evidence types'],Object.fromEntries(result.metrics)['Suggested types without a file']);
   const draft=await result.downloads.find(d=>d.name.endsWith('.txt')).blob.text();
   assert.match(draft,/Payment date: Not provided\n/);
   assert.match(draft,/Response deadline \(copied by merchant\): Not provided; confirm in your payment portal/);
   assert.match(draft,/No files attached/);
   assert.match(draft,/ADDITIONAL FACTS OR KNOWN GAPS — MERCHANT ENTRY\nNot provided\./);
   assert.doesNotMatch(draft,/\b(guaranteed recovery|submitted successfully)\b/i);
  }
  assert.equal(attempted,0);
 }finally{globalThis.fetch=originalFetch;}
 assert.ok(spec.references.some(([,url])=>url==='https://docs.stripe.com/disputes/categories'));
});

test('accuracy/disputes: rejects bad dates, unmatched file format, path separators, over-limit evidence',async()=>{
 const input=(files={},values={})=>run({files,values:{...settings,...values}});
 await assert.rejects(input({}, {paymentDate:'2026-02-29'}),/valid calendar date/);
 await assert.rejects(input({}, {deadline:'2027-13-01'}),/valid calendar date/);
 await assert.rejects(input({}, {orderRef:'customer@example.test'}),/simple order or case reference/);
 await assert.rejects(input({purchase:[new File([png()],'unrelated.pdf',{type:'application/pdf'})]}),/supported PDF, PNG, or JPEG format/);
 await assert.rejects(input({purchase:[new File([pdf('Fixture')],'../invoice.pdf',{type:'application/pdf'})]}),/safe name/);
 const corrupt=png();corrupt[corrupt.length-1]^=1;
 await assert.rejects(input({purchase:[new File([corrupt],'damaged.png',{type:'image/png'})]}),/supported PDF, PNG, or JPEG format/);
 const small=new File([pdf('Fixture')],'invoice.pdf',{type:'application/pdf'});
 await assert.rejects(input({purchase:Array(7).fill(small),terms:Array(6).fill(small)}),/no more than 12 evidence files/);
 const high=new File([new Uint8Array(4*1048576+1)],'invoice.pdf',{type:'application/pdf'});
 await assert.rejects(input({purchase:[high]}),/4 MiB/);
 const withinIndividual=new File([new Uint8Array(4*1048576)],'invoice.pdf',{type:'application/pdf'});
 await assert.rejects(input({purchase:[withinIndividual,withinIndividual,withinIndividual],terms:[withinIndividual,small]}),/16 MiB combined/);
});
