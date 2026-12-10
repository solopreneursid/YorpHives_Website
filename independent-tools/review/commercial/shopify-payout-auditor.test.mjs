import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAmount,parseDay,run,sample} from './shopify-payout-auditor.mjs';
import {inspectZip,readZipText} from '../safe-zip.mjs';
import {importTable} from '../engine-studio/reconcile.mjs';

const f=(s,name)=>new File([s],name,{type:'text/csv'});
function audit(p,b,settings={},t) {
 return run({files:{payouts:[f(p,'payouts.csv')],bank:[f(b,'bank.csv')],transactions:t?[f(t,'transactions.csv')]:[]},values:settings});
}
async function zip(r){return inspectZip(new Uint8Array(await r.downloads[0].blob.arrayBuffer()));}
async function outTable(archive,name){
 const t=importTable(await readZipText(archive,name),',');return t.rows.map(row=>Object.fromEntries(t.headers.map((h,i)=>[h,row.values[i]])));
}

test('the example produces audited source record links and downloadable, grouped amounts',async()=>{
 const r=await run(sample()), a=await zip(r);
 assert.deepEqual(Object.fromEntries(r.metrics),{'Reference matches':'1','Likely matches':'1','Needs review':'2','Unassigned credits':'3'});
 assert.deepEqual(r.downloads.map(d=>d.name),['shopify-payout-audit.zip','payout-audit.csv']);
 const p=await outTable(a,'payout-audit.csv');
 assert.deepEqual(p.map(x=>x.outcome),['Reference match','Likely match','Review ambiguous credit','No matching credit','Not a confirmed payout']);
 assert.equal(p[0]['shopify csv record'],'2');
 assert.equal(p[0]['bank csv record'],'2');
 assert.equal(p[0]['shopify fees'],'-20.00');
 assert.equal(p[0]['shopify refunds'],'-70.00');
 assert.equal(p[0]['net minus shopify total'],'0.00');
 assert.equal((await outTable(a,'bank-review.csv')).filter(b=>b.outcome==='Unassigned credit').length,3);
 const groups=await outTable(a,'transaction-groups.csv');
 assert.equal(groups[0]['payout id'],'po_demo01');
 assert.equal(groups[0]['net from provided rows'],'500.00');
 assert.equal(groups[0]['fee total'],'20.00');
 assert.deepEqual((await outTable(a,'transaction-types.csv')).map(g=>[g['transaction type'],g.net]),[['charge','580.00'],['refund','-70.00'],['adjustment','-10.00']]);
 assert.equal((await outTable(a,'transaction-records.csv')).length,3);
});

test('financial input is exact and calendar dates do not depend on browser timezone',()=>{
 assert.equal(parseAmount('(USD 1,200.30801)','USD'),-1200308010n);
 assert.equal(parseAmount('0.1','EUR')+parseAmount('0.2','EUR'),parseAmount('0.3','EUR'));
 assert.equal(parseAmount('0.000001','USD'),1n);
 assert.throws(()=>parseAmount('EUR 10.20','USD'),/currency conflicts/);
 assert.throws(()=>parseAmount('123,45','EUR'),/decimal point/);
 assert.throws(()=>parseAmount('1.0100001','USD'),/fractional digits/);
 assert.equal(parseDay('2026-12-01 23:14:00 -0800'),parseDay('01/12/2026','dmy'));
 assert.notEqual(parseDay('01/12/2026','mdy'),parseDay('01/12/2026','dmy'));
 assert.throws(()=>parseDay('12/01/2026'),/format/);
 assert.throws(()=>parseDay('2026-02-29'),/calendar day/);
});

test('identical credits are never reused and currencies do not cross-match',async()=>{
 const r=await audit(
  'Payout Date,Status,Total,Currency\n2026-06-02,Deposited,75,USD\n2026-06-03,Deposited,75,USD\n2026-06-03,Deposited,75,EUR\n',
  'Date,Amount,Currency\n2026-06-05,75,USD\n2026-06-05,75,EUR\n'
 );
 const rows=await outTable(await zip(r),'payout-audit.csv');
 assert.deepEqual(rows.map(x=>x.outcome),['Review ambiguous credit','Review ambiguous credit','Likely match']);
 assert.equal(rows[2]['bank csv record'],'3');
 assert.equal(Object.fromEntries(r.metrics)['Unassigned credits'],'1');
});

test('duplicate references, disagreeing references, and late deposits need review, while debits and pending rows do not match',async()=>{
 const p=[
  'Payout Date,Status,Total,Currency,Bank Reference',
  '2026-06-01,Deposited,4.00,USD,alpha',
  '2026-06-01,Deposited,5,USD,alpha',
  '2026-06-01,Deposited,6,USD,bravo',
  '2026-06-01,Deposited,7,USD,',
  '2026-06-01,Deposited,8,USD,',
  '2026-06-01,Pending,9,USD,'
 ].join('\n');
 const b=[
  'Date,Amount,Direction,Reference',
  '06/03/2026,4,credit,alpha',
  '06/03/2026,5,credit,',
  '06/03/2026,6,credit,other',
  '06/10/2026,7,credit,',
  '06/03/2026,8,debit,',
  '06/03/2026,9,credit,'
 ].join('\n');
 const r=await audit(p,b,{bankCurrency:'USD',dateFormat:'mdy',days:'5'});
 const rows=await outTable(await zip(r),'payout-audit.csv');
 assert.deepEqual(rows.map(x=>x.outcome),['Review duplicate payout','Review duplicate payout','Review reference discrepancy','Review timing difference','No matching credit','Not a confirmed payout']);
 assert.equal(rows[2]['bank csv record'],'4');
 assert.equal(rows[3]['bank csv record'],'5');
 assert.equal(Object.fromEntries(r.metrics)['Unassigned credits'],'5');
});

test('source issues and optional filename data cannot become spreadsheet formulas',async()=>{
 const p='Date,Status,Total,Currency,Bank Reference\n2026-05-01,Deposited,25,USD,=CMD("X")\n';
 // Exercise the archive’s normal formula-neutralization, with a quoted CSV field.
 const r=await audit(p.replace('=CMD("X")','"=CMD(""X"")"'),'Date,Amount,Currency,Description\n2026-05-02,25,USD,@notice\n2026-02-29,9,USD,bad-date\n');
 const a=await zip(r);
 const auditRows=await outTable(a,'payout-audit.csv');
 assert.equal(auditRows[0]['shopify bank reference'],"'=CMD(\"X\")");
 assert.equal((await outTable(a,'bank-review.csv'))[0].description,"'@notice");
 assert.match((await outTable(a,'source-issues.csv'))[0].issue,/calendar day/);
});

test('bank currency without a header is explicit, duplicate entity inputs or a malformed window fail closed',async()=>{
 const p='Date,Status,Total,Currency\n2026-05-01,Deposited,25,USD\n';
 const b='Date,Amount\n2026-05-02,25\n';
 await assert.rejects(()=>audit(p,b),/set the bank currency/i);
 await assert.rejects(()=>audit(p,b,{days:'999',bankCurrency:'USD'}),/matching window/);
 await assert.rejects(()=>audit(
  'Date,Status,Total,Currency,Business Entity ID\n2026-05-01,Deposited,25,USD,entity-a\n',
  b,{bankCurrency:'USD'},
  'Payout ID,Payout Date,Currency,Net,Type,Business Entity ID\npo_1,2026-05-01,USD,25,charge,entity-b'
 ),/different business entities/);
});
