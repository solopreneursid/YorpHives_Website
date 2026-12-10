import {test} from 'node:test';
import assert from 'node:assert/strict';
import {barcodePattern,code128Symbols,eanCheck} from './barcode-write.mjs';

test('EAN-13 generates and validates the standard alternating check digit',()=>{
 assert.equal(eanCheck('590123412345'),7);
 const p=barcodePattern('590123412345','EAN13');
 assert.equal(p.encoded,'5901234123457');
 assert.equal(p.bits.length,95);assert.equal(p.bits.slice(0,3),'101');assert.equal(p.bits.slice(45,50),'01010');assert.equal(p.bits.slice(-3),'101');
 assert.deepEqual([p.padLeft,p.padRight],[11,7]);assert.throws(()=>barcodePattern('5901234123456','EAN13'),/check digit/);
});
test('Code 39 keeps required separators and quiet zones; lower-case is explicitly normalized',()=>{
 const p=barcodePattern('gear-20','CODE39');
 assert.equal(p.encoded,'GEAR-20');assert.equal(p.bits.length,(7+2)*15+8);
 assert.equal(p.padLeft,10);assert.equal(p.padRight,10);
 assert.throws(()=>barcodePattern('bad*','CODE39'),/accepts/);
});
test('Code 128 uses the shortest supported symbol set path and exact checksum',()=>{
 assert.deepEqual(code128Symbols('123456'),[105,12,34,56,44,106]);
 assert.deepEqual(code128Symbols('AB'),[104,33,34,102,106]);
 const mixed=code128Symbols('ABC12345678Z');assert.ok(mixed.includes(99));assert.ok(mixed.includes(100));
 const long=barcodePattern(Array.from({length:95},(_,i)=>String.fromCharCode(i+32)).join(''),'CODE128');
 assert.ok(/^[01]+$/.test(long.bits));assert.equal(long.bits.length,11*(95-3+2)+13);
});
