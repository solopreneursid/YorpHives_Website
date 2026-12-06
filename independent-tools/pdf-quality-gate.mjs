import {comparePixels,meetsQuality} from './quality-metrics.mjs';
const asset=p=>new URL('./assets/pdfjs/'+p,import.meta.url).href;
// Conservative visual/text check, not a complete document-semantic comparison.
export async function verifyCompressedPdf(input,candidate,{signal,progress=()=>{}}={}){
 const fallback=reason=>({blob:new Blob([input],{type:'application/pdf'}),filename:'original.pdf',original:true,note:'Original retained: '+reason});
 if(candidate.size>=input.size)return fallback('no size reduction.');
 let a,b;const canvases=[];
 const check=()=>{if(signal?.aborted)throw Error('Cancelled.');};
 try{
  const p=await import('./assets/pdfjs/pdf.mjs');p.GlobalWorkerOptions.workerSrc=asset('pdf.worker.mjs');
  const opts={isEvalSupported:false,disableAutoFetch:true,cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),wasmUrl:asset('wasm/'),disableWorkerRendering:true};
  a=p.getDocument({...opts,data:new Uint8Array(await input.arrayBuffer())});b=p.getDocument({...opts,data:new Uint8Array(await candidate.arrayBuffer())});
  const [ad,bd]=await Promise.all([a.promise,b.promise]);
  if(ad.numPages!==bd.numPages||ad.numPages>12||ad.numPages<1)return fallback('page count differs or verification is limited to 12 pages.');
  for(let i=1;i<=ad.numPages;i++){
   check();progress('Verifying page '+i+' / '+ad.numPages);
   const [left,right]=await Promise.all([ad.getPage(i),bd.getPage(i)]);
   try{
    const av=left.getViewport({scale:1}),bv=right.getViewport({scale:1});
    if(Math.abs(av.width-bv.width)>.01||Math.abs(av.height-bv.height)>.01)return fallback('page dimensions changed.');
    const [at,bt]=await Promise.all([left.getTextContent(),right.getTextContent()]);
    const text=t=>t.items.map(x=>x.str||'').join('\n');
    if(text(at)!==text(bt))return fallback('extracted text changed.');
    const [aa,ba]=await Promise.all([left.getAnnotations(),right.getAnnotations()]);
    if(aa.length||ba.length)return fallback('annotations or forms require additional verification.');
    const scale=Math.min(1.5,1200/Math.max(av.width,av.height));
    const render=async page=>{const view=page.getViewport({scale}),c=document.createElement('canvas');canvases.push(c);c.width=Math.max(1,Math.round(view.width));c.height=Math.max(1,Math.round(view.height));const ctx=c.getContext('2d',{alpha:false});await page.render({canvas:c,canvasContext:ctx,viewport:view,background:'#fff'}).promise;return ctx.getImageData(0,0,c.width,c.height);};
    const [x,y]=await Promise.all([render(left),render(right)]);
    if(!meetsQuality(comparePixels(x,y),{ssim:.985,psnr:36,alphaRmse:0}))return fallback('rendered quality below threshold.');
   }finally{left.cleanup();right.cleanup();for(const c of canvases.splice(0)){c.width=1;c.height=1;}}
  }
  check();return {blob:candidate,filename:'yorphives-verified-compressed.pdf',original:false,note:'Smaller PDF; all pages passed sampled visual, dimensions and extracted-text checks. Not a complete semantic or signature-preservation guarantee.'};
 }catch(e){if(signal?.aborted)throw e;return fallback('comparison could not be completed.');}
 finally{await Promise.allSettled([a?.destroy(),b?.destroy()]);for(const c of canvases){c.width=1;c.height=1;}}
}
