// Uses the preserved MIT Kazuhiko Arase QR encoder. UTF-8 input, four-module quiet zone.
import qrcode from './vendor/qrcode-generator.mjs';
export function generateQr(o){
 const value=String(o.text||'');if(!value||new TextEncoder().encode(value).length>1000)throw Error('Enter up to 1,000 UTF-8 bytes.');
 qrcode.stringToBytes=s=>Array.from(new TextEncoder().encode(s));const q=qrcode(0,'M');q.addData(value,'Byte');q.make();const n=q.getModuleCount(),scale=8,c=new OffscreenCanvas((n+8)*scale,(n+8)*scale),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#000';for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(q.isDark(r,col))x.fillRect((col+4)*scale,(r+4)*scale,scale,scale);return c.convertToBlob({type:'image/png'}).then(blob=>({blob,filename:'qr-code.png',note:'QR code with medium error correction and quiet zone.'}));
}
