import {imageHeader} from './core.mjs';
import {highQualityResize} from './resampler.mjs';
// Original browser-local transformations built around the qualified Pica/native image pipeline.
function number(value,min,max){const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw Error('Value outside allowed range.');return n;}
function rect(o){const x=number(o.x,0,99),y=number(o.y,0,99),w=number(o.w,1,100),h=number(o.h,1,100);if(x+w>100||y+h>100)throw Error('Rectangle exceeds the image.');return {x:x/100,y:y/100,w:w/100,h:h/100};}
export async function transformImage(file,o){
 if(!(file instanceof Blob)||!file.size||file.size>12*1048576)throw Error('Choose JPEG, PNG or WebP up to 12 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),head=imageHeader(bytes);
 if(head.mime==='image/png'){const v=new DataView(bytes.buffer);for(let p=8;p+12<=bytes.length;){const n=v.getUint32(p);if(n>bytes.length-p-12)throw Error('Malformed PNG');const t=String.fromCharCode(...bytes.subarray(p+4,p+8));if(t==='acTL')throw Error('Animated PNG unsupported.');if(t==='IDAT')break;p+=n+12;}}
 const b=await createImageBitmap(new Blob([bytes],{type:head.mime}));let c;
 try{
  const op=o.operation;let w=b.width,h=b.height,angle=0,clip=null;
  if(w*h>16000000)throw Error('Image pixel limit exceeded.');
  if(op==='image-cropper'){const r=rect(o);const x=Math.floor(r.x*w),y=Math.floor(r.y*h);clip=[x,y,Math.max(1,Math.ceil((r.x+r.w)*w)-x),Math.max(1,Math.ceil((r.y+r.h)*h)-y)];[w,h]=clip.slice(2);}
  if(op==='image-rotate-flip'){angle=Number(o.rotation);if(![0,90,180,270].includes(angle)||!['none','horizontal','vertical'].includes(o.flip))throw Error('Invalid transform');if(angle%180)[w,h]=[h,w];}
  if(op==='passport-photo-maker'){w=Number(o.width);h=Number(o.height);if(![w,h].every(n=>Number.isSafeInteger(n)&&n>=64&&n<=2000))throw Error('Choose dimensions 64–2000 pixels.');}
  if(w*h>16000000)throw Error('Output exceeds pixel budget.');
  c=new OffscreenCanvas(w,h);const ctx=c.getContext('2d');
  if(op==='passport-photo-maker'){
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);const scale=Math.min(w/b.width,h/b.height),dw=Math.max(1,Math.round(b.width*scale)),dh=Math.max(1,Math.round(b.height*scale));
   const img=await highQualityResize(b,dw,dh,{opaque:true});ctx.putImageData(img,Math.floor((w-dw)/2),Math.floor((h-dh)/2));
  }else if(clip)ctx.drawImage(b,...clip,0,0,w,h);
  else if(op==='image-rotate-flip'){ctx.translate(w/2,h/2);ctx.rotate(angle*Math.PI/180);ctx.scale(o.flip==='horizontal'?-1:1,o.flip==='vertical'?-1:1);ctx.drawImage(b,-b.width/2,-b.height/2);ctx.resetTransform();}
  else ctx.drawImage(b,0,0);
  if(op==='image-watermark'){const t=String(o.text||'');if(!t||t.length>120||/[\r\n]/.test(t))throw Error('Enter one watermark line, up to 120 characters.');const size=Math.max(8,Math.min(w,h)*.055);ctx.font='bold '+size+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='rgba(255,255,255,.8)';ctx.strokeStyle='rgba(0,0,0,.8)';ctx.lineWidth=Math.max(1,size*.08);ctx.strokeText(t,w/2,h*.9,w*.9);ctx.fillText(t,w/2,h*.9,w*.9);}
  if(op==='image-privacy-redactor'){const r=rect(o),x=Math.floor(r.x*w),y=Math.floor(r.y*h);ctx.fillStyle='#000';ctx.fillRect(x,y,Math.ceil((r.x+r.w)*w)-x,Math.ceil((r.y+r.h)*h)-y);}
  if(op==='image-publishing-pack'){
   const {zipSync}=await import('./assets/data.mjs');const entries=Object.create(null);for(const edge of [320,640,1280]){const s=Math.min(1,edge/Math.max(b.width,b.height));const ww=Math.max(1,Math.round(b.width*s)),hh=Math.max(1,Math.round(b.height*s));const p=new OffscreenCanvas(ww,hh);try{p.getContext('2d').putImageData(await highQualityResize(b,ww,hh),0,0);entries['image-'+edge+'.png']=new Uint8Array(await (await p.convertToBlob({type:'image/png'})).arrayBuffer());}finally{p.width=p.height=1;}}const z=zipSync(entries,{level:3});if(z.length>30*1048576)throw Error('Pack too large.');return {blob:new Blob([z],{type:'application/zip'}),filename:'publishing-pack.zip',note:'Three PNG size variants; no upscaling.'};
  }
  const blob=await c.convertToBlob({type:'image/png'});if(!blob.size||blob.type!=='image/png'||blob.size>40*1048576)throw Error('PNG output invalid or too large.');
  return {blob,filename:op+'.png',note:op==='passport-photo-maker'?'Sized and centered on white; not a biometric or official passport-compliance check.':op==='image-privacy-redactor'?'Selected pixels replaced with opaque black. Review the result before sharing.':'Re-encoded pixels; original file unchanged.'};
 }finally{b.close();if(c)c.width=c.height=1;}
}
