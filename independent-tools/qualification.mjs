import {createWorkspace} from './workspace-ui.mjs';
let task=null;
for(const form of document.forms){
 const status=form.querySelector('[role=status]'),link=form.querySelector('.download');let url;
 const workspace=createWorkspace(form,{input:form.elements.file,output:link,operation:()=>form.id==='scanner'?'scanner':form.elements.operation?.value||form.id,advanced:true});
 function stop(){if(task?.form===form){task.worker?.terminate();task.controller?.abort();clearTimeout(task.timer);task=null;}}
 function clear(){workspace.clearResult();if(url)URL.revokeObjectURL(url);url=null;link.hidden=true;link.removeAttribute('href');}
 form.querySelector('.cancel').onclick=()=>{stop();status.textContent='Cancelled.';};
 form.addEventListener('change',()=>{stop();clear();status.textContent='';});
 form.onsubmit=e=>{
  e.preventDefault();if(task){status.textContent='Another operation is running.';return;}
  clear();status.dataset.state='running';const file=form.elements.file.files[0];if(!file)return;
  const d=new FormData(form);const options=Object.fromEntries(d);delete options.file;
  if(form.id==='advanced-image'){options.quality=Number(options.quality)/100;options.maxEdge=Number(options.maxEdge);options.target=options.target===''?null:Number(options.target)*1024;}
  if(['documents','scanner','background','office-pdf','pdf-export','heic'].includes(form.id)){
   const controller=new AbortController();const current={form,controller,timer:setTimeout(()=>{stop();status.textContent='Time limit reached.';},180000)};task=current;
   status.textContent='Processing document locally…';
   const report=s=>{if(task===current)status.textContent=s;};
   const job=form.id==='heic'?import('./qualified-heic.mjs').then(m=>m.convertHeic(file)):form.id==='pdf-export'?(options.operation==='pdf-compare'?import('./qualified-pdf-compare.mjs').then(m=>m.comparePdfs([file,form.elements.second.files[0]],{onProgress:s=>report('Page '+s.page+' / '+s.total)})):options.operation==='pdf-redaction'?import('./qualified-pdf-redaction.mjs').then(m=>m.redactPdf(file,JSON.parse(options.areas))):import('./qualified-pdf-export.mjs').then(m=>m.exportPdf(file,{operation:options.operation,signal:controller.signal,progress:report}))):form.id==='office-pdf'?import('./office-pdf.mjs').then(m=>m.officeContentPdf(file,{operation:options.operation,signal:controller.signal})):form.id==='scanner'?import('./scanner.mjs').then(m=>m.scanDocument(file,{mode:options.mode,corners:options.corners,maxEdge:Number(options.maxEdge||1800),signal:controller.signal,progress:report})):form.id==='background'?import('./background.mjs').then(m=>m.backgroundRemove(file,{mode:options.mode,signal:controller.signal,progress:report})):import('./documents.mjs').then(m=>m.searchableDocument(file,{operation:options.operation,signal:controller.signal,progress:(i,n)=>report('Page '+i+' / '+n)}));
   job.then(r=>{
    if(task!==current)return;clearTimeout(current.timer);task=null;url=URL.createObjectURL(r.blob);link.href=url;link.download=r.filename;link.hidden=false;void workspace.showResult(r,[file]);status.textContent=r.note||r.summary||('Output '+r.blob.size+' bytes');
   }).catch(e=>{if(task===current){clearTimeout(current.timer);task=null;status.dataset.state='error';status.textContent=String(e?.message||e||'Engine failed.');}});
   return;
  }
  const worker=new Worker(new URL('./qualification-worker.mjs',import.meta.url),{type:'module'});
  task={form,worker,timer:setTimeout(()=>{stop();status.textContent='Time limit reached.';},120000)};
  status.textContent='Processing locally…';
  worker.onerror=()=>{stop();status.textContent='Engine failed to load.';};
  worker.onmessage=async({data})=>{if(data.progress){status.textContent='Encoding '+data.progress.width+' × '+data.progress.height;return;}if(data.error){stop();status.dataset.state='error';status.textContent=data.error;return;}let r=data.result;if(form.id==='advanced-pdf'&&options.operation==='qpdf-verified'){const current=task;const controller=new AbortController();current.controller=controller;worker.terminate();status.textContent='Verifying compressed document…';try{const m=await import('./pdf-quality-gate.mjs');r=await m.selectCompressedPdf(file,r.blob,{signal:controller.signal,progress:s=>{if(task===current)status.textContent=s;}});}catch(e){if(task===current){stop();status.textContent=String(e?.message||e||'Engine failed.');}return;}if(task!==current)return;}stop();url=URL.createObjectURL(r.blob);link.href=url;link.download=r.filename;link.hidden=false;void workspace.showResult(r,[file]);status.textContent=(r.note?r.note+' · ':'')+r.blob.size+' bytes · '+(r.engine||'Local engine')+(r.original?' · original retained':'')+(r.metTarget===false?' · target not reached':'')+(r.fallback?' · Lossless fallback':'')+(r.metrics?' · SSIM '+r.metrics.ssim.toFixed(4)+' · PSNR '+r.metrics.psnr.toFixed(1)+' dB':'');};
  worker.postMessage({kind:form.id,file,options});
  for(const field of form.querySelectorAll('input[type=password]'))field.value='';
 };
 window.addEventListener('pagehide',()=>{stop();clear();});
}
