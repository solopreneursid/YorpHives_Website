import test from 'node:test';
import assert from 'node:assert/strict';
import {run,sample,spec} from './chargeback-evidence-pack.mjs';
import {inspectZip,readZipText,readZipEntry} from '../safe-zip.mjs';

const tinyPng = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z6AMAAMkASOpa+sIAAAAAElFTkSuQmCC','base64'));
const input=(values={},files={})=>({files,values:{orderRef:'TEST-2',timeline:'2026-12-01 — Verified factual timeline.',...values}});
const archive=async r=>inspectZip(await r.downloads[0].blob.arrayBuffer());

test('synthetic sample yields a real ZIP, text draft and meaningful checklist gaps',async()=>{
 const v=sample(), progress=[];
 const r=await run({...v,progress:m=>progress.push(m)});
 assert.deepEqual(r.metrics,[['Evidence files',2],['Suggested evidence types',3],['Suggested types without a file',1]]);
 assert.deepEqual(r.downloads.map(d=>d.name),['chargeback-evidence-pack.zip','chargeback-review-draft.txt']);
 assert.match(r.summary,/SAMPLE-1042.*nothing was submitted/i);
 const a=await archive(r);
 assert.deepEqual([...a.entries.keys()],[
  'evidence/purchase/01-sample-receipt.pdf',
  'evidence/fulfillment/01-sample-delivery-record.pdf',
  '01-review-draft.txt','02-evidence-checklist.txt','03-attachment-index.json'
 ]);
 const receipt=await readZipEntry(a,'evidence/purchase/01-sample-receipt.pdf');
 assert.deepEqual(receipt,new Uint8Array(await v.files.purchase[0].arrayBuffer()));
 const draft=await readZipText(a,'01-review-draft.txt');
 assert.equal(draft,await r.downloads[1].blob.text());
 assert.ok(draft.includes(v.values.timeline));
 assert.match(draft,/not provided; confirm in your payment portal/i);
 assert.match(draft,/Customer correspondence: not attached/);
 assert.ok(!draft.includes('2026-11-21'));
 const index=JSON.parse(await readZipText(a,'03-attachment-index.json'));
 assert.equal(index.attachments.length,2);
 assert.ok(index.checklist.some(x=>x.id==='communication'&&x.suggested&&x.files===0));
 assert.ok(progress.some(x=>x.includes('2 of 2')));
});

test('all reason options produce the corresponding checklist; no attachment is invented',async()=>{
 const opts=spec.fields.find(x=>x.id==='reason').options, check={
  'not-received':[/dated access or download logs/i,'Delivery or fulfillment','Payment or authorization records'],
  'not-as-described':[/specific complaint/i,'Terms or product description','Payment or authorization records'],
  unauthorized:[/authentication details/i,'Payment or authorization records','Terms or product description'],
  duplicate:[/compare both charge references/i,'Billing, refunds, or cancellation','Delivery or fulfillment'],
  'credit-not-processed':[/distinguish requested, pending, and completed/i,'Billing, refunds, or cancellation','Payment or authorization records'],
  'subscription-canceled':[/disputed billing period/i,'Terms or product description','Delivery or fulfillment'],
  other:[/reason code in the processor portal/i,'Purchase records','Billing, refunds, or cancellation']
 };
 for(const [reason] of opts){
  const r=await run(input({reason,productKind:'digital',deadline:'2028-02-29'}));
  const [line,suggested,optional]=check[reason];
  const a=await archive(r),checklist=await readZipText(a,'02-evidence-checklist.txt'),draft=await readZipText(a,'01-review-draft.txt');
  assert.match(checklist,line);
  assert.ok(r.table.rows.some(([label,status,n])=>label===suggested&&status==='Suggested'&&n==='0'));
  assert.ok(r.table.rows.some(([label,status])=>label===optional&&status==='Optional'));
  assert.match(draft,/Response deadline \(copied by merchant\): 2028-02-29/);
  assert.match(draft,/No files attached/);
  assert.equal([...a.entries.keys()].filter(key=>key.startsWith('evidence/')).length,0);
 }
});

test('merchant Unicode facts are preserved byte-for-byte in the text body',async()=>{
 const timeline='2026-11-16 — ग्राहक ने जवाब दिया।\n2026-11-17 — Suscripción cancelada; 東京 🧾';
 const r=await run(input({timeline,notes:'قيد المراجعة'}));
 assert.ok((await r.downloads[1].blob.text()).includes(timeline));
 assert.ok((await r.downloads[1].blob.text()).includes('قيد المراجعة'));
});

test('rejects payment credentials and unsupported or misleading files',async()=>{
 await assert.rejects(run(input({notes:'card security code: 321'})),/sensitive/i);
 await assert.rejects(run(input({notes:'number 4111-1111-1111-1111'})),/sensitive/i);
 await assert.rejects(run(input({notes:'Passport number A1234567'})),/sensitive/i);
 await assert.rejects(run(input({reason:'constructor'})),/listed dispute reason/i);
 await assert.rejects(run(input({deadline:'2026-02-29'})),/valid calendar date/i);
 await assert.rejects(run(input({}, {purchase:[new File(['bad-pdf'],'receipt.pdf',{type:'application/pdf'})]})),/does not match.*format/i);
 await assert.rejects(run(input({}, {purchase:[new File(['html disguised'],'test.svg',{type:'image/svg+xml'})]})),/only/i);
 const receipt=sample().files.purchase[0];
 await assert.rejects(run(input({}, {purchase:[new File([receipt],'passport.pdf',{type:'application/pdf'})]})),/sensitive/i);
 await assert.rejects(run(input({}, {purchase:[new File([receipt],'invoice.png',{type:'image/png'})]})),/does not match.*format/i);
 await assert.rejects(run(input({}, {purchase:[new File([receipt],'../escape.pdf',{type:'application/pdf'})]})),/safe name/i);
 await assert.rejects(run(input({}, {purchase:Array(13).fill(receipt)})),/no more than 12/i);
});

test('copies verified PNG and JPEG attachments unchanged and rejects damaged PNG',async()=>{
 const jpeg=new Uint8Array(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAIAAgBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAABf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8ADf/Z','base64'));
 const r=await run(input({},{
  communication:[new File([tinyPng],'message.png',{type:'image/png'})],
  fulfillment:[new File([jpeg],'delivery.jpeg',{type:'image/jpeg'})]
 }));
 const a=await archive(r);
 assert.deepEqual(await readZipEntry(a,'evidence/correspondence/01-message.png'),tinyPng);
 assert.deepEqual(await readZipEntry(a,'evidence/fulfillment/01-delivery.jpg'),jpeg);
 const bad=tinyPng.slice();bad[40]^=128;
 await assert.rejects(run(input({},{communication:[new File([bad],'message.png',{type:'image/png'})]})),/does not match.*format/i);
});
