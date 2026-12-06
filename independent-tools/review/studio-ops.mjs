import {MiB,pageOrder,imageHeader} from './core.mjs';
import {PDFDocument} from './vendor/pdf-lib.mjs';
import {processImage} from './image.mjs';
import {processBatchFileTool} from './batch-file-core.mjs';
import {parseCsv,cleanCsv,csvCell} from './csv-clean-core.mjs';
const result=(body,filename,type='text/plain',note='')=>({blob:body instanceof Blob?body:new Blob([body],{type}),filename,note});
function bounded(files,min=1,max=1,each=12*MiB,total=30*MiB){
 if(!Array.isArray(files)||files.length<min||files.length>max||files.some(f=>!(f instanceof Blob)||f.size<1||f.size>each)||files.reduce((n,f)=>n+f.size,0)>total)throw Error('Invalid file count or size; respect the stated limits.');
}
async function pdf(file){bounded([file]);const b=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(b.slice(0,5))!=='%PDF-')throw Error('Choose a PDF.');const d=await PDFDocument.load(b,{updateMetadata:false,throwOnInvalidObject:true});if(d.isEncrypted||d.getPageCount()<1||d.getPageCount()>300)throw Error('Unsupported PDF.');return d;}
async function save(d,filename,expected,verifyForm=false){const b=await d.save({useObjectStreams:true,addDefaultPage:false,updateFieldAppearances:false});if(b.length>40*MiB)throw Error('PDF output exceeds 40 MB.');const check=await PDFDocument.load(b,{updateMetadata:false,throwOnInvalidObject:true});if(check.getPageCount()!==expected||verifyForm&&check.getForm().getFields().length)throw Error('PDF output verification failed.');return result(b,filename,'application/pdf','Output verified: '+expected+' pages. Review document features; signatures may be invalidated.');}
export async function studioOperation(files,o,progress=()=>{}){
 const op=o.operation;
 if(['file-format-inspector','batch-file-renamer','duplicate-file-finder','batch-find-replace'].includes(op)){
  const r=await processBatchFileTool(op,files,o);return {...r,note:r.summary};
 }
 if(['pdf-remove-pages','pdf-page-counter','pdf-flatten'].includes(op)){
  bounded(files);const d=await pdf(files[0]),n=d.getPageCount();
  if(op==='pdf-page-counter')return result(JSON.stringify({pages:n},null,2),'pdf-pages.json','application/json',n+' pages.');
  if(op==='pdf-flatten'){const form=d.getForm();if(!form.getFields().length)throw Error('No interactive form fields.');form.flatten({updateFieldAppearances:true});return save(d,'flattened.pdf',n,true);}
  if(d.getForm().getFields().length)throw Error('Page deletion with interactive forms is not supported.');
  const indices=[...new Set(pageOrder(o.selection,n))].sort((a,b)=>b-a);if(indices.length===n)throw Error('Keep at least one page.');
  for(const i of indices)d.removePage(i);return save(d,'pages-removed.pdf',n-indices.length);
 }
 if(op==='images-to-pdf'){
  bounded(files,1,12,8*MiB,30*MiB);const d=await PDFDocument.create();
  for(const f of files){imageHeader(new Uint8Array(await f.arrayBuffer()));const r=await processImage(f,{format:'image/jpeg',quality:.94,maxEdge:2400,target:null,resampling:'quality'},progress);const img=await d.embedJpg(await r.blob.arrayBuffer());const scale=Math.min(1,595/img.width,842/img.height);const w=img.width*scale,h=img.height*scale;const p=d.addPage([w,h]);p.drawImage(img,{x:0,y:0,width:w,height:h});}
  return save(d,'images.pdf',files.length);
 }
 if(op==='batch-image-converter'){
  bounded(files,1,12,8*MiB,30*MiB);const {zipSync}=await import('./assets/data.mjs');const entries=Object.create(null);let total=0;
  for(let i=0;i<files.length;i++){const r=await processImage(files[i],{...o,operation:'',target:null},progress);total+=r.blob.size;if(total>30*MiB)throw Error('Batch output exceeds 30 MB.');const ext=r.filename.split('.').at(-1);entries['image-'+String(i+1).padStart(2,'0')+'.'+ext]=new Uint8Array(await r.blob.arrayBuffer());}
  return result(zipSync(entries,{level:3}),'converted-images.zip','application/zip','Converted '+files.length+' images. Originals unchanged.');
 }
 bounded(files,1,1,2*MiB,2*MiB);const text=new TextDecoder('utf-8',{fatal:true}).decode(await files[0].arrayBuffer());
 if(text.includes('\0'))throw Error('Choose a UTF-8 text file.');
 if(op==='csv-cleaner'){const r=cleanCsv(text);return result(r.text,'cleaned.csv','text/csv','Removed '+r.removed+' blank/duplicate rows. Spreadsheet formula prefixes neutralized.');}
 if(op==='csv-column-extractor'){const rows=parseCsv(text);if(!rows.length||rows[0].length>100||rows.some(r=>r.length!==rows[0].length))throw Error('CSV must have consistent columns.');const cols=pageOrder(o.selection,rows[0].length);return result(rows.map(r=>cols.map(i=>csvCell(r[i])).join(',')).join('\r\n')+'\r\n','columns.csv','text/csv','Selected columns exported in requested order.');}
 if(op==='word-counter')return result(JSON.stringify({words:text.trim()?text.trim().split(/\s+/u).length:0,characters:[...text].length,lines:text.length?text.split(/\r\n|\n|\r/).length:0},null,2),'text-count.json','application/json');
 if(op==='case-converter'){if(!['upper','lower'].includes(o.caseMode))throw Error('Choose uppercase or lowercase.');return result(o.caseMode==='upper'?text.toUpperCase():text.toLowerCase(),'converted.txt');}
 if(op==='text-find-replace'){if(!o.find||o.find.length>200||o.replacement.length>200)throw Error('Enter search text and replacement up to 200 characters.');let count=0,p=0;while((p=text.indexOf(o.find,p))!==-1){count++;p+=o.find.length;if(count>100000)throw Error('Too many matches.');}if(text.length+count*(o.replacement.length-o.find.length)>8*MiB)throw Error('Output too large.');return result(text.replaceAll(o.find,()=>o.replacement),'replaced.txt','text/plain',count+' matches replaced.');}
 throw Error('Unsupported studio operation.');
}
