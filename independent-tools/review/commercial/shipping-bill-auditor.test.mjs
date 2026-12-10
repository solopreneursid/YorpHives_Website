import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importTable} from '../engine-studio/reconcile.mjs';
import {sample, run, auditShipping} from './shipping-bill-auditor.mjs';

const ih = 'invoice_id,line_id,tracking_number,service,zone,charge_code,currency,charged_amount,billed_weight,expected_billed_weight';
const rh = 'service,zone,charge_code,currency,expected_amount,min_billed_weight,max_billed_weight';
const csv = (header, rows) => [header,...rows].join('\n')+'\n';
const audit = (lines, rates, values) => auditShipping(csv(ih,lines),csv(rh,rates),values);

test('synthetic entry point produces all three reports with exact, traceable sample results', async () => {
 const out=await run(sample());
 assert.match(out.summary,/^5 of 7 invoice lines need review/);
 assert.deepEqual(Object.fromEntries(out.metrics),{'Invoice lines':7,'Need review':5,'Possible duplicate rows':2,'Rate exceptions':2,'Different charges':1,'Weight concerns':1});
 assert.deepEqual(out.downloads.map(d=>d.name),['shipping-bill-audit.csv','shipping-bill-exceptions.csv','shipping-bill-totals-by-currency.csv']);
 const report=importTable(await out.downloads[0].blob.text()), exceptions=importTable(await out.downloads[1].blob.text()), totals=importTable(await out.downloads[2].blob.text());
 assert.equal(report.rows.length,7);
 assert.equal(exceptions.rows.length,5);
 const conflict=report.rows[2].values;
 assert.deepEqual(conflict.slice(0,15),['4','INV-100','L3','002','Ground','04','BASE','USD','20.00','18.50','1.50','8','7','kg','3']);
 assert.match(conflict[15],/rate sheet.*weight differs/i);
 assert.deepEqual(totals.rows.map(r=>r.values),[['USD','3','34.10','32.60','1.50']]);
});

test('rate ranges are inclusive; gaps, missing weight, overlap, and other currencies are not guessed', () => {
 const out=audit([
  'I,L1,001,G,01,BASE,USD,8,5,',
  'I,L2,002,G,01,BASE,USD,8,5.01,',
  'I,L3,003,G,01,BASE,USD,8,,',
  'I,L4,004,G,01,BASE,CAD,8,5,',
  'I,L5,005,G,01,FUEL,USD,2,5,',
  'I,L6,006,G,02,BASE,USD,19,7,'
 ],[
  'G,01,BASE,USD,8,0,5',
  'G,01,BASE,USD,9,5.1,10',
  'G,01,FUEL,USD,2,0,7',
  'G,01,FUEL,USD,3,7,10',
  'G,02,BASE,USD,19,,',
  'G,02,BASE,USD,18,0,10'
 ]);
 assert.equal(out.rateIssues,5);
 assert.equal(out.out[0].flags.length,0);
 assert.match(out.out[1].flags[0],/outside/);
 assert.match(out.out[2].flags[0],/Billed weight needed/);
 assert.match(out.out[3].flags[0],/currency/);
 assert.match(out.out[4].flags[0],/overlapping/);
 assert.equal(out.out[4].line[14],'4; 5');
 assert.match(out.out[5].flags[0],/overlapping/);
 assert.deepEqual(out.summary,[['USD',1,'8.00','8.00','0.00']]);
});

test('exact money, signed credits, and absolute tolerances are handled independently by currency', () => {
 const out=audit([
  'I,L1,001,G,01,FUEL,USD,0.300001,5.100001,5.000001',
  'I,L2,002,G,01,CREDIT,USD,-0.200001,0.5,0.5',
  'I,L3,003,G,01,FUEL,EUR,0.200000,0.5,0.5',
  'I,L4,004,G,01,FUEL,EUR,0.199999,,0.5'
 ],[
  'G,01,FUEL,USD,0.200001,,',
  'G,01,CREDIT,USD,-0.3,,',
  'G,01,FUEL,EUR,0.200001,,'
 ],{amountTolerance:'0.1',weightTolerance:'0.1',weightUnit:'lb'});
 assert.equal(out.priceIssues,0);
 assert.equal(out.weightIssues,1);
 assert.equal(out.out[0].line[10],'0.10');
 assert.equal(out.out[1].line[10],'0.099999');
 assert.equal(out.out[2].line[10],'-0.000001');
 assert.equal(out.out[3].line[10],'-0.000002');
 assert.equal(out.out[3].line[13],'lb');
 assert.deepEqual(out.summary,[['EUR',2,'0.399999','0.400002','-0.000003'],['USD',2,'0.10','-0.099999','0.199999']]);
});

test('possible double billing is reviewed, not paid twice in totals; different surcharge codes are distinct', () => {
 const out=audit([
  'I1,L1,007,G,01,BASE,USD,8,,',
  'I2,L1,007,G,01,BASE,USD,8,,',
  'I1,L2,007,G,01,FUEL,USD,8,,',
  'I1,L3,008,G,01,FUEL,USD,8,,',
  'I1,L3,008,G,01,FUEL,USD,foo,,'
 ],['G,01,BASE,USD,8,,','G,01,FUEL,USD,8,,']);
 assert.equal(out.duplicateRows,4);
 assert.equal(out.invalidRows,1);
 assert.equal(out.out[2].flags.length,0);
 assert.match(out.out[0].flags[0],/Possible repeated/);
 assert.match(out.out[3].flags[0],/Repeated invoice and line ID/);
 assert.deepEqual(out.summary,[['USD',1,'8.00','8.00','0.00']]);
});

test('ambiguous or malformed input is explicitly rejected; exports escape spreadsheet formulas', async () => {
 assert.throws(()=>audit(['I,L,01,G,01,BASE,USD,8,,'],['G,01,BASE,USD,8,4,']),/Rate sheet record 2.*both be blank/);
 assert.throws(()=>auditShipping('wrong,headers\n1,2\n',csv(rh,['G,01,BASE,USD,8,,'])),/missing invoice_id/);
 assert.throws(()=>audit(['I,L,01,G,01,BASE,USD,8,,'],['G,01,BASE,USD,8,,'],{amountTolerance:'NaN'}),/Charge tolerance/);
 const data=sample();
 data.files.invoice=[new File([csv(ih,['I,L,=HYPERLINK("x"),G,01,BASE,USD,8,,'.replace('=HYPERLINK("x")','"=HYPERLINK(""x"")"')])],'formula.csv')];
 data.files.rates=[new File([csv(rh,['G,01,BASE,USD,8,,'])],'rate.csv')];
 const out=await run(data);
 const report=importTable(await out.downloads[0].blob.text()).rows[0].values;
 assert.equal(report[3],"'=HYPERLINK(\"x\")");
});

test('the worker entry point rejects empty, excessive, invalid-UTF8, and multiple CSVs', async()=>{
 const replace=invoice=>({...sample(),files:{...sample().files,invoice}});
 await assert.rejects(run(replace([])),/one carrier invoice/);
 await assert.rejects(run(replace([new File([],'empty.csv')])),/nonempty/);
 await assert.rejects(run(replace([new File([new Uint8Array(1048577)],'massive.csv')])),/1 MiB/);
 await assert.rejects(run(replace([new File([new Uint8Array([255,255])],'invalid.csv')])),/UTF-8/);
 await assert.rejects(run(replace([...sample().files.invoice,...sample().files.invoice])),/one carrier invoice/);
});
