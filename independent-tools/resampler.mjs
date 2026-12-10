// Original YorpHives separable resampling in linear light, with premultiplied alpha.
const pixelsMax=4000000, clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const linear=Float32Array.from({length:256},(_,i)=>{const x=i/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
const straight=Uint8Array.from({length:4097},(_,i)=>{const x=i/4096;return Math.round((x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)*255);});
const sinc=x=>Math.abs(x)<1e-7?1:Math.sin(Math.PI*x)/(Math.PI*x);
export function centeredCover(sw,sh,dw,dh){
 const rw=Math.min(sw,sh*dw/dh),rh=Math.min(sh,sw*dh/dw);
 return {sx:(sw-rw)/2,sy:(sh-rh)/2,sw:rw,sh:rh};
}
function taps(from,to){
 if(from===to)return Array.from({length:to},(_,i)=>({start:i,weights:Float32Array.of(1)}));
 const step=from/to,r=Math.max(1,step),span=3*r;
 return Array.from({length:to},(_,i)=>{
  const center=(i+.5)*step-.5,end=Math.min(from-1,Math.floor(center+span)),start=Math.max(0,Math.ceil(center-span));
  const weights=new Float32Array(end-start+1);let sum=0;
  for(let k=start;k<=end;k++){const x=(k-center)/r;const w=sinc(x)*sinc(x/3);sum+=w;weights[k-start]=w;}
  if(Math.abs(sum)<1e-7)return {start:clamp(Math.round(center),0,from-1),weights:Float32Array.of(1)};
  for(let k=0;k<weights.length;k++)weights[k]/=sum;
  return {start,weights};
 });
}
function verifyDims(sw,sh,dw,dh){
 return [sw,sh,dw,dh].every(n=>Number.isSafeInteger(n)&&n>0&&n<=12000)&&sw*sh<=pixelsMax&&dw*dh<=pixelsMax;
}
export function resizePixels(data,sw,sh,dw,dh){
 if(!(data instanceof Uint8Array||data instanceof Uint8ClampedArray)||!verifyDims(sw,sh,dw,dh)||data.length!==sw*sh*4)throw Error('Resize limited to 4 megapixels per image.');
 if(sw===dw&&sh===dh)return Uint8ClampedArray.from(data);
 const x=taps(sw,dw),y=taps(sh,dh);
 const firstX=dw*sh<=sw*dh;
 const outer=firstX?sh:sw,along=firstX?dw:dh,mid=new Float32Array(outer*along*4);
 const h=firstX?x:y,v=firstX?y:x;
 for(let o=0;o<outer;o++)for(let i=0;i<along;i++){
  const {start,weights}=h[i];let pr=0,pg=0,pb=0,pa=0;
  let ptr=firstX?(o*sw+start)*4:(start*sw+o)*4,step=firstX?4:sw*4;
  for(let k=0;k<weights.length;k++,ptr+=step){
   const a=weights[k]*data[ptr+3]/255;pa+=a;pr+=linear[data[ptr]]*a;pg+=linear[data[ptr+1]]*a;pb+=linear[data[ptr+2]]*a;
  }
  const dst=(o*along+i)*4;mid[dst]=pr;mid[dst+1]=pg;mid[dst+2]=pb;mid[dst+3]=pa;
 }
 const result=new Uint8ClampedArray(dw*dh*4),other=firstX?dh:dw;
 for(let o=0;o<other;o++){
  const {start,weights}=v[o];
  for(let i=0;i<along;i++){
   let pr=0,pg=0,pb=0,pa=0,ptr=(start*along+i)*4;
   for(let k=0;k<weights.length;k++,ptr+=along*4){const w=weights[k];pr+=w*mid[ptr];pg+=w*mid[ptr+1];pb+=w*mid[ptr+2];pa+=w*mid[ptr+3];}
   const dst=firstX?(o*dw+i)*4:(i*dw+o)*4;
   const alpha=Math.round(clamp(pa,0,1)*255);
   if(!alpha)continue;
   result[dst]=straight[Math.round(clamp(pr/pa,0,1)*4096)];result[dst+1]=straight[Math.round(clamp(pg/pa,0,1)*4096)];result[dst+2]=straight[Math.round(clamp(pb/pa,0,1)*4096)];result[dst+3]=alpha;
  }
 }
 return result;
}

export async function highQualityResize(bitmap,w,h,{fit='inside',opaque=false}={}){
 if(![bitmap.width,bitmap.height,w,h].every(n=>Number.isSafeInteger(n)&&n>0&&n<=12000)||w*h>pixelsMax)throw Error('High-quality output limited to 4 megapixels.');
 const r=fit==='cover'?centeredCover(bitmap.width,bitmap.height,w,h):{sx:0,sy:0,sw:bitmap.width,sh:bitmap.height};
 const s=Math.min(1,Math.sqrt(pixelsMax/(r.sw*r.sh)));
 const sw=Math.max(1,Math.floor(r.sw*s)),sh=Math.max(1,Math.floor(r.sh*s));
 const c=new OffscreenCanvas(sw,sh),x=c.getContext('2d',{alpha:!opaque});
 if(!x)throw Error('Could not initialize the resize canvas.');
 try{
  if(opaque){x.fillStyle='#fff';x.fillRect(0,0,sw,sh);}
  x.imageSmoothingQuality='high';x.drawImage(bitmap,r.sx,r.sy,r.sw,r.sh,0,0,sw,sh);
  const data=x.getImageData(0,0,sw,sh);
  if(sw===w&&sh===h)return data;
  return new ImageData(resizePixels(data.data,sw,sh,w,h),w,h);
 }finally{c.width=1;c.height=1;}
}
