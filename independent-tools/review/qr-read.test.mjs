import assert from 'node:assert/strict';
import {test} from 'node:test';
import {qrMatrix,qrSpec} from './qr-engine.mjs';
import {readMatrix,readQrImage} from './qr-read.mjs';

function raster(matrix,n,{rotation=0,mirror=false,invert=false}={}){
 const s=5,w=(n+14)*s,area=new Uint8Array(w*w*4);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  let i=Math.floor(x/s)-7,j=Math.floor(y/s)-7;
  if(mirror)i=n-1-i;
  for(let k=0;k<rotation;k++)[i,j]=[j,n-1-i];
  const val=(i>=0&&j>=0&&i<n&&j<n?matrix[j*n+i]:0)^Number(invert);
  const off=(y*w+x)*4;area.fill(val?0:255,off,off+3);area[off+3]=255;
 }
 return [area,w,w];
}
test('decodes text, long codes, rotations, mirrors and inverted symbols',()=>{
 for(const text of ['https://example.org/folder?a=3&B=x',' Yorp 📎 भारत 日本語 ','A'.repeat(1000)]){
  const {modules,size}=qrMatrix(text);
  for(const options of [{},{rotation:1},{rotation:3,invert:true},{mirror:true}]){
   assert.equal(readQrImage(...raster(modules,size,options))?.text,text);
  }
 }
});
test('corrects actual damaged data words and rejects blank images',()=>{
 const text='an independently decoded payload', {modules,size,version}=qrMatrix(text);
 const {points}=qrSpec.design(version),damaged=modules.slice();
 for(const w of [0,1,2,3,4])damaged[points[w*8]]^=1;
 assert.equal(readMatrix(damaged,size)?.text,text);
 assert.equal(readQrImage(...raster(new Uint8Array(size*size),size)),null);
});
