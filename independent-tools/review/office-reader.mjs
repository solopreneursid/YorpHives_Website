// Adapted first-party source 2680e59fa93e70fb22c8633413a9970ee258bb87; cached values only, bounded ZIP reader.
import { inspectZip, readZipText } from './safe-zip.mjs';

const MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const DRAW='http://schemas.openxmlformats.org/drawingml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const STRICT_REL='http://purl.oclc.org/ooxml/officeDocument/relationships';
const xmlEscape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const descendants = (node, local) => Array.from(node.getElementsByTagNameNS('*',local));
function xml(source) {
  if(typeof DOMParser==='undefined')throw new Error('This operation needs a modern browser.');
  const doc=new DOMParser().parseFromString(source,'application/xml');
  if(doc.doctype||doc.getElementsByTagName('parsererror').length||doc.getElementsByTagNameNS('*','parsererror').length)throw new Error('A document component is not valid XML.');
  return doc;
}
function relationId(node){return node.getAttributeNS(REL,'id')||node.getAttributeNS(STRICT_REL,'id')||node.getAttribute('r:id');}
function relationships(document,base,{typed=false}={}){
  const map=new Map();
  for(const item of descendants(document,'Relationship')){
    if(item.getAttribute('TargetMode')==='External')continue;
    const id=item.getAttribute('Id'),target=item.getAttribute('Target');if(!id||!target)continue;
    let url;try{url=new URL(target,`https://local.invalid/${base}`)}catch{continue}
    const prefix=base.startsWith('xl/')?'/xl/':'/ppt/';if(url.origin!=='https://local.invalid'||!url.pathname.startsWith(prefix))continue;
    if(map.has(id))throw Error('Duplicate document relationship ID.');let path;try{path=decodeURIComponent(url.pathname.slice(1));}catch{throw Error('Invalid document relationship path.');}if(path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('Invalid document relationship path.');map.set(id,typed?{path,type:item.getAttribute('Type')}:path);
  }return map;
}
// A workbook's tab order is defined by <sheets>, not by the names of the
// components in its ZIP. Use internal worksheet relationships only.
export async function worksheetTabs(archive){
  const workbook=xml(await readZipText(archive,'xl/workbook.xml',2_000_000));
  const rels=xml(await readZipText(archive,'xl/_rels/workbook.xml.rels',2_000_000));
  const map=relationships(rels,'xl/workbook.xml',{typed:true});
  const tabs=[],targets=new Set(),sheets=descendants(workbook,'sheet');
  if(sheets.length>100)throw Error('The workbook has too many sheet tabs.');
  const isType=(type,kind)=>type===REL+'/'+kind||type===STRICT_REL+'/'+kind;
  for(const [i,sheet] of sheets.entries()){
    const ref=map.get(relationId(sheet));
    if(!ref)throw Error('Could not find a workbook sheet.');
    if(isType(ref.type,'chartsheet'))continue;
    if(!isType(ref.type,'worksheet')||!archive.entries.has(ref.path)||targets.has(ref.path))throw Error('Invalid or unsupported worksheet relationship.');
    targets.add(ref.path);
    tabs.push({name:sheet.getAttribute('name')||`Sheet ${i+1}`,path:ref.path});
    if(tabs.length>10)throw Error('Choose a workbook containing 1–10 standard worksheets.');
  }
  if(!tabs.length)throw Error('Choose a workbook containing 1–10 standard worksheets.');
  return tabs;
}
function colName(index){let s='';for(let n=index+1;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function colIndex(ref){const m=/^([A-Za-z]{1,3})[1-9]\d*$/.exec(ref||'');if(!m)return null;let n=0;for(const c of m[1].toUpperCase())n=n*26+c.charCodeAt(0)-64;return n-1;}
const cleanCell = s => {s=String(s);if(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/u.test(s))throw new Error('The input contains characters not supported in an Excel workbook.');return s;};

async function workbookParts(bytes,sheetNumber){
  const archive=inspectZip(bytes),book=xml(await readZipText(archive,'xl/workbook.xml',2_000_000)),rels=xml(await readZipText(archive,'xl/_rels/workbook.xml.rels',2_000_000));
  const sheets=descendants(book,'sheet'),index=Number(sheetNumber);
  if(!Number.isInteger(index)||index<1||index>sheets.length)throw new Error(`Choose a sheet number from 1 to ${sheets.length}.`);
  const sheet=sheets[index-1],name=sheet.getAttribute('name')||`Sheet ${index}`,target=relationships(rels,'xl/workbook.xml').get(relationId(sheet));
  if(!target)throw new Error('Could not find the selected worksheet.');
  let shared=[];
  if(archive.entries.has('xl/sharedStrings.xml')){
    const strings=xml(await readZipText(archive,'xl/sharedStrings.xml',12_000_000));shared=descendants(strings,'si').map(item=>descendants(item,'t').map(t=>t.textContent).join(''));
    if(shared.length>200000)throw new Error('The spreadsheet has too many shared strings.');
  }
  const document=xml(await readZipText(archive,target,12_000_000));return {document,shared,name,count:sheets.length};
}
function cellValue(cell,shared){
  const type=cell.getAttribute('t')||'n',value=descendants(cell,'v')[0]?.textContent??'';
  if(type==='s'){const n=Number(value);if(!/^\d+$/.test(value)||!Number.isSafeInteger(n)||n>=shared.length)throw new Error('The spreadsheet contains an invalid shared string.');return shared[n];}
  if(type==='inlineStr')return descendants(cell,'t').map(t=>t.textContent).join('');
  if(type==='b'){if(value!=='0'&&value!=='1')throw Error('Invalid boolean worksheet value.');return value==='1';}
  if(type==='e'||type==='str'||type==='d')return value;
  if(type==='n'){if(value==='')return '';const n=Number(value);return Number.isFinite(n)&&(!Number.isInteger(n)||Number.isSafeInteger(n))?n:value;}
  throw new Error('The spreadsheet uses an unsupported cell type.');
}
export async function readXlsx(bytes,sheetNumber=1){
  const {document,shared,name,count}=await workbookParts(bytes,sheetNumber);const rows=[];let previous=0,cellsTotal=0,expandedChars=0,maxWidth=0;
  for(const row of descendants(document,'row')){
    const number=row.hasAttribute('r')?Number(row.getAttribute('r')):previous+1;
    if(!Number.isInteger(number)||number<1||number>10000||number<=previous)throw new Error('The worksheet exceeds the supported 10,000 rows or has invalid row order.');
    while(rows.length<number)rows.push([]);const output=rows[number-1];let previousCol=-1;
    for(const cell of descendants(row,'c')){
      const col=cell.hasAttribute('r')?colIndex(cell.getAttribute('r')):previousCol+1;
      if(col===null||col<0||col>=200||col<=previousCol)throw new Error('The worksheet exceeds 200 columns or has invalid cell order.');
      while(output.length<=col)output.push('');const value=cellValue(cell,shared);expandedChars+=String(value).length;if(expandedChars>4*1048576)throw Error('Expanded worksheet text exceeds 4 MB.');output[col]=value;previousCol=col;maxWidth=Math.max(maxWidth,col+1);if(number*maxWidth>500000)throw Error('Worksheet output exceeds 500,000 rectangular cells.');
      if(++cellsTotal>200000)throw new Error('The worksheet contains too many cells.');
    }
    if(number*maxWidth>500000)throw Error('Worksheet output exceeds 500,000 rectangular cells.');previous=number;
  }
  return {rows,name,count};
}
function csvEscape(value,protect){
  let s=String(value??'');if(protect&&typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;
  return /[",\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;
}
const EXPORT_LIMIT=10*1048576;
function boundedRows(rows){if(!Array.isArray(rows)||rows.length>10000||rows.some(r=>!Array.isArray(r)||r.length>200))throw Error('Worksheet export exceeds row or column limits.');const width=rows.reduce((n,row)=>Math.max(n,row.length),0);if(rows.length*width>500000)throw Error('Worksheet output exceeds 500,000 rectangular cells.');return width;}
const encoder=new TextEncoder();
function addLine(parts,line,budget){budget.size+=encoder.encode(line).byteLength+2;if(budget.size>EXPORT_LIMIT)throw Error('Export exceeds 10 MB.');parts.push(line);}
export function rowsToCsv(rows,protect=true){const width=boundedRows(rows),parts=[],budget={size:0};for(const row of rows){let rowSize=0;const cells=[];for(let i=0;i<width;i++){const raw=String(row[i]??'');if(raw.length>EXPORT_LIMIT||budget.size+rowSize+raw.length>EXPORT_LIMIT)throw Error('Export exceeds 10 MB.');const cell=csvEscape(row[i]??'',protect);rowSize+=cell.length+1;if(budget.size+rowSize>EXPORT_LIMIT)throw Error('Export exceeds 10 MB.');cells.push(cell);}addLine(parts,cells.join(','),budget);}return parts.join('\r\n');}
export function rowsToJson(rows,{trimHeaders=true}={}){
 boundedRows(rows);if(!rows.length)throw Error('The worksheet is empty.');
 const headers=rows[0].map(value=>trimHeaders?String(value).trim():String(value));if(!headers.length||headers.some(x=>!x.trim())||new Set(headers).size!==headers.length)throw Error('The first row must contain unique, non-empty column names.');
 const headerLength=headers.reduce((n,h)=>n+JSON.stringify(h).length+5,0);if(headerLength*Math.max(0,rows.length-1)>EXPORT_LIMIT)throw Error('Repeated JSON column names exceed 10 MB export budget.');
 if(rows.length===1)return '[]';const parts=['['],budget={size:2};
 for(let i=1;i<rows.length;i++){const row=rows[i];if(row.length>headers.length)throw Error(`Row ${i+1} has more cells than the header.`);const obj=Object.create(null);let estimate=headerLength;for(let j=0;j<headers.length;j++){const value=row[j]??'';estimate+=String(value).length;if(budget.size+estimate>EXPORT_LIMIT)throw Error('Export exceeds 10 MB.');obj[headers[j]]=value;}const line=JSON.stringify(obj,null,2).split('\n').map(x=>'  '+x).join('\n')+(i<rows.length-1?',':'');addLine(parts,line,budget);}
 parts.push(']');return parts.join('\n');
}
export async function extractPptxText(bytes){
  const archive=inspectZip(bytes),presentation=xml(await readZipText(archive,'ppt/presentation.xml',2_000_000)),rels=xml(await readZipText(archive,'ppt/_rels/presentation.xml.rels',2_000_000));
  const map=relationships(rels,'ppt/presentation.xml'),slides=descendants(presentation,'sldId');if(!slides.length||slides.length>500)throw new Error('The presentation has no slides or exceeds 500 slides.');
  const output=[];let expandedChars=0;const seenTargets=new Set();
  for(let i=0;i<slides.length;i++){
    const target=map.get(relationId(slides[i]));if(!target||!/^ppt\/slides\/[^/]+\.xml$/i.test(target))throw new Error('Could not find a slide in this presentation.');
    if(seenTargets.has(target))throw Error('Duplicate slide reference.');seenTargets.add(target);const document=xml(await readZipText(archive,target,8_000_000));
    const paragraphs=Array.from(document.getElementsByTagNameNS(DRAW,'p')).map(p=>Array.from(p.getElementsByTagNameNS(DRAW,'t')).map(t=>t.textContent).join('')).filter(Boolean);
    expandedChars+=paragraphs.reduce((n,p)=>n+p.length+1,0);if(expandedChars>4*1048576)throw Error('Expanded presentation text exceeds 4 MB.');output.push(`Slide ${i+1}\n${paragraphs.join('\n')||'(No extractable text)'}`);
  }
  return {text:output.join('\n\n'),slides:slides.length};
}
