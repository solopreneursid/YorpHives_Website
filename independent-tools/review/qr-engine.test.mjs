import assert from 'node:assert/strict';
import {test} from 'node:test';
import {qrMatrix} from './qr-engine.mjs';

test('QR byte payloads fit versions 1 to 26 and preserve a complete module grid',()=>{
 for(const [value,expected] of [['abc',1],['X'.repeat(139),8],['X'.repeat(650),20],['X'.repeat(1000),26]]){
  const q=qrMatrix(value);
  assert.equal(q.version,expected);assert.equal(q.size,17+4*expected);
  assert.equal(q.modules.length,q.size*q.size);assert.ok(q.modules.every(n=>n===0||n===1));
  assert.equal(q.modules[3*q.size+3],1);assert.equal(q.modules[2*q.size+1],0);
 }
});
test('QR size is measured in UTF-8 bytes, not JavaScript string length',()=>{
 assert.throws(()=>qrMatrix('é'.repeat(501)),/1,000 UTF-8 bytes/);
 assert.throws(()=>qrMatrix(''),/1,000 UTF-8 bytes/);
 assert.throws(()=>qrMatrix('\ud800'),/valid UTF-8/);
 assert.ok(qrMatrix('नमस्ते 世界 😀').size>21);
});
