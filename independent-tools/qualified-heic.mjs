// Adopt the earlier pinned heic-to/libheif engine. INTERNAL ONLY — LGPL source/binary obligations unresolved.
export function preflightHeic(b,{acceptedBrands=['heic','heix','hevc','hevx','heim','heis'],rejectedBrands=[]}={}){
 if(b.length<16||b.length>8*1048576)throw Error('HEIC file size outside qualification limits.');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),str=(i,n)=>String.fromCharCode(...b.subarray(i,i+n));
 let count=0,ftyp=false,dimensions=0;const accepted=new Set(acceptedBrands);
 function walk(start,end,depth){if(depth>6)throw Error('HEIC metadata nesting exceeds limit.');for(let p=start;p<end;){if(++count>2000||p+8>end)throw Error('Malformed HEIC box.');let n=v.getUint32(p),header=8;const type=str(p+4,4);if(n===1){if(p+16>end)throw Error('Invalid large box.');const size=v.getBigUint64(p+8);if(size>BigInt(end-p))throw Error('Invalid box size.');n=Number(size);header=16;}else if(n===0)n=end-p;if(n<header||p+n>end)throw Error('Invalid HEIC box size.');const a=p+header,z=p+n;
 if(type==='ftyp'&&depth===0){if(z-a<8)throw Error('Malformed file type.');const brands=[str(a,4)];for(let i=a+8;i+4<=z;i+=4)brands.push(str(i,4));if(brands.some(x=>rejectedBrands.includes(x)))throw Error('Animated or unsupported image container.');ftyp=brands.some(x=>accepted.has(x));}
 if(type==='ispe'){if(z-a<12)throw Error('Malformed dimensions.');const w=v.getUint32(a+4),h=v.getUint32(a+8);if(!w||!h||w>8000||h>8000||w*h>16000000)throw Error('HEIC image exceeds dimension budget.');dimensions++;}
 if(type==='meta'){if(a+4>z)throw Error('Malformed metadata.');walk(a+4,z,depth+1);}
 if(type==='iprp'||type==='ipco')walk(a,z,depth+1);p=z;}}
 walk(0,b.length,0);if(!ftyp||!dimensions)throw Error('Unsupported HEIC container or missing dimension metadata.');return {dimensions};
}
export async function convertHeic(file){
 if(!(file instanceof Blob))throw Error('Choose one HEIC file.');
 preflightHeic(new Uint8Array(await file.arrayBuffer()));
 // Build selects the pinned package's official CSP entry point.
 let r;try{const {heicTo}=await import('./assets/heic-to.mjs');r=await heicTo({blob:file,type:'image/jpeg',quality:.92});}
 catch(e){const detail=e?.message||e?.error||e?.reason||(typeof e==='string'?e:null);throw Error('HEIC decoder: '+(detail?String(detail).slice(0,400):'Unknown decoder failure; check browser security diagnostics.'));}
 if(Array.isArray(r)||!(r instanceof Blob)||!r.size||r.size>20*1048576||r.type!=='image/jpeg')throw Error('Unsupported multi-image or invalid HEIC result.');
 const b=await createImageBitmap(r);try{if(b.width*b.height>16000000||b.width>8000||b.height>8000)throw Error('Decoded dimensions exceed limit.');}finally{b.close();}
 return {blob:r,filename:'converted.jpg',note:'HEIC conversion qualification only. Verify metadata and orientation.'};
}
