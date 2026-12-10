import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, sample, spec } from './stock-reorder-planner.mjs';
import { importTable } from '../engine-studio/reconcile.mjs';
import { inspectZip, readZipEntry } from '../../safe-zip.mjs';

const asFile=(name,text)=>new File([text],name,{type:'text/csv'});
const stock=(s)=>[asFile('stock.csv',s)];
const sales=(s)=>[asFile('sales.csv',s)];
const metric=(r,k)=>r.metrics.find(([n])=>n===k)[1];
const zip=async(r)=>inspectZip(new Uint8Array(await r.downloads[0].blob.arrayBuffer()));
const text=async(z,name)=>new TextDecoder('utf-8',{fatal:true}).decode(await readZipEntry(z,name));
const csv=async(z,name)=>{
  const p=importTable(await text(z,name));
  return p.rows.map(row=>Object.fromEntries(p.headers.map((h,i)=>[h,row.values[i]])));
};

test('sample yields exact stockout priority, case-pack allocation, and independent downloadable report data',async()=>{
  assert.equal(spec.id,'stock-reorder-planner');
  const r=await run(sample());
  assert.equal(metric(r,'Planned spend'),'USD 99.00');
  assert.equal(metric(r,'Budget remaining'),'USD 1.00');
  assert.equal(metric(r,'SKUs with funded units'),'2');
  assert.deepEqual(r.table.rows.slice(0,3),[
    ['A-100','Funded','33','72','72','USD 90.00'],
    ['B-200','Unfunded','20','40','0','USD 0.00'],
    ['C-300','Partially funded','6','18','12','USD 9.00'],
  ]);
  const z=await zip(r);
  const purchases=await csv(z,'purchase-list.csv'), all=await csv(z,'all-skus.csv'), review=await csv(z,'review-queue.csv');
  assert.deepEqual(purchases.map(x=>[x.sku,x.planned_units,x.planned_cost]),[['A-100','72','90.00'],['C-300','12','9.00']]);
  assert.equal(await r.downloads[1].blob.text(),await text(z,'purchase-list.csv'));
  assert.equal(all.find(x=>x.sku==='D-400').status,'No reorder now');
  assert.equal(all.find(x=>x.sku==='E-500').status,'No recorded demand');
  assert.deepEqual(review.map(x=>[x.sku,x.status]),[['F-600','Invalid stock data'],['B-200','Unfunded'],['C-300','Partially funded']]);
  assert.match(await text(z,'plan-assumptions.txt'),/Value of remaining recommended units: USD 244\.50/);
});

test('does not pair missing, duplicate, or malformed SKU rows',async()=>{
  const r=await run({files:{
    stock:stock('sku,on_hand,lead_days,unit_cost,case_pack\n001,0,8,1.20,1\n002,1,5,1.20,1\n001,2,9,1.20,1\n003,3\n004,0,8,1.20,1\n005,1,5,1.20,1\n006,1,5,1.20,1\n'),
    sales:sales('sku\tsold_units\n001\t2\n002\t10\n002\t20\n003\t50\n004\t-2\n005\t0\n008\t30\n')
  },values:{budget:'30.00'}});
  assert.equal(metric(r,'SKUs with funded units'),'0');
  const z=await zip(r), q=await csv(z,'review-queue.csv'), a=await csv(z,'all-skus.csv');
  assert.deepEqual(a.map(x=>x.sku),['005']);
  assert.equal(q.filter(x=>x.sku==='001'&&x.status==='Duplicate SKU').length,2);
  assert.equal(q.filter(x=>x.sku==='002'&&x.status==='Duplicate SKU').length,2);
  assert.ok(q.some(x=>x.sku==='004'&&x.status==='Invalid sales quantity'));
  assert.ok(q.some(x=>x.sku==='003'&&x.status==='Malformed record'));
  assert.ok(q.some(x=>x.sku==='006'&&x.status==='No usable sales total'));
  assert.ok(q.some(x=>x.sku==='008'&&x.status==='No stock record'));
});

test('case pack and supplier minimum can leave money unspent when the budget cannot fund an acceptable order',async()=>{
  const f=stock('sku,name,sold_units,on_hand,on_order,lead_days,unit_cost,case_pack,moq,safety_days,coverage_days\n001,=1+1,30,0,0,1,0.10,4,5,0,5\n002,Second,10,0,0,1,0.10,1,1,0,1\n003,Incoming,10,0,8,1,0.10,3,1,0,1\n');
  const r=await run({files:{stock:f},values:{history_days:'10',budget:'0.79'}});
  const z=await zip(r), out=await csv(z,'all-skus.csv');
  assert.equal(out.find(x=>x.sku==='001').status,'Unfunded');
  assert.equal(out.find(x=>x.sku==='002').planned_units,'2');
  assert.equal(out.find(x=>x.sku==='003').status,'No reorder now');
  assert.equal(metric(r,'Budget remaining'),'USD 0.59');
  assert.match(await text(z,'all-skus.csv'),/001,'=1\+1,Unfunded/);
});

test('a zero cash budget creates exceptions without silently funding any row',async()=>{
  const s=sample();s.values.budget='0';
  const r=await run(s);
  assert.equal(metric(r,'Planned spend'),'USD 0.00');
  assert.equal(metric(r,'Unfunded / partial'),'3 / 0');
  assert.equal((await csv(await zip(r),'purchase-list.csv')).length,0);
});

test('input validation rejects ambiguous headers and unsupported monetary precision; preserves exact integer yen',async()=>{
  await assert.rejects(run({files:{stock:stock('sku,on_hand,lead_days,unit_cost,on hand,sold_units\none,1,9,1,2,3\n')}}),/repeated column names/);
  await assert.rejects(run({files:{stock:stock('sku,on_hand,lead_days,unit_cost\none,1,9,1\n')}}),/sold_units/);
  await assert.rejects(run({...sample(),values:{budget:'100.001'}}),/decimal places/);
  await assert.rejects(run({...sample(),values:{history_days:'0'}}),/Days in the sales period/);
  const f=stock('sku,sold_units,on_hand,lead_days,unit_cost,currency\nabc,20,0,4,5,JPY\n');
  const r=await run({files:{stock:f},values:{budget:'39',currency:'JPY'}});
  assert.equal(metric(r,'Planned spend'),'JPY 35');
  assert.equal(metric(r,'Budget remaining'),'JPY 4');
});
