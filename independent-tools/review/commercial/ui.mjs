import {commercial} from './specs.mjs';

const spec=commercial.find(x=>x.id===document.body.dataset.commercialTool);
if(!spec)throw Error('Unknown workflow');
const $=id=>document.getElementById(id),form=$('com-form'),status=$('com-status');
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const files=Object.create(null),urls=[];
let job=null,synthetic=false,controller=null,changing=false;
if(spec.custom){
 const {mountFlooring}=await import('./flooring-ui.mjs');
 controller=mountFlooring($('com-custom'),{onChange:()=>{if(changing)return;stop();clearOutput();status.textContent='Plan updated. Run the report to calculate the quote.';}});
}
function selected(f){return files[f.id]??[];}
function removeEntry(f,i){
 if(synthetic){void resetAll('Sample cleared. Add your own files when ready.');return;}
 const list=selected(f).slice();list.splice(i,1);void applyFiles(f,list);
}
function setControls(){
 const busy=Boolean(job);
 for(const e of form.querySelectorAll('[id^=file-]:is(input),[id^=field-],#com-run,.com-file-item button'))e.disabled=busy;
 $('com-sample').disabled=busy;$('com-cancel').hidden=!busy;
 if(controller)$('com-custom').setAttribute('aria-busy',String(busy));
}
function clearOutput(){
 $('com-result').hidden=true;
 for(const target of ['com-metrics','com-summary','com-warnings','com-table','com-downloads'])$(target).replaceChildren();
 for(const u of urls)URL.revokeObjectURL(u);urls.length=0;
}
function stop(){
 if(job){job.worker.terminate();clearTimeout(job.timer);job=null;}
 setControls();
}
function updateNames(){
 for(const f of spec.files??[]){
  const target=$('file-'+f.id+'-name'),list=selected(f);
  target.replaceChildren();
  if(!list.length){target.textContent='No file selected';continue;}
  for(const [i,file] of list.entries()){
   const item=node('span',undefined,'com-file-item'),b=node('button','Remove');
   b.type='button';b.setAttribute('aria-label','Remove '+file.name);b.onclick=()=>removeEntry(f,i);
   item.append(node('span',file.name),b);target.append(item);
  }
 }
 setControls();
}
async function clearInputs(){
 synthetic=false;changing=true;
 form.reset();
 for(const f of spec.files??[]){files[f.id]=[];$('file-'+f.id).value='';}
 await controller?.setFile(null);
 controller?.setState(null);
 changing=false;updateNames();
}
async function applyFiles(f,list){
 stop();clearOutput();
 if(synthetic){await clearInputs();status.textContent='Sample cleared. Only your own files will be used.';}
 else status.textContent='Files updated. Run the report when ready.';
 const max=f.multiple?(f.maxFiles??8):1;
 if(list.length>max||list.some(x=>!(x instanceof File)||x.size>(f.maxMiB??2)*1048576||!x.size)){
  files[f.id]=[];$('file-'+f.id).value='';
  if(f.id==='plan')await controller?.setFile(null);
  updateNames();status.textContent=f.label+': choose '+(f.multiple?'up to '+max+' files':'one file')+' within the stated size limit.';return;
 }
 files[f.id]=list;
 if(f.id==='plan')try{await controller?.setFile(list[0]??null);}catch(e){files[f.id]=[];updateNames();status.textContent=e.message;return;}
 updateNames();
}
for(const f of spec.files??[]){
 const input=$('file-'+f.id),zone=document.querySelector('[data-com-drop="'+f.id+'"]');
 input.addEventListener('change',()=>void applyFiles(f,[...input.files]));
 zone.addEventListener('dragover',e=>{e.preventDefault();if(!job)zone.dataset.over='true';});
 zone.addEventListener('dragleave',()=>delete zone.dataset.over);
 zone.addEventListener('drop',e=>{e.preventDefault();delete zone.dataset.over;if(!job&&e.dataTransfer?.files?.length)void applyFiles(f,[...e.dataTransfer.files]);});
}
function showResult(r){
 clearOutput();
 $('com-summary').textContent=(synthetic?'Sample data only. ':'')+r.summary;
 for(const [key,value] of (r.metrics??[]).slice(0,12)){
  const metric=node('div',undefined,'com-metric');
  metric.append(node('dt',key),node('dd',value));$('com-metrics').append(metric);
 }
 if(r.warnings?.length)$('com-warnings').append(...r.warnings.slice(0,12).map(x=>node('li',x)));
 const data=r.table;
 if(data?.headers?.length&&data.rows?.length){
  const container=node('div',undefined,'es-table com-table');container.tabIndex=0;container.setAttribute('role','region');container.setAttribute('aria-label','Results preview');
  const table=node('table'),thead=node('thead'),header=node('tr'),tbody=node('tbody');
  for(const h of data.headers){const th=node('th',h);th.scope='col';header.append(th);}
  thead.append(header);table.append(thead);
  for(const row of data.rows.slice(0,36)){
   const tr=node('tr');for(const v of row)tr.append(node('td',v==null?'—':v));tbody.append(tr);
  }
  table.append(tbody);container.append(table);$('com-table').append(container);
  if(data.rows.length>36)$('com-table').append(node('p','Showing the first 36 rows. Download the report for the full detail.','es-muted'));
 }
 for(const [i,entry] of r.downloads.entries()){
  const local=URL.createObjectURL(entry.blob);urls.push(local);
  const filename=(synthetic?'sample-':'')+entry.name.replace(/[\\/\u0000-\u001f]/g,'-');
  const a=node('a',entry.label||'Download '+filename,i===0?'es-primary':'');
  a.href=local;a.download=filename;$('com-downloads').append(a);
 }
 $('com-result').hidden=false;
 $('com-result-title').focus({preventScroll:true});$('com-result-title').scrollIntoView({block:'nearest'});
 status.textContent=synthetic?'Synthetic sample completed.':'Report ready to download.';
}
function start(action,payload={}){
 stop();clearOutput();
 try{
  const instance=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  const ticket={worker:instance,timer:null};job=ticket;setControls();
  status.textContent=action==='sample'?'Opening synthetic sample files…':'Processing on this device…';
  ticket.timer=setTimeout(()=>{if(job===ticket){stop();status.textContent='Processing timed out. Try a smaller selection.';}},90000);
  instance.onmessage=async e=>{
   if(job!==ticket)return;
   const {error,progress,result,sample}=e.data;
   if(progress){status.textContent=progress;return;}
   if(error){stop();status.textContent=error;return;}
   if(sample){
    // Loading a sample image is asynchronous. Keep the controls busy until
    // the synthetic inputs are installed and the result worker is started.
    try{
     await clearInputs();
     if(job!==ticket)return;
     changing=true;synthetic=true;
     for(const f of spec.files??[])files[f.id]=sample.files?.[f.id]??[];
     for(const f of spec.fields??[])if(Object.hasOwn(sample.values??{},f.id)){
      const v=sample.values[f.id],n=$('field-'+f.id);
      if(f.type==='checkbox')n.checked=v===true||v==='true'||v==='on';else n.value=v??'';
     }
     await controller?.setFile(files.plan?.[0]??null);
     if(job!==ticket){changing=false;return;}
     if(sample.customState!==undefined)controller?.setState(sample.customState);
     changing=false;updateNames();runTool();
     if(job===ticket)stop();
    }catch(e){changing=false;if(job===ticket){stop();status.textContent=e.message;}}
    return;
   }
   stop();
   showResult(result);
  };
  instance.onerror=()=>{if(job===ticket){stop();status.textContent='Could not start the local engine.';}};
  instance.postMessage({id:spec.id,action,...payload});
 }catch(e){stop();status.textContent=e.message;}
}
function runTool(){
 for(const f of spec.files??[])if(!f.optional&&!selected(f).length){status.textContent='Choose a file for '+f.label+'.';$('file-'+f.id).focus();return;}
 const values=Object.create(null);
 for(const f of spec.fields??[]){
  const item=$('field-'+f.id);
  if(!item.checkValidity()){status.textContent='Check '+f.label+'.';item.reportValidity();return;}
  values[f.id]=f.type==='checkbox'?item.checked:item.value;
 }
 let customState=null;
 try{customState=controller?.getState()??null;}catch(e){status.textContent=e.message;return;}
 start('run',{files,values,customState});
}
form.onsubmit=e=>{e.preventDefault();if(!job)runTool();};
form.addEventListener('input',e=>{if(!changing&&e.target.id.startsWith('field-')){stop();clearOutput();status.textContent='Options updated. Run the report again.';}});
$('com-sample').onclick=()=>start('sample');
$('com-cancel').onclick=()=>{stop();status.textContent='Cancelled. Nothing was uploaded.';};
async function resetAll(message){stop();clearOutput();await clearInputs();status.textContent=message;}
$('com-clear').onclick=()=>void resetAll('Cleared. Add files or try the sample.');
window.addEventListener('pagehide',()=>{stop();clearOutput();});
setControls();
