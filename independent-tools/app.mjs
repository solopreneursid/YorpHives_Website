const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':(n/1024).toFixed(1)+' KB';
let active=null;
for(const form of document.querySelectorAll('form')){
  const status=form.querySelector('[role=status]'),cancel=form.querySelector('.cancel'),download=form.querySelector('.download'),submit=form.querySelector('button:not(.cancel)');
  let url=null;
  const clear=()=>{if(url)URL.revokeObjectURL(url);url=null;download.hidden=true;download.removeAttribute('href');};
  const stop=()=>{if(active?.form===form){active.worker.terminate();clearTimeout(active.timer);active=null;}cancel.disabled=true;submit.disabled=false;};
  form.addEventListener('change',()=>{if(active?.form===form)stop();clear();status.textContent='';});
  cancel.addEventListener('click',()=>{stop();status.textContent='Cancelled.';});
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(active){status.textContent='Finish or cancel the current operation first.';return;}
    clear();
    const d=new FormData(form),kind=form.id,files=[...form.elements.files.files];
    if(!files.length){status.textContent='Choose a file.';return;}
    const options=kind==='image'?{format:d.get('format'),maxEdge:Number(d.get('maxEdge')),quality:Number(d.get('quality'))/100,target:d.get('target')===''?null:Number(d.get('target'))*1024}:{operation:d.get('operation'),selection:String(d.get('selection')),rotation:Number(d.get('rotation'))};
    let worker;try{worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});}catch{status.textContent='Worker is unavailable.';return;}
    active={form,worker,timer:setTimeout(()=>{stop();status.textContent='Processing exceeded the 2-minute limit.';},120000)};
    cancel.disabled=false;submit.disabled=true;status.textContent='Processing locally…';
    worker.onerror=()=>{stop();status.textContent='The processing engine failed to start or ran out of resources.';};
    worker.onmessage=({data})=>{
      if(data.type==='progress'){const x=data.value;status.textContent=x.pages?'Processed '+x.pages+' pages…':'Trying '+x.width+' × '+x.height+' · '+size(x.bytes);return;}
      stop();
      if(data.type==='error'){status.textContent=data.message;return;}
      if(data.type!=='done')return;
      const r=data.result;url=URL.createObjectURL(r.blob);download.href=url;download.download=r.filename;download.hidden=false;
      const details=kind==='image'?r.width+' × '+r.height+' · '+(r.metTarget===false?'Target not reached; smallest sampled output.':r.metTarget===true?'Target reached.':'Conversion complete.'):(r.pages+' pages · '+(r.original?'Original retained; optimization was not smaller.':'PDF generated; page count verified.'));
      status.textContent=size(r.inputBytes)+' → '+size(r.blob.size)+' · '+details;
    };
    worker.postMessage({kind,files,options});
  });
  window.addEventListener('pagehide',()=>{stop();clear();});
}
