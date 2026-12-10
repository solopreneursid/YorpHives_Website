// Original search and scoring. The browser supplies the JPEG/WebP/PNG codec.
const round=(n,min,max)=>Math.max(min,Math.min(max,Math.round(n)));
const levels=[1,.83,.67,.50,.35,.22,.12];
const coarse=[.95,.78,.59,.39,.22];
export const imageFormats=['image/webp','image/jpeg','image/png'];

export function imageFidelity(reference,candidate,width){
 if(reference.length!==candidate.length||reference.length%4||!Number.isInteger(width)||width<1||reference.length<4)throw Error('Invalid comparison sample.');
 let color=0,edge=0,alpha=0,edges=0,lastRef=0,lastCan=0;
 const luma=(data,i)=>{
  const a=data[i+3]/255;
  return 255+a*(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]-255);
 };
 for(let i=0;i<reference.length;i+=4){
  const a=reference[i+3]/255,b=candidate[i+3]/255;
  for(let c=0;c<3;c++)color+=Math.abs(a*(reference[i+c]-255)-b*(candidate[i+c]-255));
  alpha+=Math.abs(reference[i+3]-candidate[i+3]);
  const x=luma(reference,i),y=luma(candidate,i);
  if((i/4)%width!==0){edge+=Math.abs((x-lastRef)-(y-lastCan));edges++;}
  if(i>=width*4){edge+=Math.abs((x-luma(reference,i-width*4))-(y-luma(candidate,i-width*4)));edges++;}
  lastRef=x;lastCan=y;
 }
 const pixels=reference.length/4;
 return Math.max(0,1-.62*color/(pixels*765)-.25*edge/(Math.max(edges,1)*510)-.13*alpha/(pixels*255));
}

export async function findImageUnderBudget({width,height,target,maxEdge,format,allowResize=true,encode,measure,onProgress=()=>{}}){
 if(![width,height,maxEdge,target].every(Number.isSafeInteger)||width<1||height<1||maxEdge<64||maxEdge>4096||target<1024||target>10*1024*1024||!imageFormats.includes(format))throw Error('Invalid image budget or dimensions.');
 const top=Math.min(1,maxEdge/Math.max(width,height),Math.sqrt(4000000/(width*height)));
 if(!allowResize&&top<1)throw Error('Keep dimensions is limited to 4 megapixels and the chosen maximum edge. Enable resizing or raise the maximum edge.');
 const dimensions=[...new Map((allowResize?levels:[1]).map(f=>{
  const w=Math.max(1,Math.floor(width*top*f)),h=Math.max(1,Math.floor(height*top*f));return [w+'x'+h,{w,h}];
 })).values()];
 const seen=new Set();
 let best=null,smallest=null,attempts=0;
 async function tryCandidate({w,h},q){
  const id=[w,h,q].join('/');if(seen.has(id))return;
  seen.add(id);const blob=await encode(w,h,q);
  if(!(blob instanceof Blob)||blob.type!==format||blob.size<1)throw Error('This browser does not support the selected output format.');
  const resolution=Math.sqrt(w*h/(width*height));
  const met=blob.size<=target;
  const record={blob,width:w,height:h,quality:q,targetMet:met,score:null};
  if(met){
   const fidelity=await measure(blob);
   if(!Number.isFinite(fidelity)||fidelity<0||fidelity>1)throw Error('Invalid image fidelity result.');
   record.score=fidelity*.84+resolution*.16;
   if(!best||record.score>best.score+1e-7||(Math.abs(record.score-best.score)<=1e-7&&blob.size<best.blob.size))best=record;
  }
  if(!smallest||blob.size<smallest.blob.size)smallest=record;
  onProgress({attempts:++attempts,bestBytes:best?.blob.size??null});
 }
 for(const dims of dimensions){
  for(const q of format==='image/png'?[1]:coarse)await tryCandidate(dims,q);
  // Once a substantially smaller image cannot beat the best possible fidelity-adjusted score,
  // skip all still-smaller dimensions. No monotonic assumption about encoder file size.
  const i=dimensions.indexOf(dims),next=dimensions[i+1];
  if(best&&next&&.84+.16*Math.sqrt(next.w*next.h/(width*height))<best.score-1e-7)break;
 }
 if(best&&format!=='image/png'){
  const starting=best;
  for(const delta of [-.08,-.04,.04,.08]){
   await tryCandidate({w:starting.width,h:starting.height},round((starting.quality+delta)*100,12,99)/100);
  }
 }
 return {...(best||smallest),attempts};
}
