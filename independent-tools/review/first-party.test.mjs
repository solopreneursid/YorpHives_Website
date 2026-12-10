import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resizePixels,centeredCover} from '../resampler.mjs';
import {convertJsonToCsv,formatJson,decodeUrl} from './json-table.mjs';
import {detectCsvDelimiter,parseCsv} from './csv-clean-core.mjs';
import {detectPage,straighten,validateCorners,defaultCorners} from './engine-studio/scan-core.mjs';

test('original resampler preserves solid colors and works in linear light',()=>{
 const sample=new Uint8Array([0,0,0,255,255,255,255,255]);
 const pixel=resizePixels(sample,2,1,1,1);
 for(const c of pixel.subarray(0,3))assert.ok(c>=186&&c<=190);
 assert.equal(pixel[3],255);
 const solid=Array.from({length:18},()=>[54,71,93,255]).flat();
 assert.deepEqual([...resizePixels(Uint8Array.from(solid),6,3,3,9).subarray(96,100)],[54,71,93,255]);
 assert.deepEqual(centeredCover(400,200,100,100),{sx:100,sy:0,sw:200,sh:200});
});
test('resampler does not produce halos from invisible source colors',()=>{
 const sample=new Uint8Array([255,0,0,255,0,0,255,0]);
 assert.deepEqual([...resizePixels(sample,2,1,1,1)],[255,0,0,128]);
});
test('original JSON workflows preserve nested paths, UTF-8, ordering and safe spreadsheet output',()=>{
 assert.equal(convertJsonToCsv('[{"a":{"x":5},"b":["=test",null]},{"a":{"x":2},"b":[]}]'),"a.x,b[0],b[1],b\r\n5,'=test,,\r\n2,,,[]");
 assert.deepEqual(JSON.parse(formatJson('{"z":1,"a":[3,{"z":4,"b":2}]}')),{a:[3,{b:2,z:4}],z:1});
 assert.equal(formatJson('{"z":1,"a":2}'),'{\n  "a": 2,\n  "z": 1\n}\n');
 assert.equal(decodeUrl('27%20%C3%A9+A'),'27 é A');
 assert.throws(()=>decodeUrl('%E0%A4%A'),/UTF-8/);
 assert.throws(()=>convertJsonToCsv('[{"a.b":5}]'),/dots/);
});
test('CSV dialect detection treats quoted separators and newlines as content',()=>{
 const text='city;note\r\n"Paris, TX";"Hello\nthere"\r\nBerlin;"a|b"';
 assert.equal(detectCsvDelimiter(text),';');
 assert.deepEqual(parseCsv(text,detectCsvDelimiter(text)),[['city','note'],['Paris, TX','Hello\nthere'],['Berlin','a|b']]);
});
function simplePage(w,h,uniform=false){
 const a=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const c=uniform||x>=18&&x<w-17&&y>=11&&y<h-12?238:32,p=(y*w+x)*4;
  a[p]=a[p+1]=a[p+2]=c;a[p+3]=255;
 }
 return a;
}
test('page detector finds a contrasting outline and declines a featureless image',()=>{
 const page=detectPage(simplePage(110,90),110,90);
 assert.ok(page);assert.ok(Math.abs(page[0].x-18/109)<.02);assert.ok(Math.abs(page[0].y-11/89)<.02);
 assert.equal(detectPage(simplePage(110,90,true),110,90),null);
});
test('projective scan straightens chosen corners and rejects crossing guides',()=>{
 const w=160,h=110,src=simplePage(w,h),r=straighten(src,w,h,[{x:.13,y:.13},{x:.86,y:.14},{x:.8,y:.84},{x:.17,y:.84}],{mode:'gray'});
 assert.ok(r.width>100&&r.height>70);
 assert.equal(r.pixels[3],255);
 assert.equal(r.pixels[Math.floor(r.height/2)*r.width*4+Math.floor(r.width/2)*4],238);
 const cross=defaultCorners();[cross[1],cross[2]]=[cross[2],cross[1]];
 assert.throws(()=>validateCorners(cross),/without crossing/);
});
