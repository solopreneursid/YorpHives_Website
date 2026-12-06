import test from 'node:test';
import assert from 'node:assert/strict';
import {pageOrder,fitDimensions,searchTarget,imageHeader} from './core.mjs';
import {PDFDocument} from './vendor/pdf-lib.mjs';
import {processPdf} from './pdf.mjs';
test('page order, reverse, duplicates and validation',()=>{
 assert.deepEqual(pageOrder('3,1-2,3-1',3),[2,0,1,2,1,0]);
 for(const s of ['0','4','1,,2','a','1-0',''])assert.throws(()=>pageOrder(s,3));
 assert.throws(()=>pageOrder('1-300,1',300));
});
test('dimensions never upscale',()=>{assert.deepEqual(fitDimensions(4000,2000,1000),[1000,500]);assert.deepEqual(fitDimensions(30,20,100),[30,20]);});
test('target chooses largest sampled resolution then quality',async()=>{
 const encode=async(w,h,q)=>new Blob([new Uint8Array(Math.ceil(w*h*q))],{type:'image/webp'});
 const r=await searchTarget({width:100,height:100,maxEdge:100,target:2000,format:'image/webp',encode});
 assert.equal(r.width,100);assert.equal(r.quality,.16);assert.equal(r.metTarget,true);assert.ok(r.blob.size<=2000);
});
test('unattainable size returns honest result',async()=>{
 const r=await searchTarget({width:10,height:10,maxEdge:10,target:1024,format:'image/png',encode:async()=>new Blob([new Uint8Array(2000)],{type:'image/png'})});
 assert.equal(r.metTarget,false);
});
test('reject unexpected MIME and invalid image',async()=>{
 await assert.rejects(searchTarget({width:10,height:10,maxEdge:10,target:1024,format:'image/webp',encode:async()=>new Blob(['x'],{type:'image/png'})}));
 assert.throws(()=>imageHeader(new Uint8Array(30)));
});
test('PNG dimensions and preflight pixel limit',()=>{
 const b=new Uint8Array(24);b.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
 const v=new DataView(b.buffer);v.setUint32(16,20);v.setUint32(20,30);
 assert.deepEqual(imageHeader(b),{mime:'image/png',width:20,height:30});
 v.setUint32(16,20000);assert.throws(()=>imageHeader(b));
});
async function fixture(widths){const d=await PDFDocument.create();for(const w of widths)d.addPage([w,500]);return new Blob([await d.save()],{type:'application/pdf'});}
async function inspect(result){return PDFDocument.load(await result.blob.arrayBuffer());}
test('PDF merge and selected order preserve page widths',async()=>{
 const a=await fixture([200,300]),b=await fixture([400]);
 const merged=await processPdf([a,b],{operation:'merge'});
 assert.deepEqual((await inspect(merged)).getPages().map(p=>p.getWidth()),[200,300,400]);
 const selected=await processPdf([merged.blob],{operation:'select',selection:'3,1'});
 assert.deepEqual((await inspect(selected)).getPages().map(p=>p.getWidth()),[400,200]);
});
test('PDF rotation and optimization are valid; optimization never grows',async()=>{
 const a=await fixture([200,300]);
 const r=await processPdf([a],{operation:'rotate',selection:'2',rotation:90});
 assert.deepEqual((await inspect(r)).getPages().map(p=>p.getRotation().angle),[0,90]);
 const o=await processPdf([a],{operation:'optimize'});
 assert.equal((await inspect(o)).getPageCount(),2);assert.ok(o.blob.size<=a.size);
 await assert.rejects(processPdf([new Blob(['not a pdf'])],{operation:'optimize'}));
});
