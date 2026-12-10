import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {run} from './shopify-payout-auditor.mjs';

const csvFile=(contents,name)=>new File([contents],'fixture-'+name+'.csv');
function audit(payouts, credits, days='2', transactions){
 return run({files:{
  payouts:[csvFile('Payout Date,Status,Total,Currency,Bank Reference,Payout ID\n'+payouts.join('\n')+'\n','shopify')],
  bank:[csvFile('Posting Date,Amount,Currency,Bank Reference\n'+credits.join('\n')+'\n','bank')],
  transactions:transactions?[csvFile(transactions,'transactions')]:[]
 },values:{days,dateFormat:'ymd'}});
}
function decode(bytes,archive=false){
 const source=archive ?
  'import csv,io,json,sys,zipfile; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); data=io.StringIO(z.read(sys.argv[1]).decode("utf-8-sig")); print(json.dumps(list(csv.DictReader(data))))' :
  'import csv,io,json,sys; data=io.StringIO(sys.stdin.buffer.read().decode("utf-8-sig")); print(json.dumps(list(csv.DictReader(data))))';
 return JSON.parse(execFileSync('python3',['-c',source,archive===true?'bank-review.csv':archive||''],{input:Buffer.from(bytes),encoding:'utf8'}));
}
async function tables(payouts,credits,days){
 const r=await audit(payouts,credits,days);
 const csv=r.downloads.find(x=>x.name==='payout-audit.csv');
 const zip=r.downloads.find(x=>x.name==='shopify-payout-audit.zip');
 return {
  payouts:decode(await csv.blob.arrayBuffer()),
  credits:decode(await zip.blob.arrayBuffer(),true),
  metrics:new Map(r.metrics)
 };
}
const outcomes=r=>r.payouts.map(p=>p.Outcome);
const bankStatuses=r=>r.credits.map(p=>p.Outcome);

test('an exact bank reference with the wrong amount is not assigned to a different payout',async()=>{
 const r=await tables([
  '2026-04-01,Deposited,100.00,USD,REF-A,p01',
  '2026-04-01,Deposited,95.00,USD,,p02'
 ],['2026-04-01,95.00,USD,REF-A']);
 assert.deepEqual(outcomes(r),['Review reference discrepancy','Review ambiguous credit']);
 assert.match(r.payouts[0]['Review note'],/Bank: USD 95.00/);
 assert.deepEqual(r.payouts.map(row=>row['Bank credit']),['','']);
 assert.equal(r.payouts[1]['Bank CSV record'],'2');
 assert.match(r.payouts[1]['Review note'],/reference.*another payout/i);
 assert.deepEqual(bankStatuses(r),['Unassigned credit']);
 assert.equal(r.metrics.get('Likely matches'),'0');
});

test('an exact bank reference after its own date window is still reserved',async()=>{
 const r=await tables([
  '2026-04-01,Deposited,100,USD,BANK 123,p01',
  '2026-04-08,Deposited,100,USD,,p02'
 ],['2026-04-09,100.00,USD,bank123']);
 assert.deepEqual(outcomes(r),['Review reference discrepancy','Review ambiguous credit']);
 assert.match(r.payouts[0]['Review note'],/2026-04-09/);
 assert.equal(r.payouts[1]['Bank credit'],'');
 assert.equal(r.metrics.get('Unassigned credits'),'1');
});

test('duplicate bank references reserve every competing credit but leave ordinary and other-currency refs available',async()=>{
 const r=await tables([
  '2026-04-01,Deposited,200,USD,DUP-01,p01',
  '2026-04-01,Deposited,95,USD,,p02',
  '2026-04-01,Deposited,100,USD,,p03',
  '2026-04-01,Deposited,25,USD,,p04',
  '2026-04-01,Deposited,95,EUR,,p05'
 ],[
  '2026-04-02,95.00,USD,DUP-01',
  '2026-04-02,100.00,USD,DUP-01',
  '2026-04-02,25.00,USD,OTHER',
  '2026-04-02,95.00,EUR,DUP-01'
 ]);
 assert.deepEqual(outcomes(r),['Review duplicate bank reference','Review ambiguous credit','Review ambiguous credit','Likely match','Likely match']);
 assert.deepEqual(bankStatuses(r),['Unassigned credit','Unassigned credit','Likely match','Likely match']);
 assert.equal(r.metrics.get('Unassigned credits'),'2');
});

test('duplicate payout IDs or explicit references do not release bank credits for fallback matching',async()=>{
 const r=await tables([
  '2026-04-01,Deposited,100,USD,REF-A,p-dup',
  '2026-04-01,Deposited,110,USD,REF-B,p-dup',
  '2026-04-01,Deposited,120,USD,REF-C,p01',
  '2026-04-01,Deposited,130,USD,REF-C,p02',
  '2026-04-01,Deposited,95,USD,,p03',
  '2026-04-01,Deposited,96,USD,,p04',
  '2026-04-01,Deposited,97,USD,,p05'
 ],[
  '2026-04-02,95,USD,REF-A',
  '2026-04-02,96,USD,REF-B',
  '2026-04-02,97,USD,REF-C'
 ]);
 assert.deepEqual(outcomes(r),[
  'Review duplicate payout','Review duplicate payout','Review duplicate payout','Review duplicate payout',
  'Review ambiguous credit','Review ambiguous credit','Review ambiguous credit'
 ]);
 assert.deepEqual(bankStatuses(r),Array(3).fill('Unassigned credit'));
});

test('genuine exact matches still win before unclaimed credits are considered',async()=>{
 const r=await tables([
  '2026-04-01,Deposited,95,USD,REF-A,p01',
  '2026-04-01,Deposited,95,USD,,p02'
 ],[
  '2026-04-02,95,USD,UNCLAIMED',
  '2026-04-02,95,USD,REF-A'
 ]);
 assert.deepEqual(outcomes(r),['Reference match','Likely match']);
 assert.deepEqual(r.payouts.map(p=>p['Bank CSV record']),['3','2']);
 assert.deepEqual(bankStatuses(r),['Likely match','Reference match']);
});

const TX_HEADER='Payout ID,Payout Date,Type,Currency,Amount,Fee,Net,Transaction ID\n';
async function detail(payouts,credits,tx){
 const r=await audit(payouts,credits,'2',tx);
 const bankAndFiles=new Uint8Array(await r.downloads.find(v=>v.name==='shopify-payout-audit.zip').blob.arrayBuffer());
 return {
  payouts:decode(await r.downloads.find(v=>v.name==='payout-audit.csv').blob.arrayBuffer()),
  bank:decode(bankAndFiles,'bank-review.csv'),
  sourceIssues:decode(bankAndFiles,'source-issues.csv'),
  groups:decode(bankAndFiles,'transaction-groups.csv'),
  records:decode(bankAndFiles,'transaction-records.csv')
 };
}

test('a detailed Net differing from Amount minus Fee stays traceable and disqualifies its whole group, not the bank match',async()=>{
 const r=await detail(
  ['2026-04-01,Deposited,62.00,USD,REF-A,p01'],
  ['2026-04-02,62.00,USD,REF-A'],
  TX_HEADER+'p01,2026-04-01,charge,USD,100,5,62,tx-inconsistent\n'
 );
 assert.equal(r.payouts[0].Outcome,'Reference match');
 assert.equal(r.bank[0].Outcome,'Reference match');
 assert.equal(r.payouts[0]['Optional transaction net'],'');
 assert.equal(r.payouts[0]['Net minus Shopify total'],'');
 assert.match(r.groups[0]['Link confidence'],/Net.*Amount.*Fee.*not attached/);
 assert.equal(r.groups[0]['Shopify summary CSV record'],'');
 assert.equal(r.groups[0]['Net from provided rows'],'62.00');
 assert.equal(r.records[0]['Transactions CSV record'],'2');
 assert.equal(r.records[0]['Transaction ID'],'tx-inconsistent');
 assert.equal(r.records[0].Net,'62.00');
 assert.equal(r.records[0]['Shopify summary CSV record'],'');
 assert.equal(r.sourceIssues[0]['CSV record'],'2');
 assert.equal(r.sourceIssues[0].Identifier,'tx-inconsistent');
 assert.match(r.sourceIssues[0].Issue,/Net.*Amount.*Fee.*95\.00.*62\.00/);
});

test('detailed fees are signed, refunded amounts reconcile exactly, and unknown fee or amount is not assumed zero',async()=>{
 const r=await detail(
  ['2026-04-01,Deposited,98.978991,USD,REF-B,p02','2026-04-02,Deposited,80,USD,REF-C,p03'],
  ['2026-04-02,98.978991,USD,REF-B','2026-04-03,80,USD,REF-C'],
  TX_HEADER+
  'p02,2026-04-01,charge,USD,200.000123,5.011123,194.989,tx-charge\n'+
  'p02,2026-04-01,refund,USD,-100.01001,-4.000001,-96.010009,tx-refund\n'+
  'p03,2026-04-02,charge,USD,100,,60,tx-missing-fee\n'+
  'p03,2026-04-02,adjustment,USD,,3,20,tx-missing-amount\n'
 );
 assert.deepEqual(r.sourceIssues,[]);
 assert.deepEqual(r.groups.map(g=>g['Link confidence']),['Linked by Payout ID','Linked by Payout ID']);
 assert.deepEqual(r.groups.map(g=>g['Net from provided rows']),['98.978991','80.00']);
 assert.equal(r.groups[0]['Fee total'],'1.011122');
 assert.equal(r.groups[1]['Fee total'],'');
 assert.deepEqual(r.payouts.map(p=>p['Net minus Shopify total']),['0.00','0.00']);
});
