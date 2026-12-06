// PDF.js-based local export. Existing qualification dependency only, no hosted distribution.
import {zipSync} from './assets/data.mjs';
const asset=p=>new URL('./assets/pdfjs/'+p,import.meta.url).href;
export async function exportPdf(file,{operation,signal,progress=()=>{}}){
 if(!(file instanceof Blob)||file.size<5||file.size>12*1048576)throw Error('Choose a PDF up to 12 MB.');
 const p=await import('./assets/pdfjs/pdf.mjs');p.GlobalWorkerOptions.workerSrc=asset('pdf.worker.mjs');
 const task=p.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableAutoFetch:true,disableWorkerRendering:true,cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),wasmUrl:asset('wasm/')});
 const abort=()=>void task.destroy().catch(()=>{});signal?.addEventListener('abort',abort,{once:true});
 let canvas,total=0;const entries=Object.create(null),text=[];
 try{const d=await task.promise;if(d.numPages<1||d.numPages>12)throw Error('Choose 1–12 pages.');
  for(let i=1;i<=d.numPages;i++){if(signal?.aborted)throw Error('Cancelled.');progress('Page '+i+' / '+d.numPages);const page=await d.getPage(i);try{
   if(operation==='pdf-to-text'){const t=(await page.getTextContent()).items.map(x=>x.str||'').join(' ');total+=t.length;if(total>4000000)throw Error('Text output too large.');text.push('Page '+i+'\n'+t);}
   else if(operation==='pdf-to-images'){const v=page.getViewport({scale:1}),s=Math.min(2,1600/Math.max(v.width,v.height)),view=page.getViewport({scale:s});canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(view.width));canvas.height=Math.max(1,Math.ceil(view.height));await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport:view,background:'#fff'}).promise;const b=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed.')),'image/png'));total+=b.size;if(total>30*1048576)throw Error('PNG output exceeds 30 MB.');entries['page-'+String(i).padStart(2,'0')+'.png']=new Uint8Array(await b.arrayBuffer());}
   else throw Error('Invalid PDF export operation.');
  }finally{page.cleanup();if(canvas)canvas.width=canvas.height=1;}}
  return operation==='pdf-to-text'?{blob:new Blob([text.join('\n\n')],{type:'text/plain'}),filename:'pdf-text.txt',note:'Digital text only; scanned pages need OCR.'}:{blob:new Blob([zipSync(entries,{level:3})],{type:'application/zip'}),filename:'pdf-images.zip',note:'One PNG for each page.'};
 }finally{signal?.removeEventListener('abort',abort);await task.destroy().catch(()=>{});if(canvas)canvas.width=canvas.height=1;}
}
