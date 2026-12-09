import test from 'node:test';import assert from 'node:assert/strict';import {adjustPixels} from './photo-adjust.mjs';
test('neutral tone preserves bytes; grayscale preserves alpha; bounds rejected',()=>{const p=new Uint8ClampedArray([255,0,0,77,10,20,30,255]);assert.deepEqual(adjustPixels(p.slice(),{brightness:0,contrast:0,saturation:0}),p);const g=adjustPixels(p.slice(),{brightness:0,contrast:0,saturation:-100});assert.equal(g[0],g[1]);assert.equal(g[1],g[2]);assert.equal(g[3],77);assert.throws(()=>adjustPixels(p,{brightness:101,contrast:0,saturation:0}));});

test('unspecified adjustment settings are neutral',()=>{const p=new Uint8ClampedArray([10,20,30,255]);assert.deepEqual(adjustPixels(p.slice(),{}),p);});
