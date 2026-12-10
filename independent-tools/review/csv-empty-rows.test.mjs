import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanCsv} from './csv-clean-core.mjs';
test('CSV Cleaner removes standalone blank and whitespace rows before validating width',()=>{
 assert.deepEqual(cleanCsv('\r\n   \r\nsku,note\r\n A , =1+2\r\n\r\n A , =1+2\r\n   \r\nB,ok\r\n'),{
  text:"sku,note\r\nA,'=1+2\r\nB,ok\r\n",removed:5,rows:2,columns:2
 });
});
test('CSV Cleaner still rejects nonblank rows with inconsistent width',()=>{
 assert.throws(()=>cleanCsv('sku,note\n\nA01\n'),/different column counts/);
 assert.throws(()=>cleanCsv('sku,note\n\n',{dropBlank:false}),/different column counts/);
 assert.throws(()=>cleanCsv('\n  \n'),/no header or data/);
});
