import {MiB} from './core.mjs';
import {PDFDocument,StandardFonts,rgb} from './vendor/pdf-lib.mjs';
// A text-content report, not a layout-preserving Word/Excel renderer.
export async function officeContentPdf(file,{operation,signal}={}){
 if(!(file instanceof Blob)||file.size<1||file.size>2*MiB)throw Error('Choose a DOCX or XLSX up to 2 MB.');
 if(!['docx-content-pdf','xlsx-content-pdf'].includes(operation))throw Error('Invalid Office operation.');
 const check=()=>{if(signal?.aborted)throw Error('Cancelled.');};
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes[0]!==80||bytes[1]!==75)throw Error('Not a supported Office ZIP file.');
 const {unzipSync}=await import('./assets/data.mjs');
 let expanded=0,count=0;
 const contents=unzipSync(bytes,{filter:f=>{
  if(++count>400||f.originalSize>8*MiB||(expanded+=f.originalSize)>20*MiB)throw Error('Office archive exceeds safe expansion limits.');
  if(f.name.split('/').some(p=>p==='..')||f.name.startsWith('/')||f.name.includes('\\'))throw Error('Unsafe Office archive path.');
  return f.name.endsWith('.xml');
 }});
 const parse=name=>{
  const raw=contents[name];if(!raw)throw Error('Missing '+name);
  const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML declarations are unsupported.');
  const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid Office XML.');
  return doc;
 };
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const nodes=(el,tag)=>Array.from(el.getElementsByTagNameNS('*',tag));
 let lines=[];
 if(operation==='docx-content-pdf'){
  const d=parse('word/document.xml');
  for(const p of Array.from(d.getElementsByTagNameNS(ns,'p'))){
   lines.push(Array.from(p.getElementsByTagNameNS(ns,'t'),t=>t.textContent).join(''));
   if(lines.length>4000)throw Error('Too many paragraphs.');
  }
 }else{
  const paths=Object.keys(contents).filter(x=>/^xl\/worksheets\/sheet\d+\.xml$/.test(x)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  if(!paths.length||paths.length>10)throw Error('Choose a workbook containing 1–10 standard worksheets.');
  const strings=contents['xl/sharedStrings.xml']?nodes(parse('xl/sharedStrings.xml'),'si').map(s=>nodes(s,'t').map(t=>t.textContent).join('')):[];
  for(const path of paths){
   lines.push('Worksheet '+path.match(/sheet(\d+)/)[1]);
   for(const row of nodes(parse(path),'row')){
    const cells=nodes(row,'c');if(cells.length>50)throw Error('Worksheet exceeds 50 populated cells per row.');
    const values=cells.map(c=>{const t=c.getAttribute('t'),v=nodes(c,'v')[0]?.textContent||'';const value=t==='s'?strings[Number(v)]??'':t==='inlineStr'?nodes(c,'t').map(n=>n.textContent).join(''):v;
     return (c.getAttribute('r')||'cell')+': '+value+(nodes(c,'f').length?' [cached formula value]':'');});
    lines.push(values.join(' | '));if(lines.length>4000)throw Error('Too many rows.');
   }
   lines.push('');
  }
 }
 if(!lines.some(x=>x.trim()))throw Error('No supported text or cell content found.');
 if(lines.join('').length>100000)throw Error('Content exceeds 100,000 characters.');
 // The built-in PDF font cannot represent arbitrary Unicode. Reject instead of corrupting text.
 if(lines.some(x=>/[^\x20-\x7e\t\r\n]/.test(x)))throw Error('Content export currently supports printable ASCII only. Use a native Office converter for other scripts.');
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 let page,y;
 function addPage(){
  if(pdf.getPageCount()>=100)throw Error('Content export exceeds 100 pages.');
  page=pdf.addPage([595,842]);y=790;page.drawText('YorpHives - Office content export',{x:40,y,size:14,font:bold,color:rgb(.12,.3,.24)});y-=26;
  page.drawText('Text/cell content only - original layout not preserved.',{x:40,y,size:9,font});y-=24;
 }
 function emit(s){if(!page||y<55)addPage();page.drawText(s,{x:40,y,size:10,font});y-=15;}
 for(const raw of lines){check();const clean=raw.replace(/[\t\r\n]/g,' ');let line='';for(const word of clean.split(/ +/)){const candidate=line?line+' '+word:word;if(font.widthOfTextAtSize(candidate,10)<=515){line=candidate;continue;}if(line)emit(line);line='';for(const char of word){if(font.widthOfTextAtSize(line+char,10)>515){emit(line);line='';}line+=char;}}emit(line);}
 const result=await pdf.save();const verified=await PDFDocument.load(result);
 if(verified.getPageCount()!==pdf.getPageCount())throw Error('Output verification failed.');
 return {blob:new Blob([result],{type:'application/pdf'}),filename:'yorphives-office-content.pdf',note:'Exported '+verified.getPageCount()+' pages. Content only; styling, drawings, charts and original layout are not preserved.'};
}
