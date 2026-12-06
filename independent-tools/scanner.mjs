import {imageHeader,MiB} from './core.mjs';
let cvPromise;
function loadCv(){
 if(!cvPromise)cvPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('./assets/opencv/opencv.js',import.meta.url).href;
  const timeout=setTimeout(()=>reject(Error('OpenCV initialization timed out.')),30000);
  const done=c=>{if(c?.Mat){clearTimeout(timeout);resolve({cv:c});}else{clearTimeout(timeout);reject(Error('OpenCV API unavailable.'));}};
  script.onload=()=>{const c=globalThis.cv;if(c?.Mat)done(c);else if(c?.then)c.then(done,reject);else if(c)c.onRuntimeInitialized=()=>done(c);else{clearTimeout(timeout);reject(Error('OpenCV not loaded.'));}};
  script.onerror=()=>{clearTimeout(timeout);reject(Error('OpenCV asset missing.'));};document.head.append(script);
 }).catch(e=>{cvPromise=null;throw e;});
 return cvPromise;
}
export function orderQuad(points){
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw Error('Invalid document corners.');
 const center={x:points.reduce((n,p)=>n+p.x,0)/4,y:points.reduce((n,p)=>n+p.y,0)/4};
 const sorted=[...points].sort((a,b)=>Math.atan2(a.y-center.y,a.x-center.x)-Math.atan2(b.y-center.y,b.x-center.x));
 let top=0;for(let i=1;i<4;i++)if(sorted[i].x+sorted[i].y<sorted[top].x+sorted[top].y)top=i;
 return [...sorted.slice(top),...sorted.slice(0,top)];
}
export async function scanDocument(file,{signal,progress=()=>{},mode='color'}={}){
 if(!(file instanceof Blob)||file.size<1||file.size>10*MiB)throw Error('Choose an image up to 10 MB.');
 if(!['color','gray','bw'].includes(mode))throw Error('Invalid scan mode.');
 imageHeader(new Uint8Array(await file.arrayBuffer()));
 const check=()=>{if(signal?.aborted)throw Error('Cancelled.');};
 progress('Loading local document scanner…');const {cv}=await loadCv();check();
 const bitmap=await createImageBitmap(file);const matrices=[];const own=x=>{matrices.push(x);return x;};
 const canvas=document.createElement('canvas'),output=document.createElement('canvas');
 try{
  const s=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*s));canvas.height=Math.max(1,Math.round(bitmap.height*s));
  const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const src=own(cv.matFromImageData(ctx.getImageData(0,0,canvas.width,canvas.height))),gray=own(new cv.Mat()),blur=own(new cv.Mat()),edges=own(new cv.Mat()),hier=own(new cv.Mat()),contours=own(new cv.MatVector());
  cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);cv.GaussianBlur(gray,blur,new cv.Size(5,5),0);cv.Canny(blur,edges,45,135);
  cv.findContours(edges,contours,hier,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);
  let best=null,area=canvas.width*canvas.height*.12;
  for(let i=0;i<Math.min(contours.size(),3000);i++){
   const contour=contours.get(i),approx=new cv.Mat();
   try{
    cv.approxPolyDP(contour,approx,.025*cv.arcLength(contour,true),true);
    const a=Math.abs(cv.contourArea(approx));if(approx.rows===4&&a>area&&cv.isContourConvex(approx)){
     const d=approx.data32S;best=Array.from({length:4},(_,j)=>({x:d[2*j],y:d[2*j+1]}));area=a;
    }
   }finally{approx.delete();contour.delete();}
  }
  if(!best)throw Error('No reliable page outline detected. Use a contrasting background with all four corners visible.');
  check();progress('Correcting document perspective…');const [a,b,c,d]=orderQuad(best),distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const w=Math.max(1,Math.round(Math.max(distance(a,b),distance(d,c)))),h=Math.max(1,Math.round(Math.max(distance(a,d),distance(b,c))));
  if(w<64||h<64||w*h>4000000)throw Error('Detected document dimensions are unsupported.');
  const from=own(cv.matFromArray(4,1,cv.CV_32FC2,[a.x,a.y,b.x,b.y,c.x,c.y,d.x,d.y]));
  const to=own(cv.matFromArray(4,1,cv.CV_32FC2,[0,0,w-1,0,w-1,h-1,0,h-1]));
  const transform=own(cv.getPerspectiveTransform(from,to)),warped=own(new cv.Mat());
  cv.warpPerspective(src,warped,transform,new cv.Size(w,h));
  let final=warped;
  if(mode!=='color'){const g=own(new cv.Mat());cv.cvtColor(warped,g,cv.COLOR_RGBA2GRAY);if(mode==='bw'){const bw=own(new cv.Mat());cv.adaptiveThreshold(g,bw,255,cv.ADAPTIVE_THRESH_GAUSSIAN_C,cv.THRESH_BINARY,31,12);final=bw;}else final=g;}
  cv.imshow(output,final);check();
  const blob=await new Promise((res,rej)=>output.toBlob(b=>b?.size?res(b):rej(Error('PNG encoding failed.')),'image/png'));
  return {blob,filename:'yorphives-scan.png',note:w+' × '+h+' corrected scan. Check all document edges.'};
 }finally{for(const m of matrices.reverse())m.delete();bitmap.close();canvas.width=canvas.height=output.width=output.height=1;}
}
