// Bounded archive conversion. No filesystem extraction, no symlink materialization.
import {inspectZip,readZipEntry,portableArchivePath} from './safe-zip.mjs';
const MAX=32*1048576,ENTRY=12*1048576,COUNT=500,decoder=new TextDecoder('utf-8',{fatal:true}),encoder=new TextEncoder();
const ascii=(b)=>decoder.decode(b).replace(/\0.*$/s,'');
function path(s){if(s.length>240||s.endsWith('/'))throw Error('Unsafe archive entry name.');return portableArchivePath(s);}
function octal(b){const s=ascii(b).trim();if(!/^[0-7]+$/.test(s))throw Error('Invalid TAR number.');const n=parseInt(s,8);if(!Number.isSafeInteger(n))throw Error('TAR number too large.');return n;}
function headerSum(b){let n=0;for(let i=0;i<512;i++)n+=i>=148&&i<156?32:b[i];return n;}
export function tarEntries(bytes){
 if(bytes.length<1024||bytes.length>MAX||bytes.length%512)throw Error('Invalid or oversized TAR.');
 const entries=new Map(),seen=new Set();let total=0,headers=0;
 for(let p=0;p+512<=bytes.length;){
  const h=bytes.subarray(p,p+512);
  if(h.every(x=>!x)){if(p+1024>bytes.length||!bytes.subarray(p).every(x=>!x))throw Error('Invalid TAR end marker.');return entries;}
  if(ascii(h.subarray(257,263))!=='ustar'||octal(h.subarray(148,156))!==headerSum(h))throw Error('Unsupported or damaged USTAR header.');
  const type=h[156],name=ascii(h.subarray(0,100)),prefix=ascii(h.subarray(345,500)),full=(prefix?prefix+'/':'')+name,n=octal(h.subarray(124,136));
  if(![0,48,53].includes(type))throw Error('TAR links, extended headers and special entries are not supported.');
  const safe=path(type===53?full.replace(/\/$/,''):full);
  if(++headers>1000||n>ENTRY||p+512+Math.ceil(n/512)*512>bytes.length||seen.has(safe))throw Error('Invalid or oversized TAR entry.');
  seen.add(safe);if(type!==53){total+=n;if(total>MAX||entries.size>=COUNT)throw Error('Archive expansion limit.');entries.set(safe,bytes.subarray(p+512,p+512+n));}
  else if(n)throw Error('Invalid TAR directory.');
  p+=512+Math.ceil(n/512)*512;
 }
 throw Error('Missing TAR end marker.');
}
function writeTar(entries){
 const parts=[];let total=1024;
 for(const [name,data] of entries){
  path(name);const raw=encoder.encode(name);if(raw.length>100)throw Error('TAR output supports entry names up to 100 UTF-8 bytes.');
  const h=new Uint8Array(512),put=(offset,s)=>h.set(encoder.encode(s),offset),num=(offset,n,width)=>put(offset,n.toString(8).padStart(width-1,'0')+'\0');
  h.set(raw);num(100,420,8);num(108,0,8);num(116,0,8);num(124,data.length,12);num(136,0,12);h.fill(32,148,156);h[156]=48;put(257,'ustar\0');put(263,'00');put(148,headerSum(h).toString(8).padStart(6,'0')+'\0 ');
  const pad=(512-data.length%512)%512;total+=512+data.length+pad;if(total>MAX)throw Error('TAR output exceeds 32 MB.');parts.push(h,data,new Uint8Array(pad));
 }
 return new Blob([...parts,new Uint8Array(1024)],{type:'application/x-tar'});
}
async function stream(blob,mode){
 const transform=mode==='compress'?new CompressionStream('gzip'):new DecompressionStream('gzip');
 const reader=blob.stream().pipeThrough(transform).getReader(),parts=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX){await reader.cancel();throw Error('GZIP output exceeds 32 MB.');}parts.push(value);}}finally{reader.releaseLock();}
 return new Blob(parts,{type:mode==='compress'?'application/gzip':'application/x-tar'});
}
export async function archiveConvert(file,from,to){
 if(!(file instanceof Blob)||!file.size||file.size>MAX||!['zip','tar','tgz'].includes(from)||!['zip','tar','tgz'].includes(to)||from===to)throw Error('Choose a supported archive conversion within 32 MB.');
 let entries,tar;
 if(from==='zip'){
  const a=inspectZip(await file.arrayBuffer());entries=new Map();let expanded=0;
  for(const [name,e] of a.entries){if(name.endsWith('/'))continue;path(name);if(entries.size>=COUNT)throw Error('Archive entry count exceeds 500.');const data=await readZipEntry(a,name,ENTRY);expanded+=data.byteLength;if(expanded>MAX)throw Error('Archive expansion exceeds 32 MB.');entries.set(name,data);}
 }else{
  tar=from==='tgz'?await stream(file,'decompress'):file;
  entries=tarEntries(new Uint8Array(await tar.arrayBuffer()));
 }
 if(!entries.size)throw Error('Archive has no regular files.');const portable=new Set();for(const name of entries.keys()){const key=name.normalize('NFC').toLowerCase();if(portable.has(key))throw Error('Archive filenames collide on case-insensitive filesystems.');portable.add(key);}for(const key of portable){const parts=key.split('/');for(let i=1;i<parts.length;i++)if(portable.has(parts.slice(0,i).join('/')))throw Error('Archive contains a conflicting file and directory path.');}
 const note='Regular file contents preserved; directory-only entries and original filesystem metadata are not retained. No files extracted to disk.';
 if(to==='zip'){const {zipSync}=await import('./assets/data.mjs');const bytes=zipSync(Object.fromEntries(entries),{level:3});if(bytes.byteLength>MAX)throw Error('ZIP output exceeds 32 MB.');return {blob:new Blob([bytes],{type:'application/zip'}),note};}
 tar=writeTar(entries);return {blob:to==='tgz'?await stream(tar,'compress'):tar,note};
}
