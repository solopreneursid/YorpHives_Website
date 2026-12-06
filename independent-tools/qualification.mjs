let task=null;
for(const form of document.forms){
 const status=form.querySelector('[role=status]'),link=form.querySelector('.download');let url;
 function stop(){if(task?.form===form){task.worker?.terminate();task.controller?.abort();clearTimeout(task.timer);task=null;}}
 function clear(){if(url)URL.revokeObjectURL(url);url=null;link.hidden=true;link.removeAttribute('href');}
 form.querySelector('.cancel').onclick=()=>{stop();status.textContent='Cancelled.';};
 form.addEventListener('change',()=>{stop();clear();status.textContent='';});
 form.onsubmit=e=>{
  e.preventDefault();if(task){status.textContent='Another operation is running.';return;}
  clear();const file=form.elements.file.files[0];if(!file)return;
  const d=new FormData(form);const options=Object.fromEntries(d);delete options.file;
  if(form.id==='advanced-image'){options.quality=Number(options.quality)/100;options.maxEdge=Number(options.maxEdge);options.target=options.target===''?null:Number(options.target)*1024;}
  if(['documents','scanner','background','office-pdf'].includes(form.id)){
   const controller=new AbortController();const current={form,controller,timer:setTimeout(()=>{stop();status.textContent='Time limit reached.';},180000)};task=current;
   status.textContent='Processing document locally…';
   const report=s=>{if(task===current)status.textContent=s;};
   const job=form.id==='office-pdf'?import('./office-pdf.mjs').then(m=>m.officeContentPdf(file,{operation:options.operation,signal:controller.signal})):form.id==='scanner'?import('./scanner.mjs').then(m=>m.scanDocument(file,{mode:options.mode,signal:controller.signal,progress:report})):form.id==='background'?import('./background.mjs').then(m=>m.backgroundRemove(file,{signal:controller.signal,progress:report})):import('./documents.mjs').then(m=>m.searchableDocument(file,{operation:options.operation,signal:controller.signal,progress:(i,n)=>report('Page '+i+' / '+n)}));
   job.then(r=>{
    if(task!==current)return;clearTimeout(current.timer);task=null;url=URL.createObjectURL(r.blob);link.href=url;link.download=r.filename;link.hidden=false;status.textContent=r.note;
   }).catch(e=>{if(task===current){clearTimeout(current.timer);task=null;status.textContent=e.message;}});
   return;
  }
  const worker=new Worker(new URL('./qualification-worker.mjs',import.meta.url),{type:'module'});
  task={form,worker,timer:setTimeout(()=>{stop();status.textContent='Time limit reached.';},120000)};
  status.textContent='Processing locally…';
  worker.onerror=()=>{stop();status.textContent='Engine failed to load.';};
  worker.onmessage=({data})=>{if(data.progress){status.textContent='Encoding '+data.progress.width+' × '+data.progress.height;return;}stop();if(data.error){status.textContent=data.error;return;}const r=data.result;url=URL.createObjectURL(r.blob);link.href=url;link.download=r.filename;link.hidden=false;status.textContent=r.blob.size+' bytes · '+(r.engine||'Local engine')+(r.original?' · original retained':'')+(r.metTarget===false?' · target not reached':'')+(r.metrics?' · SSIM '+r.metrics.ssim.toFixed(4)+' · PSNR '+r.metrics.psnr.toFixed(1)+' dB':'');};
  worker.postMessage({kind:form.id,file,options});
  for(const field of form.querySelectorAll('input[type=password]'))field.value='';
 };
 window.addEventListener('pagehide',()=>{stop();clear();});
}
