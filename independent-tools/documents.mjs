import {MiB,imageHeader} from './core.mjs';
import {PDFDocument} from './vendor/pdf-lib.mjs';
let tesseractPromise;
async function tesseract(){
 if(!tesseractPromise)tesseractPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('./assets/ocr/tesseract.min.js',import.meta.url).href;
  script.onload=()=>globalThis.Tesseract?.createWorker?resolve(globalThis.Tesseract):reject(Error('OCR library unavailable.'));
  script.onerror=()=>reject(Error('OCR engine assets are not built.'));document.head.append(script);
 });
 return tesseractPromise;
}
const asset=p=>new URL('./assets/'+p,import.meta.url).href;
function check(signal){if(signal?.aborted)throw Error('Cancelled.');}
export async function searchableDocument(file,{operation,signal,progress=()=>{}}){
 if(!(file instanceof Blob)||file.size<1||file.size>12*MiB)throw Error('Select a file up to 12 MB.');
 if(!['ocr-image','ocr-text','ocr-pdf','ocr-mixed','raster-compress'].includes(operation))throw Error('Invalid document operation.');
 let task,ocr,canvas;const output=await PDFDocument.create(),text=[];
 const abort=()=>{if(ocr)void ocr.terminate();if(task)void task.destroy().catch(()=>{});};
 signal?.addEventListener('abort',abort,{once:true});
 try{
  check(signal);
  if(operation!=='raster-compress'){
   const T=await tesseract();
   check(signal);
   ocr=await T.createWorker('eng',1,{workerPath:asset('ocr/worker.min.js'),corePath:asset('ocr/core/'),langPath:asset('ocr/'),workerBlobURL:false,cacheMethod:'none'});
   check(signal);
  }
  const recognise=async(blob,dimensions=null)=>{
   check(signal);
   const {data}=await ocr.recognize(blob,{}, {text:true,pdf:operation!=='ocr-text'});
   check(signal);
   if(operation==='ocr-text'){text.push(data.text||'');return;}
   if(!data.pdf?.byteLength)throw Error('OCR did not generate a searchable document.');
   const part=await PDFDocument.load(data.pdf,{updateMetadata:false});
   if(part.getPageCount()!==1)throw Error('Unexpected OCR page count.');
   if(dimensions){const embedded=await output.embedPage(part.getPage(0));const target=output.addPage(dimensions);target.drawPage(embedded,{x:0,y:0,width:dimensions[0],height:dimensions[1]});}
   else output.addPage((await output.copyPages(part,[0]))[0]);text.push(data.text||'');
  };
  if(operation==='ocr-image'||operation==='ocr-text'){
   const bytes=new Uint8Array(await file.arrayBuffer());imageHeader(bytes);
   const bitmap=await createImageBitmap(file);
   try{
    canvas=document.createElement('canvas');const s=Math.min(1,Math.sqrt(5000000/(bitmap.width*bitmap.height)),3500/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*s));canvas.height=Math.max(1,Math.round(bitmap.height*s));
    const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image conversion failed.')),'image/png'));
    await recognise(blob);
   }finally{bitmap.close();}
  }else{
   const pdfjs=await import('./assets/pdfjs/pdf.mjs');
   pdfjs.GlobalWorkerOptions.workerSrc=asset('pdfjs/pdf.worker.mjs');
   task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableAutoFetch:true,standardFontDataUrl:asset('pdfjs/standard_fonts/'),cMapUrl:asset('pdfjs/cmaps/'),cMapPacked:true,wasmUrl:asset('pdfjs/wasm/'),disableWorkerRendering:true});
   const doc=await task.promise;
   const original=operation==='ocr-mixed'?await PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false}):null;
   if(doc.numPages<1||doc.numPages>12)throw Error('Use a document containing 1–12 pages.');
   for(let i=1;i<=doc.numPages;i++){
    check(signal);progress(i,doc.numPages);const page=await doc.getPage(i);
    try{
     const contents=await page.getTextContent();
     const hasText=contents.items.some(x=>typeof x.str==='string'&&x.str.trim());
     if(operation==='ocr-pdf'&&hasText)throw Error('Use mixed-document OCR for PDFs that already contain text.');
     if(operation==='ocr-mixed'&&hasText){if((await page.getAnnotations()).length)throw Error('Mixed OCR does not support interactive annotations.');output.addPage((await output.copyPages(original,[i-1]))[0]);continue;}
     if(operation!=='raster-compress'&&(await page.getAnnotations()).length)throw Error('OCR does not preserve annotations; remove them on a copy first.');
     const natural=page.getViewport({scale:1}),scale=Math.min(operation==='raster-compress'?1.5:2.5,Math.sqrt(5000000/(natural.width*natural.height)),3500/Math.max(natural.width,natural.height));
     const view=page.getViewport({scale});canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(view.width));canvas.height=Math.max(1,Math.round(view.height));
     const ctx=canvas.getContext('2d',{alpha:false});
     await page.render({canvas,canvasContext:ctx,viewport:view,background:'#fff'}).promise;
     check(signal);
     const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Page encoding failed.')),operation==='raster-compress'?'image/jpeg':'image/png',.72));
     if(operation==='raster-compress'){
      const img=await output.embedJpg(await blob.arrayBuffer());const out=output.addPage([natural.width,natural.height]);out.drawImage(img,{x:0,y:0,width:natural.width,height:natural.height});
     }else await recognise(blob,[natural.width,natural.height]);
    }finally{page.cleanup();if(canvas){canvas.width=1;canvas.height=1;}}
   }
  }
  check(signal);if(operation==='ocr-text')return {blob:new Blob([text.join('\n')],{type:'text/plain'}),filename:'recognized-text.txt',note:'English OCR; review recognition accuracy.'};const bytes=await output.save();if(bytes.length>40*MiB)throw Error('Output is too large.');
  const parsed=await PDFDocument.load(bytes);if(parsed.getPageCount()!==output.getPageCount())throw Error('Output verification failed.');
  if(operation==='raster-compress'&&bytes.length>=file.size)return {blob:new Blob([file],{type:'application/pdf'}),filename:'original.pdf',note:'No size reduction; original retained.'};
  return {blob:new Blob([bytes],{type:'application/pdf'}),filename:'yorphives-'+operation+'.pdf',note:operation==='raster-compress'?'Rasterized PDF; text, forms, links and signatures are not retained.':'English OCR; original digital-text pages copied in mixed mode. Verify recognized text and layout; signatures and document-wide features are not preserved. '+text.join(' ').trim().length+' recognized characters.'};
 }finally{signal?.removeEventListener('abort',abort);if(canvas){canvas.width=1;canvas.height=1;}if(ocr)await ocr.terminate().catch(()=>{});if(task)await task.destroy().catch(()=>{});}
}
