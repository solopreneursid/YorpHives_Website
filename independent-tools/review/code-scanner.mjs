// Own code reader and linear barcode image workflows.
import {staticImageHeader} from './core.mjs';
import {barcodePattern} from './barcode-write.mjs';
import {readQrImage} from './qr-read.mjs';
export async function scanQr(file){
 if(!(file instanceof Blob)||!file.size||file.size>12*1048576)throw Error('Choose a supported image up to 12 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),head=staticImageHeader(bytes);
 const b=await createImageBitmap(new Blob([bytes],{type:head.mime}));let c;
 try{if(b.width*b.height>16000000)throw Error('Decoded image exceeds pixel limit.');const s=Math.min(1,1600/Math.max(b.width,b.height)),w=Math.max(1,Math.round(b.width*s)),h=Math.max(1,Math.round(b.height*s));c=new OffscreenCanvas(w,h);const x=c.getContext('2d');x.drawImage(b,0,0,w,h);const r=readQrImage(x.getImageData(0,0,w,h).data,w,h);if(!r)throw Error('No readable QR code detected. Try a sharp image or screenshot with the full QR code and its margin visible.');return {blob:new Blob([r.text],{type:'text/plain'}),filename:'qr-text.txt',note:'QR '+r.level+' / version '+r.version+' decoded locally as text. Links are not opened automatically.'};}finally{b.close();if(c)c.width=c.height=1;}
}
export async function barcode(o){
 const format=String(o.barcodeFormat||'CODE128'),p=barcodePattern(String(o.text||''),format);
 const module=3,w=(p.bits.length+p.padLeft+p.padRight)*module;
 if(typeof OffscreenCanvas!=='function')throw Error('This browser cannot create PNG barcodes.');
 const c=new OffscreenCanvas(w,130),x=c.getContext('2d');
 if(!x)throw Error('This browser could not initialize the barcode canvas.');
 try{
  x.fillStyle='#fff';x.fillRect(0,0,w,130);x.fillStyle='#000';
  for(let i=0;i<p.bits.length;i++)if(p.bits[i]==='1')x.fillRect((p.padLeft+i)*module,10,module,100);
  const blob=await c.convertToBlob({type:'image/png'});
  return {blob,filename:'barcode.png',note:format+' · Encoded value: '+p.encoded+'. Verify with your scanner before printing.'};
 }finally{c.width=1;c.height=1;}
}
