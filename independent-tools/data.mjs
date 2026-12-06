import {MiB} from './core.mjs';
export async function dataProcess(file,{operation,schema=''}){
 if(!(file instanceof Blob)||file.size<1||file.size>8*MiB)throw Error('Choose a file up to 8 MB.');
 if(operation==='sha256'){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  return {blob:new Blob([Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')+'\n'],{type:'text/plain'}),filename:'sha256.txt',inputBytes:file.size};
 }
 const {Papa,Ajv,zipSync,unzipSync}=await import('./assets/data.mjs');
 if(operation==='zip'){
  const name=(file.name||'file').replace(/[^a-zA-Z0-9_.-]/g,'_').replace(/^\.+/,'')||'file';
  const bytes=zipSync({[name]:new Uint8Array(await file.arrayBuffer())},{level:6});
  return {blob:new Blob([bytes],{type:'application/zip'}),filename:'archive.zip',inputBytes:file.size};
 }
 if(operation==='zip-inspect'){
  const bytes=new Uint8Array(await file.arrayBuffer());
  const entries=[];let total=0;
  unzipSync(bytes,{filter:f=>{if(entries.length>=500)throw Error('Archive has too many entries.');total+=f.originalSize;entries.push({name:f.name,uncompressedBytes:f.originalSize,compressedBytes:f.size});return false;}});
  return {blob:new Blob([JSON.stringify({entries,totalUncompressedBytes:total},null,2)],{type:'application/json'}),filename:'archive-inventory.json',inputBytes:file.size};
 }
 const text=await file.text();let out,filename;
 if(operation==='csv-json'){
  const parsed=Papa.parse(text,{header:true,skipEmptyLines:'greedy'});
  if(parsed.errors.length||parsed.meta.renamedHeaders&&Object.keys(parsed.meta.renamedHeaders).length)throw Error('Malformed CSV or duplicate headers.');
  out=JSON.stringify(parsed.data,null,2);filename='converted.json';
 }else if(operation==='json-validate'){
  if(schema.length>65536)throw Error('Schema too large.');
  // Ajv compiles schemas using Function; only run in a separate qualification worker with a specific CSP.
  const ajv=new Ajv({allErrors:false,strict:true});
  const valid=ajv.validate(JSON.parse(schema),JSON.parse(text));
  out=JSON.stringify({valid,errors:ajv.errors},null,2);filename='validation.json';
 }else throw Error('Unsupported data operation.');
 return {blob:new Blob([out],{type:'application/json'}),filename,inputBytes:file.size};
}
