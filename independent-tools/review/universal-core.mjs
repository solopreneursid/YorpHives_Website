import {storeZip} from './zip-write.mjs';
import {parseCsv,detectCsvDelimiter} from './csv-clean-core.mjs';
// Local format routing; no new processing dependencies or network endpoints.
import {MiB,staticImageHeader} from './core.mjs';
import {inspectZip} from './safe-zip.mjs';
import {advancedFormats,advancedRoutes,detectAdvanced,advancedConvert} from './universal-extension.mjs';
export const limits=Object.freeze({files:12,each:20*MiB,input:40*MiB,output:48*MiB});
export const formats=Object.freeze({jpg:'JPEG',png:'PNG',webp:'WebP',svg:'SVG',csv:'CSV',json:'JSON',xlsx:'Excel (XLSX)',txt:'Plain text',docx:'Word (DOCX)',pdf:'PDF',wav:'WAV audio',zip:'ZIP',tar:'TAR',tgz:'TAR.GZ',...advancedFormats});
const mime={txt:'text/plain',jpg:'image/jpeg',png:'image/png',webp:'image/webp',csv:'text/csv',json:'application/json',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf',zip:'application/zip',tar:'application/x-tar',tgz:'application/gzip',avif:'image/avif',wav:'audio/wav',mp3:'audio/mpeg',flac:'audio/flac',aac:'audio/aac',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',mkv:'video/x-matroska'};
const image=['jpg','png','webp'];
const basicRoutes={
 jpg:['png','webp','jpg','pdf'],png:['jpg','webp','png','pdf'],webp:['jpg','png','webp','pdf'],
 svg:['png'],csv:['json','xlsx'],json:['csv'],xlsx:['csv','json','pdf'],txt:['docx'],docx:['pdf'],zip:['tar','tgz'],tar:['zip','tgz'],tgz:['zip','tar']};
export const routes=Object.freeze(Object.fromEntries([...new Set([...Object.keys(basicRoutes),...Object.keys(advancedRoutes)])].map(k=>[k,Object.freeze([...(basicRoutes[k]||[]),...(advancedRoutes[k]||[])])])));
export const pairCount=Object.values(routes).reduce((n,v)=>n+v.length,0);
const ext=f=>String(f.name||'').split('.').at(-1).toLowerCase();
export function pairLimit(from,to){
 if(['zip','tar','tgz'].includes(from))return 12*MiB;
 if(from==='pdf')return 12*MiB;
 if(['heic','avif','wav','mp3','flac','aac','mp4','mov','webm','mkv'].includes(from))return 8*MiB;
 if(image.includes(from))return to==='pdf'?8*MiB:20*MiB;
 if(from==='xlsx'&&to!=='pdf')return 8*MiB;
 return 2*MiB;
}
export function availableTargets(from,bytes,encoders=['jpg','png','webp']){
 return (routes[from]||[]).filter(to=>bytes<=pairLimit(from,to)&&(!image.includes(to)||encoders.includes(to)));
}
export function noteFor(from,to){
 if(['wav','mp3','flac','aac','mp4','mov','webm','mkv'].includes(from))return 'Internal qualification only: clips up to 30 seconds; video up to 1080p/30 fps. Metadata is not retained.';
 if(from==='pdf')return to==='txt'?'Digital text only; scanned pages need OCR.':'ZIP containing a PNG for each page.';
 if(to==='avif')return 'Local qualification only; maximum edge 2000 pixels and output limited to 4 megapixels.';
 if(from==='avif')return 'Local qualification only; static AVIF decoding depends on browser support.';
 if(from==='heic')return 'Local qualification only; verify orientation.';
 if(['zip','tar','tgz'].includes(from))return 'Regular files only; original filesystem metadata is not retained.';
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
  const h=staticImageHeader(b);return {format:({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[h.mime],width:h.width,height:h.height};
 }
 if(prefix.startsWith('%PDF-'))return {format:'pdf'};
 const advanced=await detectAdvanced(file,b);if(advanced)return advanced;
 if(prefix.startsWith('RIFF')&&prefix.slice(8,12)==='WAVE')return {format:'wav'};
 if(b[0]===31&&b[1]===139){if(!/\.(tgz|tar\.gz)$/i.test(file.name||''))throw Error('Only GZIP-compressed TAR archives (.tar.gz or .tgz) are supported.');return {format:'tgz'};}
 if(b.length>=512&&String.fromCharCode(...b.subarray(257,262))==='ustar')return {format:'tar'};
 if(b[0]===80&&b[1]===75){
  const {entries}=inspectZip(b);
  if(!entries.has('[Content_Types].xml'))return {format:'zip'};
  if(file.size>8*MiB)throw Error('Office documents are limited to 8 MB.');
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
 const namedCsv=name==='csv'||name==='tsv'||file.type==='text/csv'||file.type==='text/tab-separated-values';
 if(namedCsv||trimmed.includes(',')&&/\r?\n/.test(trimmed)){
  let rows=[];
  try{rows=parseCsv(text,detectCsvDelimiter(text)).filter(r=>r.some(v=>v.trim()));}catch{}
  if(rows.length&&rows.every(r=>r.length===rows[0].length)&&(namedCsv||rows.length>=2&&rows[0].length>=2))return {format:'csv'};
  if(namedCsv)throw Error('Invalid or inconsistent CSV.');
 }
 if(name==='txt'||file.type==='text/plain'||!file.name||!String(file.name).includes('.'))return {format:'txt'};
 throw Error('Unsupported format. Select a supported image, CSV, JSON, TXT, DOCX or XLSX.');
}
export function conversionName(name,to){const stem=String(name||'file').replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,90)||'file';return stem+'.'+(to==='tgz'?'tar.gz':to);}
export function needsDocument(from,to){return (image.includes(from)&&to==='webp')||from==='svg'||from==='xlsx'||from==='docx'||(advancedRoutes[from]||[]).includes(to);}
export async function convertOne(file,from,to,settings={},progress=()=>{},signal){
 const check=()=>{if(signal?.aborted)throw Error('Cancelled.');};check();
 if(!(file instanceof Blob)||!(routes[from]||[]).includes(to)||file.size>pairLimit(from,to))throw Error('Unsupported conversion or file exceeds its format limit.');
 const actual=await detectFormat(file);if(actual.format!==from)throw Error('File type changed. Select the file again.');check();
 let r;
 if((advancedRoutes[from]||[]).includes(to)){r=await advancedConvert(file,from,to,settings,progress,signal);}
 else if(['zip','tar','tgz'].includes(from)){r=await (await import('./archive-convert.mjs')).archiveConvert(file,from,to);}
 else if(image.includes(from)){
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
 if(!(r?.blob instanceof Blob)||!r.blob.size||r.blob.size>40*MiB||r.blob.type!==mime[to])throw Error(`Unexpected output for ${from} to ${to}: expected ${mime[to]}, received ${r?.blob?.type || 'unknown'} (${r?.blob?.size ?? 0} bytes).`);
 return {...r,filename:conversionName(file.name,to),note:[noteFor(from,to),r.note,r.metTarget===false?'Target size not reached.':''].filter(Boolean).join(' ')};
}
export async function packResults(entries){
 if(!Array.isArray(entries)||!entries.length||entries.length>limits.files)throw Error('No converted files to package.');
 const total=entries.reduce((n,e)=>n+(e.blob?.size||0),0);if(total>limits.output)throw Error('Batch output exceeds 48 MB.');
 const files=Object.create(null);
 for(const [i,e] of entries.entries()){
  if(!(e.blob instanceof Blob)||!e.blob.size||!/^[a-zA-Z0-9_-]+\.(?:[a-z0-9]+|tar\.gz)$/.test(e.filename))throw Error('Invalid output file.');
  files[String(i+1).padStart(2,'0')+'-'+e.filename]=new Uint8Array(await e.blob.arrayBuffer());
 }
 return {blob:new Blob([storeZip(files)],{type:'application/zip'}),filename:'converted-files.zip'};
}
