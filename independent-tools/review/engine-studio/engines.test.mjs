import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanCsv,guessDelimiter,readCsv} from './csv-engine.mjs';
import {findImageUnderBudget,imageFidelity} from './budget-image.mjs';
import {jpegFrame,pageLayout,photoPdf} from './photo-pdf.mjs';

test('CSV supports quoted commas, embedded CRLF, escaped quotes, and empty cells',()=>{
 assert.deepEqual(readCsv('\uFEFFa,b,c\r\n"line\r\nnext","say ""hi""",\r\n',','),[['a','b','c'],['line\r\nnext','say "hi"','']]);
 assert.equal(guessDelimiter('a;b\nx;"c,d"\ny;c'),';');
 assert.equal(guessDelimiter('a\tb\ny\tx'), '\t');
});
test('CSV profile counts removals and safely exports formula-like strings without altering signed numbers',()=>{
 const r=cleanCsv('Name,Amount\r\n Alice , -12.5\r\nAlice,-12.5\r\n   ,  \r\n"=1+2",00123');
 assert.equal(r.report.outputRows,2);assert.equal(r.report.duplicatesRemoved,1);assert.equal(r.report.blankRemoved,1);assert.equal(r.report.cellsTrimmed,2);
 assert.equal(r.report.protectedCells,1);assert.deepEqual(r.report.columns[1].types,{number:1,boolean:0,text:1});
 assert.match(r.csv,/Alice,-12\.5/);assert.match(r.csv,/'=1\+2,00123/);
 const r2=cleanCsv('Name\r\n"\u200b@bad"\r\n"\ttext"',{trim:false});assert.equal(r2.report.protectedCells,2);
});
test('rejects malformed CSV, duplicate headers, inconsistent rows and overlong cells',()=>{
 assert.throws(()=>cleanCsv('A,A\r\n1,2'),/unique/);
 assert.throws(()=>cleanCsv('A,B\ra\rb,c',{delimiter:','}),/Expected 2 columns; found 1/);
 assert.throws(()=>cleanCsv('A,B\r"a,b',{delimiter:','}),/Unclosed/);
 assert.throws(()=>cleanCsv('A\n'+('a'.repeat(25001))),/exceeds 25,000/);
});
test('image optimizer weighs actual fidelity and tests a nonmonotonic encoder',async()=>{
 const visited=[];
 const result=await findImageUnderBudget({width:1000,height:500,maxEdge:2000,target:1024,format:'image/webp',encode:async(w,h,q)=>{
  visited.push([w,h,q]);const fits=w<=830||q===.78||q===.95;
  return new Blob([new Uint8Array(fits?(q===.78?950:990):1200)],{type:'image/webp'});
 },measure:async blob=>blob.size===950?.96:.70});
 assert.equal(result.targetMet,true);assert.equal(result.blob.size,950);assert.equal(result.width,1000);assert.ok(visited.length<=39);
});
test('image optimizer reports a miss rather than labeling fallback as under budget',async()=>{
 const r=await findImageUnderBudget({width:800,height:600,maxEdge:800,target:1024,format:'image/png',encode:async w=>new Blob([new Uint8Array(2000+w)],{type:'image/png'}),measure:async()=>1});
 assert.equal(r.targetMet,false);assert.equal(r.width,96);assert.ok(r.blob.size>1024);
});
test('image sample comparison handles opaque and transparent differences',()=>{
 const ref=new Uint8ClampedArray([255,0,0,255,255,255,255,0]),same=ref.slice(),different=new Uint8ClampedArray([0,0,255,255,255,255,255,255]);
 assert.equal(imageFidelity(ref,same,2),1);assert.ok(imageFidelity(ref,different,2)<.9);
});
test('PDF geometry keeps margins, preserves aspect ratio and obeys auto orientation',()=>{
 const portrait=pageLayout(200,400,{paper:'a4',margin:36});
 assert.equal(portrait.bottom,36);assert.equal(portrait.drawHeight,portrait.drawWidth*2);assert.ok(portrait.left>36);
 const landscape=pageLayout(800,400,{paper:'letter',orientation:'auto',margin:24});
 assert.equal(landscape.w,792);assert.equal(landscape.h,612);assert.equal(landscape.left,24);
 assert.throws(()=>pageLayout(800,400,{paper:'constructor'}),/Invalid/);
});
test('PDF writer bounds invalid raster input and emits exact cross-reference offsets',async()=>{
 const frame=Uint8Array.from([255,216,255,192,0,17,8,0,15,0,20,3,1,17,0,2,17,0,3,17,0,255,217]);
 assert.deepEqual(jpegFrame(frame),{width:20,height:15,components:3});assert.throws(()=>jpegFrame(frame.subarray(0,-1)),/Invalid/);
 const text=Buffer.from(await photoPdf([frame,frame],{paper:'letter',orientation:'portrait'}).arrayBuffer()).toString('latin1');
 assert.match(text,/\/Count 2/);
 const xref=Number(/startxref\n(\d+)/.exec(text)[1]);assert.equal(text.slice(xref,xref+4),'xref');
 for(const [i,line] of text.slice(xref).split('\n').slice(3,11).entries()){
  const at=Number(line.slice(0,10));assert.equal(text.slice(at).split('\n')[0],(i+1)+' 0 obj');
 }
});
test('Photo PDF uses the original orientation if encoded dimensions round to square',async()=>{
 const square=Uint8Array.from([255,216,255,192,0,17,8,0,32,0,32,3,1,17,0,2,17,0,3,17,0,255,217]);
 const auto=await photoPdf([square,square],{paper:'letter',orientation:'auto'},{orientations:['landscape','portrait']}).text();
 assert.match(auto,/MediaBox \[0 0 792 612\][\s\S]*?MediaBox \[0 0 612 792\]/);
 const fixed=await photoPdf([square],{paper:'letter',orientation:'portrait'},{orientations:['landscape']}).text();
 assert.match(fixed,/MediaBox \[0 0 612 792\]/);
});
