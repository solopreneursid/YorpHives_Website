import test from 'node:test';import assert from 'node:assert/strict';
import {comparePixels,meetsQuality} from './quality-metrics.mjs';
import {qualitySearch} from './smart-compress.mjs';
const pixels=(r,a=255)=>({width:8,height:8,data:Uint8ClampedArray.from({length:256},(_,i)=>i%4===3?a:r)});
test('identical pixels score exact',()=>{assert.deepEqual(comparePixels(pixels(100),pixels(100)),{ssim:1,psnr:99,alphaRmse:0});});
test('transparency loss is rejected',()=>{assert.equal(meetsQuality(comparePixels(pixels(100,0),pixels(100,255)),{ssim:.96,psnr:32,alphaRmse:2}),false);});
test('select smallest qualifying sample',async()=>{const r=await qualitySearch({qualities:[.9,.8,.7],encode:async q=>new Blob([new Uint8Array(Math.round(q*100))]),measure:async b=>({ssim:b.size>=80?.99:.8,psnr:40,alphaRmse:0})});assert.equal(r.blob.size,80);});
test('no candidate is never misrepresented',async()=>{await assert.rejects(qualitySearch({qualities:[.8],encode:async()=>new Blob(['x']),measure:async()=>({ssim:.8,psnr:20,alphaRmse:0})}));});

test('fallback accepts only a quality- and size-qualified candidate',async()=>{const params={qualities:[.8],encode:async()=>new Blob(['bad']),measure:async b=>b.size===3?{ssim:.8,psnr:20,alphaRmse:0}:{ssim:1,psnr:99,alphaRmse:0},fallback:async()=>new Blob([new Uint8Array(2048)])};const r=await qualitySearch({...params,target:4096});assert.equal(r.fallback,'lossless');assert.equal(r.blob.size,2048);await assert.rejects(qualitySearch({...params,target:1024}));});
