import {comparePixels,meetsQuality} from './quality-metrics.mjs';
export async function qualitySearch({encode,measure,qualities=[.96,.9,.82,.74,.66,.58],floor={ssim:.96,psnr:32,alphaRmse:2},target=null,progress=()=>{},fallback=null}){
 if(target!==null&&(!Number.isSafeInteger(target)||target<1024||target>20*1048576))throw Error('Target must be 1 KB–20 MB.');
 let best=null,attempts=0;
 for(const quality of qualities){
  const blob=await encode(quality);const metrics=await measure(blob);attempts++;
  progress({quality,bytes:blob.size,metrics});
  if(!meetsQuality(metrics,floor)||(target!==null&&blob.size>target))continue;
  if(!best||blob.size<best.blob.size)best={blob,quality,metrics};
 }
 if(!best&&fallback){const blob=await fallback();const metrics=await measure(blob);attempts++;progress({quality:null,bytes:blob.size,metrics,fallback:'lossless'});if(meetsQuality(metrics,floor)&&(target===null||blob.size<=target))best={blob,quality:null,metrics,fallback:'lossless'};}
 if(!best)throw Error('No sampled encoding satisfies quality and size limits. Increase target size or use fixed-quality mode.');
 return {...best,attempts};
}
export async function compareEncoded(blob,reference){
 const bitmap=await createImageBitmap(blob);const canvas=new OffscreenCanvas(reference.width,reference.height);
 try{if(bitmap.width!==reference.width||bitmap.height!==reference.height)throw Error('Unexpected output dimensions.');const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);return comparePixels(reference,ctx.getImageData(0,0,canvas.width,canvas.height));}finally{bitmap.close();canvas.width=1;canvas.height=1;}
}
