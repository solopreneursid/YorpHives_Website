import {inspectZip} from './safe-zip.mjs';
import {parseCsv} from './csv-clean-core.mjs';
import {rowsToJson} from './office-reader.mjs';
import {MiB} from './core.mjs';
import {writeTextWorkbook} from './xlsx-writer.mjs';
export async function releaseOperation(file,{operation}){
 if(!(file instanceof Blob)||file.size<1||file.size>8*MiB)throw Error('Choose a file up to 8 MB.');
 if(operation==='sha256'){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  return result(new Blob([Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')+'\n'],{type:'text/plain'}),'sha256.txt',file);
 }
 const {zipSync,Papa}=await import('./assets/data.mjs');
 if(operation==='zip'){
  let name=(file.name||'file').replace(/[^a-zA-Z0-9_.-]/g,'_').replace(/^\.+|\.+$/g,'').slice(0,180)||'file';if(/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)||['__proto__','constructor','prototype'].includes(name))name='file-'+name;
  return result(new Blob([zipSync({[name]:new Uint8Array(await file.arrayBuffer())},{level:6})],{type:'application/zip'}),'archive.zip',file);
 }
 if(operation==='zip-inspect'){
  const archive=inspectZip(await file.arrayBuffer());if(archive.entries.size>500)throw Error('Archive has too many entries.');const entries=[...archive.entries.values()].map(f=>({name:f.name,uncompressedBytes:f.uncompressed,compressedBytes:f.compressed}));const total=entries.reduce((n,f)=>n+f.uncompressedBytes,0);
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
  const rows=csvRows(text,Papa);if(rows.some(r=>r.length!==rows[0].length))throw Error('CSV rows must have consistent columns.');
  return result(new Blob([rowsToJson(rows,{trimHeaders:false})],{type:'application/json'}),'converted.json',file);
 }
 if(operation==='csv-xlsx'){
  const rows=csvRows(text,Papa);
  return result(new Blob([writeTextWorkbook(rows,zipSync)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'converted.xlsx',file);
 }
 if(operation==='text-docx'){
  const {Document,Packer,Paragraph}=await import('./assets/office.mjs');
  const lines=text.split(/\r?\n/);if(lines.length>10000)throw Error('Too many lines.');
  const doc=new Document({sections:[{children:lines.map(t=>new Paragraph({text:t}))}]});
  return result(await Packer.toBlob(doc),'converted.docx',file);
 }
 throw Error('Unknown operation.');
}
function csvRows(text,Papa){const sample=Papa.parse(text.slice(0,32768),{preview:10,skipEmptyLines:'greedy'}),delimiter=[',','\t',';','|','\x1e','\x1f'].includes(sample.meta.delimiter)?sample.meta.delimiter:',';const rows=parseCsv(text,delimiter).filter(r=>r.some(v=>v.trim()));if(!rows.length||rows.length>10000||rows.some(r=>r.length>100))throw Error('CSV exceeds row or column limit, or is empty.');return rows;}
function result(blob,filename,file){if(blob.size>20*MiB)throw Error('Output exceeds 20 MB.');return {blob,filename,inputBytes:file.size};}
