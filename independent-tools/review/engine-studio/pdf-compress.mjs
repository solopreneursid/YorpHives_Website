// First-party PDF image and lossless page-stream compressor. Never rasterizes a page.
import {readPdf,get,has,kindName,intValue} from './pdf-syntax.mjs';
import {imageFidelity} from './budget-image.mjs';

const MiB=1048576,T=new TextEncoder(), A=s=>T.encode(s);
export const pdfModes=Object.freeze({
 lossless:{label:'Lossless',quality:null},
 balanced:{label:'Balanced',quality:.78,edge:1800,minScore:.92},
 smaller:{label:'Smaller file',quality:.57,edge:1250,minScore:.87}
});

async function deflate(bytes){
 if(typeof CompressionStream!=='function')throw Error('This browser does not support local lossless compression.');
 return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}
export function jpgFacts(bytes,canvasOutput=false){
 if(bytes.length<12||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return null;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let frame=null;const profiles=[];for(let i=2;i+3<bytes.length;){
  const marker=i;if(bytes[i++]!==255)return null;while(bytes[i]===255)i++;
  const tag=bytes[i++];if(tag===0xda)return frame&&{...frame,profiles};
  if(tag===0xd9||tag===0||i+2>bytes.length)return null;
  const len=d.getUint16(i);
  if(len<2||i+len>bytes.length)return null;
  // Refuse EXIF orientation, ICC, Photoshop data, or non-YCbCr Adobe overrides.
  if([0xe1,0xed].includes(tag)||(tag===0xee&&(len<14||bytes[i+13]!==1)))return null;
  if(tag===0xe2){
   // Chromium may attach its own sRGB profile. The PDF already declares DeviceRGB;
   // remove only that profile from our own JPEG, never from an imported JPEG.
   if(!canvasOutput||len<16||String.fromCharCode(...bytes.subarray(i+2,i+14))!=='ICC_PROFILE\0')return null;
   profiles.push([marker,i+len]);
  }
  if([0xc0,0xc1,0xc2].includes(tag)){
   if(frame||len!==17||bytes[i+2]!==8||bytes[i+7]!==3)return null;
   frame={width:d.getUint16(i+5),height:d.getUint16(i+3)};
  }else if(tag>=0xc0&&tag<=0xcf&&![0xc4,0xc8,0xcc].includes(tag))return null;
  i+=len;
 }
 return null;
}
function eligibleImage(obj,doc){
 const d=obj.node;
 const filter=get(d,'Filter'),single=filter?.kind==='array'&&filter.v.length===1?filter.v[0]:filter;
 if(doc.colorManaged||doc.maskRefs.has(obj.id)||kindName(single)!=='DCTDecode'||kindName(get(d,'ColorSpace'))!=='DeviceRGB'||intValue(get(d,'BitsPerComponent'))!==8)return null;
 for(const k of ['Decode','DecodeParms','ImageMask','Mask','SMask','SMaskInData','Alternates','F','FFilter','FDecodeParms','OPI','Matte','Metadata'])
  if(has(d,k))return null;
 const w=intValue(get(d,'Width')),h=intValue(get(d,'Height')),head=jpgFacts(obj.stream.bytes);
 if(!w||!h||!head||w!==head.width||h!==head.height||w*h>20000000||w<16||h<16)return null;
 return {width:w,height:h};
}
function surface(w,h){
 const canvas=new OffscreenCanvas(w,h),context=canvas.getContext('2d',{alpha:false,colorSpace:'srgb'});
 if(!context)throw Error('Could not initialize a local image canvas.');
 context.imageSmoothingQuality='high';return {canvas,context};
}
export async function reducePdfJpeg(source,{width,height},mode,edge){
 if(typeof OffscreenCanvas!=='function'||typeof createImageBitmap!=='function')throw Error('This browser does not support photo recompression.');
 const src=await createImageBitmap(new Blob([source],{type:'image/jpeg'})),temps=[];
 let decoded;
 try{
  if(src.width!==width||src.height!==height)return null;
  const ratio=Math.min(1,edge/Math.max(width,height)),w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
  const out=surface(w,h);temps.push(out);out.context.drawImage(src,0,0,w,h);
  const jpg=await out.canvas.convertToBlob({type:'image/jpeg',quality:mode.quality});
  if(jpg.type!=='image/jpeg'||jpg.size>=source.length-120||jpg.size>source.length*.98)return null;
  const encoded=new Uint8Array(await jpg.arrayBuffer()),check=jpgFacts(encoded,true);
  if(!check||check.width!==w||check.height!==h)return null;
  const ranges=[...check.profiles,[encoded.length,encoded.length]];
  const bytes=new Uint8Array(encoded.length-check.profiles.reduce((n,[a,b])=>n+b-a,0));
  let srcAt=0,dstAt=0;
  for(const [a,b] of ranges){bytes.set(encoded.subarray(srcAt,a),dstAt);dstAt+=a-srcAt;srcAt=b;}
  decoded=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
  const z=Math.min(1,180/Math.max(width,height)),sw=Math.max(1,Math.round(width*z)),sh=Math.max(1,Math.round(height*z));
  const ref=surface(sw,sh);temps.push(ref);ref.context.drawImage(src,0,0,sw,sh);
  const pixels=ref.context.getImageData(0,0,sw,sh).data;
  ref.context.drawImage(decoded,0,0,sw,sh);
  const score=imageFidelity(pixels,ref.context.getImageData(0,0,sw,sh).data,sw);
  return score>=mode.minScore?{bytes,w,h,score}:null;
 }finally{src.close();decoded?.close();for(const t of temps)t.canvas.width=t.canvas.height=1;}
}
function pageContentIds(doc){
 const wanted=new Set(),seen=new Set();
 function visit(n,depth=0){
  if(!n||depth>20)return;
  if(n.kind==='array')for(const a of n.v)visit(a,depth+1);
  if(n.kind==='ref'){
   if(seen.has(n.id))return;
   const obj=doc.objects.get(n.id);
   if(!obj||obj.gen!==n.gen)return;
   seen.add(n.id);
   if(obj.stream)wanted.add(obj.id);else if(obj.node.kind==='array')visit(obj.node,depth+1);
  }
 }
 for(const obj of doc.objects.values())if(kindName(get(obj.node,'Type'))==='Page')visit(get(obj.node,'Contents'));
 return wanted;
}
function streamEdit(doc,obj,newBody,updates,appendFilter=null){
 const dict=obj.node,changes=Object.entries({...updates,Length:newBody.length}).map(([k,v])=>{
  const n=get(dict,k);if(!n)throw Error('A required PDF stream setting is missing.');
  return {start:n.start,end:n.end,data:A(String(v))};
 }).sort((a,b)=>a.start-b.start);
 let at=dict.start;const data=[];
 for(const x of changes){data.push(doc.bytes.subarray(at,x.start),x.data);at=x.end;}
 data.push(doc.bytes.subarray(at,appendFilter?dict.end-2:dict.end));
 if(appendFilter)data.push(A(' /Filter /'+appendFilter+' >>'));
 data.push(doc.bytes.subarray(dict.end,obj.stream.start),newBody);
 const len=data.reduce((n,x)=>n+x.length,0);
 return {start:dict.start,end:obj.stream.end,data,delta:len-(obj.stream.end-dict.start)};
}
const formatted=(n,width)=>String(n).padStart(width,'0');
function freeEntries(doc){
 const refs=new Map(doc.refs),free=[];
 for(let i=1;i<doc.size;i++){
  const v=refs.get(i);if(!v||v.type===0)free.push(i);
 }
 refs.set(0,{type:0,a:free[0]??0,b:65535});
 for(const [i,id] of free.entries())refs.set(id,{type:0,a:free[i+1]??0,b:refs.get(id)?.b??0});
 return refs;
}
function xrefRaw(refs,size,mod){
 const body=new Uint8Array(size*7),view=new DataView(body.buffer);
 for(let id=0;id<size;id++){
  const r=refs.get(id),p=id*7;body[p]=r.type;
  view.setUint32(p+1,r.type===1?mod(r.a):r.a);
  view.setUint16(p+5,r.b);
 }
 return body;
}
async function writePdf(doc,edits){
 let at=0,adjust=0;const pieces=[];
 edits.sort((a,b)=>a.start-b.start);
 for(const e of edits){
  if(e.start<at||e.end>doc.at)throw Error('PDF edits overlap.');
  pieces.push(doc.bytes.subarray(at,e.start),...e.data);at=e.end;adjust+=e.delta;
 }
 const start=doc.at+adjust;
 pieces.push(doc.bytes.subarray(at,doc.at));
 if(!/[\x00\x09\x0a\x0c\x0d\x20]/.test(doc.text[doc.at-1]))throw Error('Unsupported PDF cross-reference separator.');
 const refs=freeEntries(doc);
 let j=0,shift=0;
 // Compute offsets in original position order, independent of object numbering.
 const offsets=[...refs.values()].filter(e=>e.type===1).map(e=>e.a).sort((a,b)=>a-b),mapped=new Map();
 for(const pos of offsets){while(j<edits.length&&edits[j].end<=pos)shift+=edits[j++].delta;mapped.set(pos,pos+shift);}
 const mod=pos=>mapped.get(pos);
 if(doc.form==='table'){
  const rows=[];
  for(let id=0;id<doc.size;id++){
   const ent=refs.get(id),a=ent.type===1?mod(ent.a):ent.a;
   rows.push(formatted(a,10)+' '+formatted(ent.b,5)+' '+(ent.type===1?'n':'f')+' \n');
  }
  pieces.push(A('xref\n0 '+doc.size+'\n'+rows.join('')+'trailer\n'),doc.bytes.subarray(doc.dict.start,doc.dict.end),A('\n'));
 }else{
  const raw=xrefRaw(refs,doc.size,mod),encoded=await deflate(raw);
  const use=encoded.length+22<raw.length,body=use?encoded:raw;
  pieces.push(A(doc.xref.id+' 0 obj\n<< /Type /XRef /Size '+doc.size+' /W [1 4 2] /Length '+body.length+(use?' /Filter /FlateDecode':'')+' '));
  const ignore=new Set(['Type','Size','Length','Filter','DecodeParms','W','Index','DL','F','FFilter','FDecodeParms']);
  for(const [k,{key,node}] of doc.dict.entries)if(!ignore.has(k)){pieces.push(doc.bytes.subarray(key.start,node.end),A(' '));}
  pieces.push(A('>>\nstream\n'),body,A('\nendstream\nendobj\n'));
 }
 pieces.push(A('startxref\n'+start+'\n%%EOF\n'));
 return new Blob(pieces,{type:'application/pdf'});
}
export async function optimizePdf(bytes,{mode='balanced',edge=0}={},progress=()=>{},jpeg=reducePdfJpeg){
 const policy=pdfModes[mode];if(!Object.prototype.hasOwnProperty.call(pdfModes,mode)||!policy||![0,1000,1400,1800,2400,3000].includes(edge))throw Error('Invalid PDF compression settings.');
 progress('Reading and checking the document…');
 const doc=await readPdf(bytes),raw=pageContentIds(doc),edits=[];
 const result={inputSize:bytes.length,outputSize:bytes.length,mode,index:doc.form,images:0,eligibleImages:0,reducedImages:0,compressedStreams:0,skippedImages:0,smaller:false};
 let imagesTried=0,pixels=0;
 for(const obj of doc.objects.values()){
  if(!obj.stream||obj.compressed)continue;
  const d=obj.node;
  if(kindName(get(d,'Subtype'))==='Image'){
   result.images++;
   if(policy.quality===null)continue;
   const size=eligibleImage(obj,doc);
   if(!size){result.skippedImages++;continue;}
   result.eligibleImages++;
   if(++imagesTried>40||(pixels+=size.width*size.height)>130000000){result.skippedImages++;continue;}
   progress('Testing embedded photo '+imagesTried+'…');
   let candidate;
   try{candidate=await jpeg(obj.stream.bytes,size,policy,edge||policy.edge);}catch(e){
    // Browser image decode failures are isolated to the affected image.
    if(!e||!['EncodingError','InvalidStateError','NotSupportedError'].includes(e.name))throw e;
   }
   if(candidate&&candidate.bytes.length<obj.stream.bytes.length&&candidate.w>0&&candidate.h>0){
    edits.push(streamEdit(doc,obj,candidate.bytes,{Width:candidate.w,Height:candidate.h}));result.reducedImages++;
   }else result.skippedImages++;
  }else if(raw.has(obj.id)&&!has(d,'Filter')&&!has(d,'DecodeParms')&&!has(d,'F')&&!has(d,'FFilter')&&!has(d,'FDecodeParms')&&!has(d,'Subtype')&&!has(d,'Type')&&obj.stream.bytes.length>=128){
   progress('Compressing page instructions without changing them…');
   const encoded=await deflate(obj.stream.bytes);
   if(encoded.length+38<obj.stream.bytes.length){
    edits.push(streamEdit(doc,obj,encoded,{},'FlateDecode'));result.compressedStreams++;
   }
  }
 }
 if(!edits.length)return result;
 progress('Rebuilding and checking the compressed PDF…');
 const blob=await writePdf(doc,edits);
 if(blob.size>=bytes.length)return {...result,reducedImages:0,compressedStreams:0};
 const verify=await readPdf(new Uint8Array(await blob.arrayBuffer()));
 if(verify.size!==doc.size||verify.root.id!==doc.root.id||verify.root.gen!==doc.root.gen||verify.objects.size!==doc.objects.size)throw Error('Output verification failed. The original has not been changed.');
 return {...result,outputSize:blob.size,smaller:true,blob};
}
