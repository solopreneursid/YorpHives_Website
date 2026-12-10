// First-party PKWARE ZIP container writer. Compression uses the browser's RFC 1951 codec.
import {crc32,portableArchivePath} from './safe-zip.mjs';
const M=1048576,ENCODER=new TextEncoder();
const MAX_ENTRIES=500,MAX_INPUT=44*M,MAX_ENTRY=20*M,MAX_OUTPUT=48*M;
const UTF8=0x0800,DOS_DATE_1980_01_01=0x21;
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const asEntries=input=>input instanceof Map?[...input.entries()]:Object.entries(input??{});
function source(input){
 const entries=asEntries(input),names=new Set();let total=0;
 if(entries.length<1||entries.length>MAX_ENTRIES)throw Error('Create a ZIP with 1–500 files.');
 for(const [name,bytes] of entries){
  const canonical=portableArchivePath(name);if(/[\uD800-\uDFFF]/u.test(canonical))throw Error('ZIP entry name contains invalid Unicode.');
  if(canonical.endsWith('/'))throw Error('ZIP output accepts regular files only.');
  if(!(bytes instanceof Uint8Array)||bytes.length>MAX_ENTRY)throw Error('ZIP entries must be byte arrays no larger than 20 MB.');
  const normalized=canonical.normalize('NFC').toLowerCase();
  if(names.has(normalized))throw Error('ZIP filenames collide on case-insensitive filesystems.');
  names.add(normalized);total+=bytes.length;if(total>MAX_INPUT)throw Error('ZIP input exceeds 44 MB.');
 }
 for(const name of names)for(let i=name.indexOf('/');i!==-1;i=name.indexOf('/',i+1))if(names.has(name.slice(0,i)))throw Error('ZIP contains a file and folder with the same name.');
 return entries;
}
function write(entries){
 let localLength=0,centralLength=0;
 const plan=entries.map(({name,plain,packed,method})=>{
  const label=ENCODER.encode(name),local=localLength;
  const item={label,plain,packed,method,local,crc:crc32([plain])};
  localLength+=30+label.length+packed.length;centralLength+=46+label.length;
  if(localLength+centralLength+22>MAX_OUTPUT)throw Error('ZIP output exceeds 48 MB.');
  return item;
 });
 const out=new Uint8Array(localLength+centralLength+22),v=view(out);
 const u16=(p,n)=>v.setUint16(p,n,true),u32=(p,n)=>v.setUint32(p,n,true);
 let central=localLength;
 for(const {label,plain,packed,method,local,crc} of plan){
  u32(local,0x04034b50);u16(local+4,20);u16(local+6,UTF8);u16(local+8,method);u16(local+12,DOS_DATE_1980_01_01);
  u32(local+14,crc);u32(local+18,packed.length);u32(local+22,plain.length);u16(local+26,label.length);
  out.set(label,local+30);out.set(packed,local+30+label.length);
  u32(central,0x02014b50);u16(central+4,0x0314);u16(central+6,20);u16(central+8,UTF8);u16(central+10,method);u16(central+14,DOS_DATE_1980_01_01);
  u32(central+16,crc);u32(central+20,packed.length);u32(central+24,plain.length);u16(central+28,label.length);
  u32(central+38,0x81a40000);u32(central+42,local);
  out.set(label,central+46);central+=46+label.length;
 }
 u32(central,0x06054b50);u16(central+8,plan.length);u16(central+10,plan.length);u32(central+12,centralLength);u32(central+16,localLength);
 return out;
}
export function storeZip(entries){return write(source(entries).map(([name,plain])=>({name,plain,packed:plain,method:0})));}

async function smallerDeflate(plain){
 if(plain.length<64||typeof CompressionStream!=='function')return null;
 let codec;try{codec=new CompressionStream('deflate-raw');}catch{return null;}
 const r=new Blob([plain]).stream().pipeThrough(codec).getReader(),parts=[];let written=0;
 try{
  while(true){
   const {value,done}=await r.read();if(done)break;
   written+=value.byteLength;
   if(written>=plain.length){await r.cancel();return null;}
   parts.push(value);
  }
 }finally{r.releaseLock();}
 // Keep high-ratio files stored so they can be reopened under the existing reader's expansion guard.
 if(!written||plain.length/written>=950)return null;
 const out=new Uint8Array(written);let offset=0;
 for(const part of parts){out.set(part,offset);offset+=part.length;}
 return out;
}

export async function makeZip(entries,{compress=true}={}){
 if(!compress)return storeZip(entries);
 const items=source(entries),planned=[];
 for(const [name,plain] of items){
  const packed=await smallerDeflate(plain);
  planned.push({name,plain,packed:packed??plain,method:packed?8:0});
 }
 return write(planned);
}
