import test from 'node:test';import assert from 'node:assert/strict';import {parseCsv} from './csv-clean-core.mjs';import {rowsToCsv,rowsToJson} from './office-reader.mjs';import {writeTextWorkbook} from './xlsx-writer.mjs';import {convertJsonToCsv} from './data-adapted.mjs';import {calculateInvoice} from './pdf-money.mjs';
test('CSV bounds are enforced during parsing, with quoted delimiters, BOM and trailing empty cells preserved',()=>{assert.deepEqual(parseCsv('\ufeffName,Value\r\n"A,B","line\nline"\r\nlast,'),[['Name','Value'],['A,B','line\nline'],['last','']]);assert.throws(()=>parseCsv(','.repeat(201)),/columns/);assert.throws(()=>parseCsv('x\n'.repeat(20001)),/20,000/);assert.throws(()=>parseCsv(('x,'.repeat(199)+'x\n').repeat(2501)),/500,000/);});
test('CSV and JSON exports preserve literal header names and protect spreadsheet formulas',()=>{assert.equal(rowsToJson([[' Name ','__proto__'],['a','b']],{trimHeaders:false}),'{'.replace('{','[')+'\n  {\n    " Name ": "a",\n    "__proto__": "b"\n  }\n]');assert.throws(()=>rowsToJson([['a','a'],['1','2']]),/unique/);assert.throws(()=>rowsToJson([['a',' '],['1','2']]),/non-empty/);assert.ok(rowsToCsv([['\tplain']]).startsWith("'"));assert.throws(()=>rowsToCsv(Array.from({length:20},()=>['界'.repeat(200000)])),/10 MB/);});
test('workbook writer rejects invalid XML and excessive empty-cell expansion, preserves carriage returns',()=>{const zip=files=>files,decode=b=>new TextDecoder().decode(b);assert.match(decode(writeTextWorkbook([['a\rb','😀']],zip)['xl/worksheets/sheet1.xml']),/a&#13;b/);assert.throws(()=>writeTextWorkbook([['bad\u0000']],zip),/invalid XML/);assert.throws(()=>writeTextWorkbook(Array.from({length:2001},()=>Array(100).fill('')),zip),/limits|limit/);});
test('flattened JSON path length and empty invoices are rejected',()=>{assert.throws(()=>convertJsonToCsv(JSON.stringify({['a'.repeat(2049)]:1})),/2,048/);assert.throws(()=>calculateInvoice([],'0','INR'),/item rows/);assert.equal(calculateInvoice(['Item | 3 | 0.1'],'0','INR').total,'0.30');});

test('bounded CSV parser retains previously supported delimiters',()=>{assert.deepEqual(parseCsv('Name;Value\n"A;B";1',';'),[['Name','Value'],['A;B','1']]);assert.deepEqual(parseCsv('Name\tValue\nX\tY','\t'),[['Name','Value'],['X','Y']]);assert.throws(()=>parseCsv('a:b',':'),/delimiter/);});

import {cleanName,uniqueName} from './batch-file-core.mjs';
import {portableArchivePath} from './safe-zip.mjs';
test('batch filenames remain portable after truncation and preserve complete extensions',()=>{
  assert.equal(cleanName('a'.repeat(99)+'.suffix'),'a'.repeat(99));
  assert.equal(cleanName('a'.repeat(98)+'.\u00a0suffix'),'a'.repeat(98));
  assert.equal(cleanName('a'.repeat(99)+'😀'),'a'.repeat(99)+'😀');
  assert.equal(cleanName('CON .txt'),'file-CON .txt');
  assert.equal(cleanName('__PROTO__'),'file-__PROTO__');
  const long=cleanName('😀'.repeat(100));
  assert.equal([...long].length,50);
  assert.equal(new TextEncoder().encode(long).length,200);
  assert.equal(portableArchivePath(long),long);
  assert.equal(uniqueName('report.very-long-extension',new Set()),'report.very-long-extension');
});
test('batch archive names are unique across case and equivalent Unicode spellings',()=>{
  const used=new Set();
  assert.equal(uniqueName('Café.txt',used),'Café.txt');
  assert.equal(uniqueName('Cafe\u0301.TXT',used),'Café-2.TXT');
  assert.equal(uniqueName('CAFÉ.txt',used),'CAFÉ-3.txt');
  assert.equal(uniqueName('a'.repeat(99)+'😀',used),'a'.repeat(99)+'😀');
  assert.equal(uniqueName('a'.repeat(99)+'😀',used),'a'.repeat(99)+'😀-2');
});
