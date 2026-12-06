// Original YorpHives processing orchestration. No network calls.
export const MiB = 1048576;
export function pageOrder(input, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 300) throw Error('PDF must have 1–300 pages.');
  if (typeof input !== 'string' || !input.trim() || input.length > 4096) throw Error('Enter pages, for example 3,1-2.');
  const result = [];
  for (const term of input.split(',')) {
    const match = /^(\d{1,3})(?:\s*-\s*(\d{1,3}))?$/.exec(term.trim());
    if (!match) throw Error('Invalid page selection: ' + term);
    const a = Number(match[1]), b = Number(match[2] ?? a);
    if (a < 1 || b < 1 || a > count || b > count) throw Error('Page is outside the document.');
    const step = a <= b ? 1 : -1;
    for (let i = a;; i += step) {
      if (result.length >= 300) throw Error('Output is limited to 300 pages.');
      result.push(i - 1);
      if (i === b) break;
    }
  }
  return result;
}
export function fitDimensions(width,height,maxEdge) {
  if (![width,height,maxEdge].every(x=>Number.isSafeInteger(x)&&x>0)) throw Error('Invalid dimensions.');
  const scale=Math.min(1,maxEdge/Math.max(width,height));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}
// Prefer resolution, then the highest sampled encoder quality. Encoded size is not assumed monotonic.
export async function searchTarget({width,height,maxEdge,target,format,encode,progress=()=>{}}) {
  if (!Number.isSafeInteger(target)||target<1024||target>20*MiB) throw Error('Target must be 1 KB–20 MB.');
  const [w,h]=fitDimensions(width,height,maxEdge);
  const qualities=format==='image/png'?[1]:[0.96,0.88,0.80,0.72,0.64,0.56,0.48,0.40,0.32,0.24,0.16];
  let smallest=null, last='';
  for (const scale of [1,.85,.72,.60,.48,.36,.25,.16,.10]) {
    const ww=Math.max(1,Math.round(w*scale)),hh=Math.max(1,Math.round(h*scale));
    const key=ww+'x'+hh;
    if(key===last)continue;last=key;
    for (const quality of qualities) {
      const blob=await encode(ww,hh,quality);
      if (!(blob instanceof Blob)||blob.size<1||blob.type!==format) throw Error('Requested encoder is unavailable.');
      const candidate={blob,width:ww,height:hh,quality,metTarget:blob.size<=target};
      if(!smallest||blob.size<smallest.blob.size)smallest=candidate;
      progress({width:ww,height:hh,quality,bytes:blob.size,target});
      if(candidate.metTarget)return candidate;
    }
  }
  return smallest;
}
export function imageHeader(bytes) {
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const str=(i,n)=>String.fromCharCode(...b.subarray(i,i+n));
  let width,height,mime;
  if(b.length>=24&&b[0]===137&&str(1,3)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10&&str(12,4)==='IHDR'){
    width=v.getUint32(16);height=v.getUint32(20);mime='image/png';
  }else if(b.length>=12&&b[0]===255&&b[1]===216){
    mime='image/jpeg';
    let i=2;
    while(i+3<b.length){
      if(b[i++]!==255)break;
      while(b[i]===255)i++;
      const marker=b[i++];
      if(marker===0xda||marker===0xd9)break;
      if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(i+2>b.length)break;
      const len=v.getUint16(i);
      if(len<2||i+len>b.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&len>=8){
        height=v.getUint16(i+3);width=v.getUint16(i+5);break;
      }
      i+=len;
    }
  }else if(b.length>=30&&str(0,4)==='RIFF'&&str(8,4)==='WEBP'){
    mime='image/webp';const kind=str(12,4);
    if(kind==='VP8X'){
      if(b[20]&2)throw Error('Animated WebP is not supported.');
      width=1+b[24]+256*b[25]+65536*b[26];height=1+b[27]+256*b[28]+65536*b[29];
    }else if(kind==='VP8 '&&b[23]===157&&b[24]===1&&b[25]===42){
      width=v.getUint16(26,true)&16383;height=v.getUint16(28,true)&16383;
    }else if(kind==='VP8L'&&b[20]===47){
      width=1+((b[21]|b[22]<<8)&16383);height=1+((b[22]>>6|b[23]<<2|b[24]<<10)&16383);
    }
  }
  if(!mime||!width||!height)throw Error('Unsupported or damaged JPEG, PNG or WebP.');
  if(width>12000||height>12000||width*height>16000000)throw Error('Images are limited to 16 megapixels and 12000 pixels per side.');
  return {mime,width,height};
}
