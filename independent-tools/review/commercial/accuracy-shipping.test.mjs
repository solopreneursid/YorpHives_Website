import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {run} from './shipping-bill-auditor.mjs';

const IH=['invoice_id','line_id','tracking_number','service','zone','charge_code','currency','charged_amount','billed_weight','expected_billed_weight'];
const RH=['service','zone','charge_code','currency','expected_amount','min_billed_weight','max_billed_weight'];
function csv(head, rows, sep=',') {
 return [head,...rows].map(row=>row.map(v=>{
  const t=String(v??'');
  return t.includes(sep)||/["\r\n]/.test(t)?'"'+t.replaceAll('"','""')+'"':t;
 }).join(sep)).join('\r\n')+'\r\n';
}
function decoded(text) {
 // Test-only independent CSV reader. Do not verify the report using the same parser that produced it.
 return JSON.parse(execFileSync('python3',['-c','import csv,io,json,sys; print(json.dumps(list(csv.DictReader(io.StringIO(sys.stdin.read().lstrip("\\ufeff"))))))'],{input:text,encoding:'utf8'}));
}
const invoice=(line,track,charge,amount,billed='',reference='',currency='USD',id='I-1')=>[id,line,track,'Ground','04',charge,currency,amount,billed,reference];
const rate=(code,amount,min='',max='',currency='USD')=>['Ground','04',code,currency,amount,min,max];
async function files(i,r,values={},opts={}) {
 const a=await run({
  files:{
   invoice:[new File([csv(opts.ih??IH,i,opts.sep??',')],'fixture-invoice.csv')],
   rates:[new File([csv(RH,r)],'fixture-rates.csv')]
  },values
 });
 const byName=new Map();
 for(const x of a.downloads)byName.set(x.name,decoded(await x.blob.text()));
 assert.deepEqual([...byName.keys()],['shipping-bill-audit.csv','shipping-bill-exceptions.csv','shipping-bill-totals-by-currency.csv']);
 return {all:byName.get('shipping-bill-audit.csv'),bad:byName.get('shipping-bill-exceptions.csv'),totals:byName.get('shipping-bill-totals-by-currency.csv'),metrics:new Map(a.metrics)};
}
const received = (r, k) => r.all.map(x=>x[k]);
const flags = r => received(r,'Review flags');

test('shipping: exact decimal at either inclusive tier bound; uncovered gap; independent tolerances',async()=>{
 const r=await files(
  [
   invoice('A','0001','BASE','10.100001','5','4.95'),
   invoice('B','0002','BASE','22.100002','6','6.050001'),
   invoice('C','0003','BASE','15','5.000001','5.000001'),
   invoice('D','0004','BASE','22.000001','10','10')
  ],[rate('BASE','10.000001','1','5'),rate('BASE','22.000001','6','10')],
  {amountTolerance:'0.1',weightTolerance:'0.05',weightUnit:'lb'}
 );
 assert.deepEqual(received(r,'Rate sheet record(s)'),['2','3','','3']);
 assert.deepEqual(received(r,'Expected amount at billed weight'),['10.000001','22.000001','','22.000001']);
 assert.deepEqual(received(r,'Charge variance (charged minus expected)'),['0.10','0.100001','','0.00']);
 assert.deepEqual(flags(r),['No discrepancy found','Charged above rate sheet · Billed weight differs from supplied reference','Billed weight falls outside the available rate tiers','No discrepancy found']);
 assert.deepEqual(r.bad.map(x=>x['Invoice record']),['3','4']);
 assert.equal(r.metrics.get('Different charges'),1);
 assert.equal(r.metrics.get('Weight concerns'),1);
 assert.deepEqual(received(r,'Weight unit'),['lb','lb','lb','lb']);
});

test('shipping: flat surcharge, negative credit, distinct currencies, no inferred rate',async()=>{
 const r=await files([
  invoice('A','007','BASE','12.50'),
  invoice('B','007','FUEL','0.100001'),
  invoice('C','007','CREDIT','-1.25'),
  invoice('D','008','BASE','1.234567','','','EUR'),
  invoice('E','009','BASE','9.25','','','CAD')
 ],[
  rate('BASE','12'),
  rate('FUEL','0.10'),
  rate('CREDIT','-1.20'),
  rate('BASE','1.003456','','','EUR')
 ]);
 assert.deepEqual(received(r,'Charge variance (charged minus expected)'),['0.50','0.000001','-0.05','0.231111','']);
 assert.deepEqual(r.totals.map(x=>Object.values(x)),[['EUR','1','1.234567','1.003456','0.231111'],['USD','3','11.350001','10.90','0.450001']]);
 assert.equal(r.metrics.get('Possible duplicate rows'),0);
 assert.equal(r.metrics.get('Rate exceptions'),1);
 assert.match(flags(r)[4],/No rate/);
 assert.equal(received(r,'Tracking number')[0],'007');
});

test('shipping: exact-ID duplicates and possible repeated parcel charges, not every repeated tracking number',async()=>{
 const r=await files([
  invoice('A','0007','BASE','12.00'),
  invoice('B','0007','FUEL','2.00'),
  invoice('C','0007','FUEL','2.00'),
  invoice('D','0008','BASE','12.00'),
  invoice('D','0008','BASE','incorrect'),
  invoice('E','0007','ADDRESS','1.50'),
  invoice('F','0007','FUEL','1.75','2')
 ],[rate('BASE','12'),rate('FUEL','2'),rate('ADDRESS','1.50')]);
 assert.equal(r.metrics.get('Possible duplicate rows'),4);
 assert.deepEqual(flags(r),[
  'No discrepancy found','Possible repeated parcel charge (records 3; 4)','Possible repeated parcel charge (records 3; 4)',
  'Repeated invoice and line ID (records 5; 6)','Repeated invoice and line ID (records 5; 6) · Invalid invoice record: charged_amount must be a plain decimal with up to six decimal places.',
  'No discrepancy found','Charged below rate sheet'
 ]);
 assert.deepEqual(r.totals.map(x=>Object.values(x)),[['USD','3','15.25','15.50','-0.25']]);
});

test('shipping: overlap at a shared boundary, flat-plus-tier, and missing billed weight stay unresolved',async()=>{
 const r=await files([
  invoice('A','x','BASE','1','5'),
  invoice('B','y','CREDIT','-1','1'),
  invoice('C','z','SUNDAY','2','','4')
 ],[
  rate('BASE','1','0','5'),rate('BASE','2','5','9'),
  rate('CREDIT','-1'),rate('CREDIT','-2','0','1'),
  rate('SUNDAY','2','0','9')
 ]);
 assert.deepEqual(received(r,'Rate sheet record(s)'),['2; 3','4; 5','']);
 assert.deepEqual(received(r,'Expected amount at billed weight'),['','','']);
 assert.deepEqual(flags(r),[
  'Rate key has overlapping or duplicate terms','Rate key has overlapping or duplicate terms','Billed weight needed to select a rate tier · Billed weight is missing for provided weight reference'
 ]);
 assert.equal(r.totals.length,0);
 assert.equal(r.metrics.get('Rate exceptions'),3);
});

test('shipping: quoted multiline observations count as one source record; no rounding beyond advertised precision',async()=>{
 const r=await files([
  [...invoice('A','0004','BASE','1.0000001','6','6'),'line 1\nline 2'],
  [...invoice('B','0005','BASE','1.123456','6','6'),'last']
 ],[rate('BASE','1.123456')],{},{ih:[...IH,'notes'],sep:'\t'});
 assert.deepEqual(received(r,'Invoice record'),['2','3']);
 assert.deepEqual(received(r,'Charge variance (charged minus expected)'),['','0.00']);
 assert.match(flags(r)[0],/Invalid invoice record.*six decimal places/);
 assert.equal(flags(r)[1],'No discrepancy found');
 assert.deepEqual(r.totals.map(x=>Object.values(x)),[['USD','1','1.123456','1.123456','0.00']]);
 await assert.rejects(files([invoice('1','a','BASE','1')],[rate('BASE','1.0000001')]),/Rate sheet record 2: expected_amount must be a plain decimal with up to six decimal places/);
 await assert.rejects(files([invoice('1','a','BASE','1')],[rate('BASE','1','2')]),/Rate sheet record 2: Weight bounds/);
});
