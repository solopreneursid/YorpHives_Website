// Local format routing; no new processing dependencies or network endpoints.
import {MiB,imageHeader} from './core.mjs';
import {inspectZip} from './safe-zip.mjs';
export const limits=Object.freeze({files:12,each:20*MiB,input:40*MiB,output:48*MiB});
export const formats=Object.freeze({jpg:'JPEG',png:'PNG',webp:'WebP',svg:'SVG',csv:'CSV',json:'JSON',xlsx:'Excel (XLSX)',txt:'Plain text',docx:'Word (DOCX)',pdf:'PDF'});
const mime={jpg:'image/jpeg',png:'image/png',webp:'image/webp',csv:'text/csv',json:'application/json',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf'};
const image=['jpg','png','webp'];
export const routes=Object.freeze(Object.fromEntries(Object.entries({
 jpg:['png','webp','jpg','pdf'],png:['jpg','webp','png','pdf'],webp:['jpg','png','webp','pdf'],
 svg:['png'],csv:['json','xlsx'],json:['csv'],xlsx:['csv','json','pdf'],txt:['docx'],docx:['pdf']
}).map(([k,v])=>[k,Object.freeze(v)])));
export const pairCount=Object.values(routes).reduce((n,v)=>n+v.length,0);
const ext=f=>String(f.name||'').split('.').at(-1).toLowerCase();
export function pairLimit(from,to){
 if(image.includes(from))return to==='pdf'?8*MiB:20*MiB;
 if(from==='xlsx'&&to!=='pdf')return 8*MiB;
 return 2*MiB;
}
export function availableTargets(from,bytes,encoders=['jpg','png','webp']){
 return (routes[from]||[]).filter(to=>bytes<=pairLimit(from,to)&&(!image.includes(to)||encoders.includes(to)));
}
export function noteFor(from,to){
 if((from==='docx'||from==='xlsx')&&to==='pdf')return 'Text/cell content only; printable ASCII. Original layout, charts and styling are not preserved.';
 if(from==='xlsx')return 'First worksheet, cached values only. Formulas are not recalculated; formatting is not preserved.';
 if(from==='csv'&&to==='xlsx')return 'Cells are written as text; formulas are not executed.';
 if(from==='svg')return 'Safe SVG subset only; rasterized to the selected pixel dimensions.';
 if(image.includes(from)&&to==='pdf')return 'One image per PDF; JPEG encoding flattens transparency.';
 if(image.includes(from)&&to==='jpg')return 'JPEG flattens transparency onto white. Size and quality settings apply.';
 if(from===to)return 'Re-encode the image using the selected size and quality settings.';
 return '';
}
export function validBatch(files){
 if(!Array.isArray(files)||!files.length||files.length>limits.files||files.some(f=>!(f instanceof Blob)||!f.size||f.size>limits.each)||files.reduce((n,f)=>n+f.size,0)>limits.input)throw Error('Choose 1–12 nonempty files, up to 20 MB each and 40 MB total.');
}
export async function detectFormat(file){
 if(!(file instanceof Blob)||!file.size||file.size>limits.each)throw Error('File is empty or exceeds 20 MB.');
 const b=new Uint8Array(await file.arrayBuffer());
 const prefix=new TextDecoder('latin1').decode(b.subarray(0,12));
 if(b[0]===137||b[0]===255&&b[1]===216||prefix.startsWith('RIFF')&&prefix.slice(8,12)==='WEBP'){
  const h=imageHeader(b);return {format:({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[h.mime],width:h.width,height:h.height};
 }
 if(prefix.startsWith('%PDF-'))return {format:'pdf'};
 if(b[0]===80&&b[1]===75){
  if(file.size>8*MiB)throw Error('Office documents are limited to 8 MB.');
  const {entries}=inspectZip(b);
  const word=entries.has('word/document.xml'),excel=entries.has('xl/workbook.xml');
  if(!entries.has('[Content_Types].xml')||word===excel||[...entries.keys()].some(p=>/vbaProject\.bin$/i.test(p)))throw Error('Unsupported archive or macro-enabled Office file.');
  return {format:word?'docx':'xlsx'};
 }
 if(file.size>2*MiB)throw Error('Unsupported format or text exceeds 2 MB.');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(b);}catch{throw Error('Unsupported binary format.');}
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw Error('Unsupported binary format.');
 const trimmed=text.trimStart(),name=ext(file);
 if(/^(?:<\?xml\s[^?]*\?>\s*)?<svg(?:\s|>)/i.test(trimmed))return {format:'svg'};
 if(name==='svg')throw Error('Invalid SVG document.');
 if(name==='json'||/^[\[{]/.test(trimmed)){
  try{JSON.parse(text);return {format:'json'};}catch{if(name==='json')throw Error('Invalid JSON document.');}
 }
 if(name==='csv'||file.type==='text/csv'||trimmed.includes(',')&&/\r?\n/.test(trimmed)){
  const {Papa}=await import('./assets/data.mjs');
  const parsed=Papa.parse(text,{delimiter:',',skipEmptyLines:'greedy',preview:3});
  const rows=parsed.data;
  if(!parsed.errors.length&&rows.length&&rows.every(r=>r.length===rows[0].length)&&(name==='csv'||file.type==='text/csv'||rows.length>=2&&rows[0].length>=2))return {format:'csv'};
  if(name==='csv'||file.type==='text/csv')throw Error('Invalid or inconsistent CSV.');
 }
 if(name==='txt'||file.type==='text/plain'||!file.name||!String(file.name).includes('.'))return {format:'txt'};
 throw Error('Unsupported format. Select a supported image, CSV, JSON, TXT, DOCX or XLSX.');
}
export function conversionName(name,to){const stem=String(name||'file').replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,90)||'file';return stem+'.'+to;}
export function needsDocument(from,to){return from==='svg'||from==='xlsx'||from==='docx';}
export async function convertOne(file,from,to,settings={},progress=()=>{},signal){
 const check=()=>{if(signal?.aborted)throw Error('Cancelled.');};check();
 if(!(file instanceof Blob)||!(routes[from]||[]).includes(to)||file.size>pairLimit(from,to))throw Error('Unsupported conversion or file exceeds its format limit.');
 const actual=await detectFormat(file);if(actual.format!==from)throw Error('File type changed. Select the file again.');check();
 let r;
 if(image.includes(from)){
  if(to==='pdf'){r=await (await import('./studio-ops.mjs')).studioOperation([file],{operation:'images-to-pdf'},progress);}
  else {
   const quality=Number(settings.quality??90),maxEdge=Number(settings.maxEdge??6000),target=String(settings.target??'').trim();
   if(!Number.isInteger(quality)||quality<10||quality>100||!Number.isInteger(maxEdge)||maxEdge<64||maxEdge>6000||target&&(!/^\d+$/.test(target)||Number(target)<1||Number(target)>20480))throw Error('Invalid image settings.');
   r=await (await import('./image.mjs')).processImage(file,{format:mime[to],maxEdge,quality:quality/100,target:target?Number(target)*1024:null,resampling:'quality'},progress);
  }
 }else if(from==='svg'){
  r=await (await import('./svg-raster.mjs')).rasterSvg(file,{width:Number(settings.svgWidth??1024),height:Number(settings.svgHeight??1024)});
 }else if(to==='pdf'){
  r=await (await import('./office-pdf.mjs')).officeContentPdf(file,{operation:from+'-content-pdf',signal});
 }else if(from==='xlsx'){
  r=await (await import('./spreadsheet-engine.mjs')).spreadsheet([file],{operation:'xlsx-file-to-'+to,sheet:1});
 }else {
  const op={'csv:json':'csv-json','csv:xlsx':'csv-xlsx','json:csv':'json-csv','txt:docx':'text-docx'}[from+':'+to];
  if(!op)throw Error('Unsupported conversion.');
  r=await (await import('./release-ops.mjs')).releaseOperation(file,{operation:op});
 }
 check();
 if(!(r?.blob instanceof Blob)||!r.blob.size||r.blob.size>40*MiB||r.blob.type!==mime[to])throw Error('Unexpected output format or size.');
 return {...r,filename:conversionName(file.name,to),note:[noteFor(from,to),r.note,r.metTarget===false?'Target size not reached.':''].filter(Boolean).join(' ')};
}
export async function packResults(entries){
 if(!Array.isArray(entries)||!entries.length||entries.length>limits.files)throw Error('No converted files to package.');
 const total=entries.reduce((n,e)=>n+(e.blob?.size||0),0);if(total>limits.output)throw Error('Batch output exceeds 48 MB.');
 const files=Object.create(null);
 for(const [i,e] of entries.entries()){
  if(!(e.blob instanceof Blob)||!e.blob.size||!/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(e.filename))throw Error('Invalid output file.');
  files[String(i+1).padStart(2,'0')+'-'+e.filename]=new Uint8Array(await e.blob.arrayBuffer());
 }
 const {zipSync}=await import('./assets/data.mjs');return {blob:new Blob([zipSync(files,{level:0})],{type:'application/zip'}),filename:'converted-files.zip'};
}
