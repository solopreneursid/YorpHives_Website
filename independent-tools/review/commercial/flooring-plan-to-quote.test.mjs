import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,run,estimate,polygonArea,traceScale} from './flooring-plan-to-quote.mjs';

test('two traced rooms generate real flooring quantities and labor/material quote',async()=>{
 const input=sample();
 const r=await run(input);
 assert.equal(input.files.plan[0].type,'image/png');
 assert.deepEqual(r.metrics,[['Measured area','200.000 ft²'],['With waste','220.000 ft²'],['Whole boxes','11'],['Estimated total','USD 1294.50']]);
 assert.deepEqual(r.table.rows.map(x=>[x[0],x[2]]),[['Front room','100.000 ft²'],['Back room','100.000 ft²']]);
 assert.equal(r.downloads[0].name,'flooring-plan-quote.csv');
 const csv=await r.downloads[0].blob.text();
 assert.match(csv,/Order,Whole boxes,All rooms use one product,11,box/);
 assert.match(csv,/Cost,Material,Whole boxes × entered price,11,box,49\.50,544\.50,USD/);
 assert.match(csv,/Cost,Labor,Measured area × entered rate,200\.000,ft²,3\.75,750\.00,USD/);
 assert.match(csv,/1294\.50/);
});
test('manual dimensions quote without any image; allows metres, rounds up boxes, neutralizes formula-like room names',async()=>{
 const r=await run({files:{},values:{unit:'m',currency:'INR',coverage:'1.5',waste:'7.50',boxPrice:'32.10',laborRate:'2.25'},customState:{manual:[{name:'=A1',length:'2.5',width:'1.5'}]}});
 assert.deepEqual(r.metrics,[['Measured area','3.750 m²'],['With waste','4.032 m²'],['Whole boxes','3'],['Estimated total','INR 104.74']]);
 assert.match(await r.downloads[0].blob.text(),/Room,'=A1,Manual dimensions,3\.750,m²/);
});
test('trace accounts for the raster aspect ratio and accepts an L-shaped room',()=>{
 assert.equal(polygonArea([[0,0],[1,0],[1,.5],[.5,.5],[.5,1],[0,1]],200,100),15000);
 const plan={width:200,height:100,calibration:{a:[0,0],b:[0,1],length:'10'},rooms:[{name:'L shape',points:[[0,0],[1,0],[1,.5],[.5,.5],[.5,1],[0,1]]}]};
 assert.equal(traceScale(plan),0.1);
 assert.equal(estimate({coverage:'20'},{plan},true).areaMilli,150000n);
});
test('rejects self-crossing, retraced edges, collinear rooms, and near-identical points',()=>{
 assert.throws(()=>polygonArea([[.1,.1],[.9,.9],[.1,.9],[.9,.1]],800,600),/cross or touch/);
 assert.throws(()=>polygonArea([[.1,.1],[.5,.1],[.2,.1],[.5,.6],[.1,.6]],800,600),/double back/);
 assert.throws(()=>polygonArea([[.1,.1],[.3,.1],[.5,.1]],800,600),/double back|no usable area/);
 assert.throws(()=>polygonArea([[.1,.1],[.1001,.1001],[.9,.9],[.9,.1]],800,600),/too close/);
});
test('refuses incomplete or uncalibrated measurements and misleading fractional purchase quantities',async()=>{
 const x=sample();
 await assert.rejects(()=>run({...x,files:{}}),/original plan image/);
 await assert.rejects(()=>run({...x,customState:{...x.customState,draftOpen:true}}),/Finish or cancel/);
 await assert.rejects(()=>run({...x,customState:{...x.customState,plan:{...x.customState.plan,calibration:null}}}),/Set the scale/);
 await assert.rejects(()=>run({...x,values:{...x.values,coverage:'0'}}),/range/);
 await assert.rejects(()=>run({...x,values:{...x.values,waste:'150'}}),/range/);
 await assert.rejects(()=>run({...x,values:{...x.values,laborRate:'3.755'}}),/decimal places/);
});
