// First-party room takeoff and material quote calculator. No plan is sent anywhere.
import {spreadsheet} from '../engine-studio/reconcile.mjs';

export const limits=Object.freeze({rooms:30,vertices:96,area:1_000_000,dimension:1000});
const currencies=['USD','INR','EUR','GBP','CAD','AUD','NZD','AED'];
const MiB=1048576, AREA_PRECISION=1_000_000_000n, DISPLAY_DIVISOR=1_000_000n;
export const spec=Object.freeze({
 id:'flooring-plan-to-quote',
 title:'Flooring Plan-to-Quote',
 category:'Estimating',
 description:'Measure flooring from a plan image or room dimensions. Get whole-box quantities, waste allowance and an itemized material and labor estimate.',
 keywords:'flooring floor plan square feet square metres takeoff flooring calculator estimate boxes laminate tile quote',
 instructions:[
  'Use one floor-plan image to trace calibrated rooms, or enter rectangular room dimensions without an image.',
  'Select feet or meters before entering measurements. All rooms use the same unit, flooring product and costs.',
  'Review the estimate on site before buying. Taxes, delivery, removal, thresholds and installation materials are not included.'
 ],
 files:[{id:'plan',label:'Floor-plan image (optional)',accept:'.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp',optional:true,maxMiB:8,help:'Use a static PNG, JPEG or WebP. A clear, undistorted plan gives the best estimate. No PDF uploads.'}],
 fields:[
  {id:'unit',label:'Measurement unit',type:'select',value:'ft',options:[['ft','Feet and square feet'],['m','Meters and square meters']],help:'All lengths, area coverage and labor rates use this unit.'},
  {id:'waste',label:'Waste allowance (%)',type:'number',value:'10',required:true,min:0,max:100,step:0.01},
  {id:'coverage',label:'Coverage per box (square feet or square meters)',type:'number',value:'',placeholder:'Example: 20',required:true,min:0.001,max:1000,step:0.001,help:'Enter the coverage listed on the product box in your selected unit.'},
  {id:'boxPrice',label:'Price per box',type:'number',value:'0',required:true,min:0,max:1000000,step:0.01},
  {id:'laborRate',label:'Labor cost per measured square unit',type:'number',value:'0',required:true,min:0,max:1000000,step:0.01,help:'Labor uses measured area before adding material waste.'},
  {id:'currency',label:'Currency',type:'select',value:'USD',options:currencies.map(code=>[code,code])}
 ],
 action:'Calculate flooring quote',
 custom:true
});

const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const EPS=1e-7;
const sign=n=>n>EPS?1:n<-EPS?-1:0;
const within=(n,x,y)=>n>=Math.min(x,y)-EPS&&n<=Math.max(x,y)+EPS;
const onSegment=(a,b,p)=>!sign(cross(a,b,p))&&within(p[0],a[0],b[0])&&within(p[1],a[1],b[1]);
function intersects(a,b,c,d){
 const x=sign(cross(a,b,c)),y=sign(cross(a,b,d)),u=sign(cross(c,d,a)),v=sign(cross(c,d,b));
 return (x*y<0&&u*v<0)||(!x&&onSegment(a,b,c))||(!y&&onSegment(a,b,d))||(!u&&onSegment(c,d,a))||(!v&&onSegment(c,d,b));
}
export function point(value,width,height){
 if(!Array.isArray(value)||value.length!==2||value.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1))throw Error('The trace contains an invalid point. Draw it again.');
 return [value[0]*width,value[1]*height];
}
function decimal(raw,digits,label,min,max){
 const s=String(raw??'').trim();
 const re=new RegExp('^(?:\\d{1,10}(?:\\.\\d{1,'+digits+'})?|\\.\\d{1,'+digits+'})$');
 if(!re.test(s))throw Error(label+' must be a decimal number with no more than '+digits+' decimal places.');
 const [whole,fraction='']=s.split('.');
 const n=BigInt(whole||0)*10n**BigInt(digits)+BigInt(fraction.padEnd(digits,'0'));
 if(n<min||n>max)throw Error(label+' is outside the supported range.');
 return n;
}
export function polygonArea(points,width,height){
 if(!Array.isArray(points)||points.length<3||points.length>limits.vertices)throw Error('Trace a room using 3 to '+limits.vertices+' corners.');
 const p=points.map(x=>point(x,width,height));
 const n=p.length;
 for(let i=0;i<n;i++){
  const a=p[i],b=p[(i+1)%n],c=p[(i+2)%n];
  if(distance(a,b)<1)throw Error('Two corners are too close together. Move or undo the last point.');
  if(!sign(cross(a,b,c))&&((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))<0)throw Error('Room lines cannot double back on the same edge.');
  for(let j=i+2;j<n;j++){
   if(i===0&&j===n-1)continue;
   if(intersects(a,b,p[j],p[(j+1)%n]))throw Error('Room lines cross or touch. Draw a simple outline.');
  }
 }
 // Triangles relative to a room vertex avoid subtracting two large pixel
 // products when a small room sits far from the image origin.
 let twice=0;
 for(let i=1;i<n-1;i++)twice+=cross(p[0],p[i],p[i+1]);
 if(Math.abs(twice)<8)throw Error('The traced room has no usable area.');
 return Math.abs(twice)/2;
}
export function traceScale(plan){
 const width=plan?.width,height=plan?.height;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<8||height<8||width>12000||height>12000||width*height>16_000_000)throw Error('The plan image dimensions are invalid or too large.');
 const calibration=plan.calibration;
 if(!calibration)throw Error('Set the scale by marking both ends of a known length.');
 const [a,b]=[point(calibration.a,width,height),point(calibration.b,width,height)];
 const pixels=distance(a,b);
 if(pixels<4)throw Error('Choose a longer calibration line. The selected points are too close.');
 const length=Number(decimal(calibration.length,3,'Calibration length',1n,1_000_000n))/1000;
 return length/pixels;
}
function roomLabel(raw,i){
 const name=String(raw??'').normalize('NFC').trim();
 if(name.length>70||/[\x00-\x1F\x7F]/.test(name))throw Error('Room '+(i+1)+' has an invalid or overly long name.');
 return name||'Room '+(i+1);
}
function ceilMeasured(a,b,tolerance=0n){
 const whole=a/b,remainder=a%b;
 return whole+(remainder>0n&&(whole===0n||remainder>tolerance)?1n:0n);
}
function roundMoney(a,d,tolerance=0n){
 const whole=a/d,remainder=a%d,half=d/2n;
 return whole+(remainder>=half||(remainder>0n&&half-remainder<=tolerance)?1n:0n);
}
function fixed(n,d){
 const s=String(n).padStart(d+1,'0');
 return s.slice(0,-d)+'.'+s.slice(-d);
}
function workingArea(n){return fixed(n,9).replace(/(\.\d{3}\d*?)0+$/,'$1');}
export function estimate(values={},customState={},hasPlanFile=false){
 const unit=values.unit||'ft',currency=values.currency||'USD';
 if(!['ft','m'].includes(unit)||!currencies.includes(currency))throw Error('Choose a supported unit and currency.');
 if(customState?.draftOpen)throw Error('Finish or cancel the current calibration or room trace before calculating.');
 const manual=customState?.manual??[],plan=customState?.plan??null,traced=plan?.rooms??[];
 if(!Array.isArray(manual)||!Array.isArray(traced)||!manual.length&&!traced.length)throw Error('Add at least one rectangular room or complete a room trace.');
 if(manual.length+traced.length>limits.rooms)throw Error('Use at most '+limits.rooms+' rooms per quote.');
 if(traced.length&&!hasPlanFile)throw Error('Select the original plan image before calculating traced rooms.');
 const scale=traced.length?traceScale(plan):0;
 const rooms=[...traced.map((r,i)=>({
  name:roomLabel(r?.name,i),source:'Calibrated trace',area:polygonArea(r?.points,plan.width,plan.height)*scale*scale
 })),...manual.map((r,i)=>{
  const j=traced.length+i+1;
  const areaNano=decimal(r?.length,3,'Room '+j+' length',1n,1_000_000n)*decimal(r?.width,3,'Room '+j+' width',1n,1_000_000n)*1000n;
  return {name:roomLabel(r?.name,j-1),source:'Manual dimensions',area:Number(areaNano)/1e9,areaNano};
 })];
 const approxArea=rooms.reduce((sum,r)=>sum+r.area,0);
 if(!Number.isFinite(approxArea)||approxArea<0.00099||approxArea>limits.area+0.00001)throw Error('Measured area must be between 0.001 and '+limits.area.toLocaleString('en-US')+' square units.');
 const tracedArea=rooms.slice(0,traced.length).reduce((sum,r)=>sum+r.area,0);
 const areaNano=rooms.reduce((sum,r)=>sum+(r.areaNano??BigInt(Math.round(r.area*1e9))),0n);
 // Treat only floating-point jitter from drawing geometry as an exact boundary.
 // Manually measured rectangles are exact through area, waste, boxes, and labor.
 const traceJitter=traced.length?BigInt(Math.ceil(traced.length/2+Math.max(1,tracedArea)*1e9*Number.EPSILON*128)):0n;
 if(areaNano+traceJitter<1_000_000n||
    areaNano-traceJitter>BigInt(limits.area)*AREA_PRECISION)throw Error('Measured area must be between 0.001 and '+limits.area.toLocaleString('en-US')+' square units.');
 const areaMilli=(areaNano+DISPLAY_DIVISOR/2n)/DISPLAY_DIVISOR;
 const waste=decimal(values.waste??'10',2,'Waste allowance',0n,10000n);
 const cover=decimal(values.coverage,3,'Coverage per box',1n,1_000_000n);
 const boxPrice=decimal(values.boxPrice??'0',2,'Price per box',0n,100_000_000n);
 const laborRate=decimal(values.laborRate??'0',2,'Labor rate',0n,100_000_000n);
 const wasteFactor=10_000n+waste;
 const target=areaNano*wasteFactor,perMilliWithWaste=DISPLAY_DIVISOR*10_000n;
 const targetMilli=ceilMeasured(target,perMilliWithWaste,traceJitter*wasteFactor);
 const boxes=ceilMeasured(target,cover*perMilliWithWaste,traceJitter*wasteFactor);
 if(boxes>1_000_000n)throw Error('The estimate exceeds one million boxes. Check your scale and coverage per box.');
 const material=boxes*boxPrice;
 const labor=roundMoney(areaNano*laborRate,AREA_PRECISION,traceJitter*laborRate);
 const total=material+labor;
 return {currency,unit,rooms,areaNano,areaMilli,targetMilli,boxes,actualMilli:boxes*cover,waste,material,labor,total,boxPrice,laborRate,cover};
}

export async function run({files={},values={},customState={},progress}={}){
 const planFiles=files.plan??[];
 if(!Array.isArray(planFiles)||planFiles.length>1||planFiles.some(f=>!(f instanceof Blob)||f.size<1||f.size>8*MiB))throw Error('Choose one static plan image no larger than 8 MB.');
 progress?.('Checking room shapes and calculating quantities…');
 const d=estimate(values,customState,planFiles.length===1);
 const sqft=d.unit==='ft'?'ft²':'m²';
 const money=n=>d.currency+' '+fixed(n,2);
 const area=n=>fixed(n,3)+' '+sqft;
 const quote=[
  ...d.rooms.map(r=>['Room',r.name,r.source,fixed(BigInt(Math.round(r.area*1000)),3),sqft,'','','']),
  ['Order','Measured room area','Sum used before rounding the displayed area',workingArea(d.areaNano),sqft,'','',''],
  ['Order','Waste allowance','User-entered',fixed(d.waste,2),'%','','',''],
  ['Order','Area including waste','Rounded up to 0.001 square unit',fixed(d.targetMilli,3),sqft,'','',''],
  ['Order','Coverage per box','User-entered',fixed(d.cover,3),sqft,'','',''],
  ['Order','Whole boxes','All rooms use one product',String(d.boxes),'box','','',''],
  ['Order','Coverage purchased','Box count × coverage per box',fixed(d.actualMilli,3),sqft,'','',''],
  ['Cost','Material','Whole boxes × entered price',String(d.boxes),'box',fixed(d.boxPrice,2),fixed(d.material,2),d.currency],
  ['Cost','Labor','Measured area × entered rate',workingArea(d.areaNano),sqft,fixed(d.laborRate,2),fixed(d.labor,2),d.currency],
  ['Cost','Estimated total','Excludes taxes and other project charges','','','',fixed(d.total,2),d.currency]
 ];
 return {
  summary:'Estimated '+String(d.boxes)+' whole box'+(d.boxes===1n?'':'es')+' for '+area(d.areaMilli)+' of measured flooring. Total estimate: '+money(d.total)+'.',
  metrics:[['Measured area',area(d.areaMilli)],['With waste',area(d.targetMilli)],['Whole boxes',String(d.boxes)],['Estimated total',money(d.total)]],
  table:{headers:['Room','Source','Measured area'],rows:d.rooms.map(r=>[r.name,r.source,area(BigInt(Math.round(r.area*1000)))])},
  downloads:[{name:'flooring-plan-quote.csv',blob:new Blob([spreadsheet(['Section','Item','Method','Quantity','Unit','Unit price','Amount','Currency'],quote)],{type:'text/csv;charset=utf-8'})}],
  warnings:['Planning estimate only. Verify dimensions, coverage and waste assumptions before ordering. Overlapping or duplicated areas are not subtracted.','Estimate uses entered material and labor rates only. Taxes, delivery, removal, installation materials and approvals are excluded.']
 };
}

const samplePng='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';
export function sample(){
 const bytes=Uint8Array.from(atob(samplePng),c=>c.charCodeAt(0));
 return {
  files:{plan:[new File([bytes],'sample-floor-plan.png',{type:'image/png'})]},
  values:{unit:'ft',currency:'USD',waste:'10',coverage:'20',boxPrice:'49.50',laborRate:'3.75'},
  customState:{manual:[],plan:{width:760,height:470,calibration:{a:[80/760,64/470],b:[680/760,64/470],length:'20'},rooms:[
   {name:'Front room',points:[[80/760,90/470],[380/760,90/470],[380/760,390/470],[80/760,390/470]]},
   {name:'Back room',points:[[380/760,90/470],[680/760,90/470],[680/760,390/470],[380/760,390/470]]}
  ]}}
 };
}
