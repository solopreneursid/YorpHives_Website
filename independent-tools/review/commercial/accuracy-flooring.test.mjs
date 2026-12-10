// Independent hand-computable accuracy cases for the Flooring Plan-to-Quote release.
import test from 'node:test';
import assert from 'node:assert/strict';
import {estimate,run} from './flooring-plan-to-quote.mjs';

const price={unit:'ft',currency:'USD',waste:'0',coverage:'20',boxPrice:'49.50',laborRate:'3.75'};
const manual=(length,width,name='Known room')=>({manual:[{name,length,width}]});
const room=(points,name='L-shaped floor')=>({name,points:points.map(([x,y])=>[x/1200,y/600])});
const plan=rooms=>({width:1200,height:600,calibration:{a:[100/1200,100/600],b:[700/1200,100/600],length:'12'},rooms});
const L=[[100,100],[700,100],[700,300],[400,300],[400,500],[100,500]];

test('non-square plan: calibrated L-shaped floor is 72 m² in either vertex order',()=>{
 const inputs={...price,unit:'m',waste:'10',coverage:'2.500',boxPrice:'24.50',laborRate:'8.35'};
 // (600 × 400 - 300 × 200)/(50 px/m)^2 = 72 m²; waste -> 79.2; 32 boxes.
 for(const outline of [L,[...L].reverse()]){
  const d=estimate(inputs,{plan:plan([room(outline)])},true);
  assert.equal(d.areaMilli,72000n);assert.equal(d.targetMilli,79200n);assert.equal(d.boxes,32n);
  assert.equal(d.actualMilli,80000n);assert.equal(d.material,78400n);
  assert.equal(d.labor,60120n);assert.equal(d.total,138520n);
 }
});

test('diagonal calibration uses native raster pixel distances, not normalized coordinates',()=>{
 // Calibration delta in 1200×600 raster is (400,300), hence 500px=10ft. A 300×250px room is 30ft².
 const d=estimate(price,{plan:{width:1200,height:600,calibration:{a:[100/1200,50/600],b:[500/1200,350/600],length:'10'},rooms:[room([[600,100],[900,100],[900,350],[600,350]])]}},true);
 assert.equal(d.areaMilli,30000n);assert.equal(d.boxes,2n);assert.equal(d.labor,11250n);
});

test('manual decimal metric rooms, percentage waste, and unit-priced coverage reconcile',()=>{
 // 3.125×4.2 + 2.4×3.05 = 20.445; ×1.125 = 23.000625; 2.3 per box -> 11.
 const d=estimate({unit:'m',currency:'EUR',waste:'12.50',coverage:'2.300',boxPrice:'22.99',laborRate:'16.37'},{
  manual:[{name:'Hall',length:'3.125',width:'4.2'},{name:'Kitchen',length:'2.4',width:'3.05'}]
 });
 assert.equal(d.areaMilli,20445n);assert.equal(d.targetMilli,23001n);assert.equal(d.boxes,11n);assert.equal(d.actualMilli,25300n);
 assert.equal(d.material,25289n);assert.equal(d.labor,33468n);assert.equal(d.total,58757n);assert.equal(d.unit,'m');
});

test('whole boxes at exact imperial/waste boundaries do not spuriously round up',()=>{
 assert.equal(estimate(price,manual('10','10')).boxes,5n);
 assert.equal(estimate({...price,waste:'20'},manual('10','10')).boxes,6n);
 assert.equal(estimate({...price,waste:'20.01'},manual('10','10')).boxes,7n);
 assert.equal(estimate({...price,coverage:'20.001'},manual('10','10')).boxes,5n);
 assert.equal(estimate({...price,coverage:'19.999'},manual('10','10')).boxes,6n);
});

test('half-cent labor rounds to cents after combining room areas',()=>{
 // Two rooms of 0.25ft² at $0.01/ft² produce $0.005 combined, rounded to $0.01.
 const d=estimate({...price,coverage:'1',boxPrice:'0.01',laborRate:'0.01'},{manual:[{length:'0.5',width:'0.5'},{length:'0.5',width:'0.5'}]});
 assert.equal(d.areaMilli,500n);assert.equal(d.material,1n);assert.equal(d.labor,1n);assert.equal(d.total,2n);
});

test('a >0.001-precision excess must not silently undercount purchased boxes',()=>{
 // Exact product = 24.992499ft², over 24.992 per box despite the same display at three decimals.
 const d=estimate({...price,coverage:'24.992'},manual('10.001','2.499'));
 assert.equal(d.boxes,2n,'unrounded area exceeds one carton even though displayed rounded area equals capacity');
});

test('labor is based on actual area, not the rounded display',()=>{
 // 24.992499 × $20 = $499.84998 -> $499.85, not $499.84.
 const d=estimate({...price,laborRate:'20'},manual('10.001','2.499'));
 assert.equal(d.labor,49985n,'round money once, after multiplying the unrounded measured area');
});

test('invalid, self-crossing and collapsed outlines are rejected',()=>{
 const crossed=room([[100,100],[700,500],[100,500],[700,100]]);
 const duplicate=room([[100,100],[100,100],[300,250],[500,440]]);
 const doubled=room([[100,100],[700,100],[550,100],[700,500],[100,500]]);
 const outOfRange={name:'Bad',points:[[0,0],[1.01,.1],[.9,.9]]};
 for(const [r,error] of [[crossed,/cross or touch/],[duplicate,/too close/],[doubled,/double back/],[outOfRange,/invalid point/]]){
  assert.throws(()=>estimate(price,{plan:plan([r])},true),error);
 }
 assert.throws(()=>estimate(price,{plan:plan([room(L)])},false),/original plan image/);
 assert.throws(()=>estimate(price,{plan:{...plan([room(L)]),calibration:{a:[.1,.1],b:[.101,.1],length:'12'}}},true),/longer calibration line/);
 assert.throws(()=>estimate({...price,waste:'100.01'},manual('10','10')),/outside/);
});

test('overlapping traces are additive as explicitly disclosed, not a union',async()=>{
 const r1=room([[100,100],[500,100],[500,300],[100,300]],'First');
 const r2=room([[300,100],[700,100],[700,300],[300,300]],'Overlap');
 const customState={plan:plan([r1,r2])};
 const d=estimate({...price,unit:'m'},customState,true);
 // Each has 32m², overlap 16m²; additive 64, not union 48.
 assert.equal(d.areaMilli,64000n);
 const sampleImage=new Blob(['fixture only: engine geometry receives pre-validated raster from UI'],{type:'image/png'});
 const report=await run({files:{plan:[sampleImage]},values:{...price,unit:'m'},customState});
 assert.ok(report.warnings.some(w=>/overlapping or duplicated areas are not subtracted/i.test(w)));
 assert.equal(report.table.rows.length,2);
});

test('CSV export ties the room, purchased coverage, material, labor and final quote to inputs',async()=>{
 const values={...price,currency:'CAD',waste:'10',coverage:'22.5',boxPrice:'31.25',laborRate:'5.50'};
 const r=await run({values,customState:manual('9.5','8.75','=Suite, A')});
 // 83.125ft² × 1.10 = 91.4375; 5 boxes × CAD31.25 = CAD156.25.
 // Labor is 83.125×5.50 = 457.1875 -> 457.19; total CAD613.44.
 assert.equal(r.downloads[0].name,'flooring-plan-quote.csv');
 assert.match(r.summary,/5 whole boxes.*CAD 613\.44/);
 const csv=await r.downloads[0].blob.text();
 assert.match(csv,/^Section,Item,Method,Quantity,Unit,Unit price,Amount,Currency\r?\n/);
 assert.match(csv,/^Room,"'=Suite, A",Manual dimensions,83\.125,ft²,,,\r?$/m);
 assert.match(csv,/^Order,Area including waste,.*?,91\.438,ft²,,,\r?$/m);
 assert.match(csv,/^Order,Coverage purchased,.*?,112\.500,ft²,,,\r?$/m);
 assert.match(csv,/^Cost,Material,.*?,5,box,31\.25,156\.25,CAD\r?$/m);
 assert.match(csv,/^Cost,Labor,.*?,83\.125,ft²,5\.50,457\.19,CAD\r?$/m);
 assert.match(csv,/^Cost,Estimated total,.*?,,,,613\.44,CAD\r?$/m);
});

test('the CSV exposes the working area when display rounding would obscure the quote',async()=>{
 const values={...price,coverage:'24.992',laborRate:'20'};
 const result=await run({values,customState:manual('10.001','2.499')});
 const csv=await result.downloads[0].blob.text();
 assert.match(result.summary,/2 whole boxes.*24\.992 ft².*USD 598\.85/);
 assert.match(csv,/^Cost,Labor,.*?,24\.992499,ft²,20\.00,499\.85,USD\r?$/m);
 assert.match(csv,/^Order,Measured room area,.*?,24\.992499,ft²,,,\r?$/m);
});
