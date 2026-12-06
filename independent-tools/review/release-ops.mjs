import {MiB} from './core.mjs';
import {writeTextWorkbook} from './xlsx-writer.mjs';
export async function releaseOperation(file,{operation}){
 if(!(file instanceof Blob)||file.size<1||file.size>8*MiB)throw Error('Choose a file up to 8 MB.');
 if(operation==='sha256'){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  return result(new Blob([Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')+'\n'],{type:'text/plain'}),'sha256.txt',file);
 }
 const {Papa,zipSync,unzipSync}=await import('./assets/data.mjs');
 if(operation==='zip'){
  const name=(file.name||'file').replace(/[^a-zA-Z0-9_.-]/g,'_').replace(/^\.+/,'')||'file';
  return result(new Blob([zipSync({[name]:new Uint8Array(await file.arrayBuffer())},{level:6})],{type:'application/zip'}),'archive.zip',file);
 }
 if(operation==='zip-inspect'){
  const entries=[];let total=0;
  unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{if(entries.length>=500)throw Error('Archive has too many entries.');total+=f.originalSize;entries.push({name:f.name,uncompressedBytes:f.originalSize,compressedBytes:f.size});return false;}});
  return result(new Blob([JSON.stringify({entries,totalUncompressedBytes:total},null,2)],{type:'application/json'}),'archive-inventory.json',file);
 }
 if(file.size>2*MiB)throw Error('Text inputs are limited to 2 MB.');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 if(['json-csv','json-format','url-decode'].includes(operation)){
  const m=await import('./data-adapted.mjs');
  const out=operation==='json-csv'?m.convertJsonToCsv(text):operation==='json-format'?m.formatJson(text):m.decodeUrl(text);
  return result(new Blob([out],{type:operation==='json-csv'?'text/csv':operation==='json-format'?'application/json':'text/plain'}),operation==='json-csv'?'converted.csv':operation==='json-format'?'formatted.json':'decoded.txt',file);
 }
 if(operation==='csv-json'){
  const p=Papa.parse(text,{header:true,skipEmptyLines:'greedy'});if(p.errors.length||Object.keys(p.meta.renamedHeaders||{}).length)throw Error('Malformed CSV or duplicate headers.');
  if(p.data.length>10000||p.meta.fields.length>100)throw Error('CSV exceeds row or column limit.');
  return result(new Blob([JSON.stringify(p.data,null,2)],{type:'application/json'}),'converted.json',file);
 }
 if(operation==='csv-xlsx'){
  const p=Papa.parse(text,{skipEmptyLines:'greedy'});if(p.errors.length)throw Error('Invalid CSV.');
  return result(new Blob([writeTextWorkbook(p.data,zipSync)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'converted.xlsx',file);
 }
 if(operation==='text-docx'){
  const {Document,Packer,Paragraph}=await import('./assets/office.mjs');
  const lines=text.split(/\r?\n/);if(lines.length>10000)throw Error('Too many lines.');
  const doc=new Document({sections:[{children:lines.map(t=>new Paragraph({text:t}))}]});
  return result(await Packer.toBlob(doc),'converted.docx',file);
 }
 throw Error('Unknown operation.');
}
function result(blob,filename,file){if(blob.size>20*MiB)throw Error('Output exceeds 20 MB.');return {blob,filename,inputBytes:file.size};}
