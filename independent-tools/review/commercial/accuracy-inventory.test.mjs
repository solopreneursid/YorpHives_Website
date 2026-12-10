import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {run} from './stock-reorder-planner.mjs';

const file=body=>new File([body],'independent-stock.csv',{type:'text/csv'});
const stock=file('sku,on_hand,on_order,lead_days,unit_cost,case_pack,moq,sold_units,currency\n0007,5,3,3,3,4,4,60,JPY\n');
const inputs={files:{stock:[stock]},values:{history_days:'30',safety_days:'1',coverage_days:'4',budget:'27',currency:'JPY'}};
async function report(r){
 const blob=await r.downloads[0].blob.arrayBuffer(),result=spawnSync('python3',['-c',`import csv,io,json,sys,zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as a:
 assert a.testzip() is None
 print(json.dumps(list(csv.DictReader(io.StringIO(a.read('all-skus.csv').decode('utf-8-sig'))))))
`],{input:Buffer.from(blob),encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 return JSON.parse(result.stdout)[0];
}

test('independent stock case: at-trigger timely inbound, integer yen, exact pack and unused balance',async()=>{
 // 60/30=2 per day. Trigger 2*(3+1)=8, position 5+3=8. Target
 // 2*(3+1+4)=16. 8 needed = 2 cases; at 3 yen/unit costs 24, leaving 3.
 const r=await run(inputs),values=Object.fromEntries(r.metrics),row=await report(r);
 assert.equal(row.sku,'0007');
 assert.deepEqual([row.inventory_position,row.reorder_point,row.target_units,row.recommended_units,row.planned_units],['8','8','16','8','8']);
 assert.deepEqual([row.planned_cost,values['Budget remaining']],['24','JPY 3']);
});
test('independent stock case: less than one pack costs nothing and does not invent a purchase',async()=>{
 const r=await run({...inputs,values:{...inputs.values,budget:'11'}}),row=await report(r);
 assert.equal(row.recommended_units,'8');assert.equal(row.planned_units,'0');
 assert.equal(Object.fromEntries(r.metrics)['Budget remaining'],'JPY 11');
});
