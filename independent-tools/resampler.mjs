import {getContainOffsets} from './upstream/squoosh/get-contain-offsets.mjs';
import resize from './assets/pica-resize.mjs';
export async function highQualityResize(bitmap,w,h,{fit='inside',opaque=false}={}){
 if(![bitmap.width,bitmap.height,w,h].every(n=>Number.isSafeInteger(n)&&n>0)||w*h>4000000)throw Error('High-quality output limited to 4 megapixels.');
 const r=fit==='cover'?getContainOffsets(bitmap.width,bitmap.height,w,h):{sx:0,sy:0,sw:bitmap.width,sh:bitmap.height};
 // Limit convolution working set. Large inputs first undergo a bounded native downsample.
 const scale=Math.min(1,Math.sqrt(4000000/(r.sw*r.sh)));
 const sw=Math.max(1,Math.round(r.sw*scale)),sh=Math.max(1,Math.round(r.sh*scale));
 const c=new OffscreenCanvas(sw,sh);const x=c.getContext('2d',{alpha:!opaque});
 try{if(opaque){x.fillStyle='#fff';x.fillRect(0,0,sw,sh);}x.imageSmoothingQuality='high';x.drawImage(bitmap,r.sx,r.sy,r.sw,r.sh,0,0,sw,sh);
  const data=x.getImageData(0,0,sw,sh);if(sw===w&&sh===h)return data;
  if(w*sh>4000000)throw Error('Resize intermediate exceeds memory budget.');
  const out=resize({src:new Uint8Array(data.data.buffer),width:sw,height:sh,toWidth:w,toHeight:h,filter:'lanczos3'});
  if(out.length!==w*h*4)throw Error('Invalid resampler output.');
  return new ImageData(new Uint8ClampedArray(out),w,h);
 }finally{c.width=1;c.height=1;}
}
