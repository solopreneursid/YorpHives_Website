// Pinned jsQR and JsBarcode, with original notices. No external URLs or executable markup.
import {staticImageHeader} from './core.mjs';
export async function scanQr(file){
 if(!(file instanceof Blob)||!file.size||file.size>12*1048576)throw Error('Choose a supported image up to 12 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),head=staticImageHeader(bytes);
 const b=await createImageBitmap(new Blob([bytes],{type:head.mime}));let c;
 try{if(b.width*b.height>16000000)throw Error('Decoded image exceeds pixel limit.');const s=Math.min(1,1600/Math.max(b.width,b.height)),w=Math.max(1,Math.round(b.width*s)),h=Math.max(1,Math.round(b.height*s));c=new OffscreenCanvas(w,h);const x=c.getContext('2d');x.drawImage(b,0,0,w,h);const {default:jsQR}=await import('./assets/jsqr.mjs');const r=jsQR(x.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'attemptBoth'});if(!r)throw Error('No readable QR code detected. Try a sharper, closer image.');return {blob:new Blob([r.data],{type:'text/plain'}),filename:'qr-text.txt',note:'Decoded locally as text. Links are not opened automatically.'};}finally{b.close();if(c)c.width=c.height=1;}
}
export async function barcode(o){
 const text=String(o.text||''),format=String(o.barcodeFormat||'CODE128');
 if(!text||text.length>100||!/^[\x20-\x7e]+$/.test(text)||!['CODE128','CODE39','EAN13'].includes(format))throw Error('Choose supported ASCII barcode text.');
 if(format==='EAN13'&&!/^\d{12,13}$/.test(text))throw Error('EAN-13 requires 12 or 13 digits.');
 const {default:JsBarcode}=await import('./assets/jsbarcode.mjs');const data={};
 JsBarcode(data,text,{format,width:2,height:90,displayValue:false,margin:12});
 if(!Array.isArray(data.encodings)||!data.encodings.length)throw Error('Barcode encoder returned no data.');
 const bits=data.encodings.map(x=>x.data).join('');if(!/^[01]+$/.test(bits)||bits.length>2500)throw Error('Invalid barcode pattern.');
 const quiet=24,w=bits.length*3+quiet*2,c=new OffscreenCanvas(w,130),x=c.getContext('2d');
 x.fillStyle='#fff';x.fillRect(0,0,w,130);x.fillStyle='#000';for(let i=0;i<bits.length;i++)if(bits[i]==='1')x.fillRect(quiet+i*3,10,3,90);
 return {blob:await c.convertToBlob({type:'image/png'}),filename:'barcode.png',note:format+' barcode with quiet zones; verify with your scanner before printing.'};
}
