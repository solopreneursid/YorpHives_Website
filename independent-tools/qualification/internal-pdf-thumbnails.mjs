// LOCAL QUALIFICATION ONLY. Never include in hosted review.
export async function renderThumbnails(files,pages,grid,valid,progress){
 const pdfjs=await import('./qualification/assets/pdfjs/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('./qualification/assets/pdfjs/pdf.worker.mjs',import.meta.url).href;
 const root=new URL('./qualification/assets/pdfjs/',import.meta.url),tasks=new Map();let completed=0,failed=0;
 try{for(const [i,p] of pages.entries()){
  if(!valid())return;const host=grid.children[i]?.querySelector('.st-sheet');if(!host)continue;if(i>=60){host.textContent='Preview limit: first 60 pages';continue;}
  try{if(!tasks.has(p.source)){const task=pdfjs.getDocument({data:new Uint8Array(await files[p.source].arrayBuffer()),isEvalSupported:false,useSystemFonts:true,disableAutoFetch:true,disableWorkerRendering:true,cMapUrl:new URL('cmaps/',root).href,cMapPacked:true,standardFontDataUrl:new URL('standard_fonts/',root).href,wasmUrl:new URL('wasm/',root).href});tasks.set(p.source,task);}
   const doc=await tasks.get(p.source).promise,page=await doc.getPage(p.index+1),rotation=(page.rotate+p.rotation+360)%360,v=page.getViewport({scale:1,rotation}),scale=Math.min(1,240/Math.max(v.width,v.height));if(!Number.isFinite(scale)||scale<=0)throw Error('Invalid page dimensions');
   const viewport=page.getViewport({scale,rotation}),c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(viewport.width));c.height=Math.max(1,Math.ceil(viewport.height));c.className='st-thumbnail';c.setAttribute('aria-label','Rendered PDF page '+(i+1));
   await page.render({canvas:c,canvasContext:c.getContext('2d'),viewport,background:'#ffffff'}).promise;page.cleanup();if(!valid())return;host.replaceChildren(c);completed++;progress('Rendered '+completed+' page previews.');
  }catch(e){failed++;host.textContent='Preview unavailable: '+String(e.message||e).slice(0,120);}
 }progress('Rendered '+completed+' previews; '+failed+' unavailable. Maximum 60 pages.');}finally{await Promise.allSettled([...tasks.values()].map(t=>t.destroy()));}
}