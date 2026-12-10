import {defaultCorners} from './scan-core.mjs';
const $=id=>document.getElementById(id),tool=document.body.dataset.studio;
const input=$('files'),drop=$('drop'),queue=$('queue'),form=$('options'),run=$('run'),cancel=$('cancel'),progress=$('progress'),result=$('result');
const names={'image-fit':'image-fit','photo-pdf':'photos','data-clean':'cleaned-table','document-scan':'document-scan'};
let files=[],active=null,urls=[],sourceUrl=null,sourceFile=null,corners=defaultCorners(),detector=null,detectTimer=null;
const mib=1024*1024;
const node=(tag,text)=>{const v=document.createElement(tag);if(text!==undefined)v.textContent=String(text);return v;};
const kb=n=>new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(n/1024)+' KB';
function setReady(){
 run.disabled=!files.length||active!==null||detector!==null;cancel.hidden=!active;
 if(tool==='document-scan')$('scan-auto').disabled=!sourceFile||Boolean(active||detector);
}
function stopDetection(){
 if(detector){detector.terminate();detector=null;clearTimeout(detectTimer);detectTimer=null;setReady();}
}
function changedCorners(){
 if(active)stop('Corners changed. Run again to scan the new selection.');
 if(detector){stopDetection();$('scan-feedback').textContent='Manual corners selected.';}
 paintCorners();clear();
}
function revoke(){for(const url of urls)URL.revokeObjectURL(url);urls=[];}
function clear(){revoke();$('detail').replaceChildren();result.hidden=true;}
function link(id,blob,name){const url=URL.createObjectURL(blob);urls.push(url);$(id).href=url;$(id).download=name;$(id).hidden=false;return url;}
function stop(message){
 if(active){clearTimeout(active.timer);active.worker.terminate();active=null;}
 if(message)progress.textContent=message;
 setReady();
}
function button(label,aria,fn){
 const b=node('button',label);b.type='button';b.setAttribute('aria-label',aria);b.addEventListener('click',fn);return b;
}
function drawQueue(){
 queue.replaceChildren();
 if(tool==='document-scan')showGuide();
 files.forEach((file,i)=>{
  const row=node('li'),item=node('div');item.className='es-file';
  item.append(node('strong',(i+1)+'. '+file.name),node('small',kb(file.size)));row.append(item);
  if(tool==='photo-pdf'){
   const move=(next)=>{[files[i],files[next]]=[files[next],files[i]];stop('Page order updated.');clear();drawQueue();queue.children[next]?.querySelector('button:not(:disabled)')?.focus();};
   const up=button('↑','Move page '+(i+1)+' up',()=>move(i-1)),down=button('↓','Move page '+(i+1)+' down',()=>move(i+1));
   up.disabled=i===0;down.disabled=i===files.length-1;row.append(up,down);
  }
  row.append(button('Remove','Remove '+file.name,()=>{files.splice(i,1);stop(files.length?'Ready to process.':'No files selected.');clear();drawQueue();(queue.children[Math.min(i,files.length-1)]?.querySelector('button')||input).focus();}));
  queue.append(row);
 });
 setReady();
}
function showGuide(){
 if(files[0]===sourceFile&&sourceUrl!==null)return;
 stopDetection();
 if(sourceUrl){$('scan-image').removeAttribute('src');URL.revokeObjectURL(sourceUrl);sourceUrl=null;}
 sourceFile=files[0]||null;
 $('scan-guide').hidden=!sourceFile;
 if(!sourceFile)return;
 sourceUrl=URL.createObjectURL(sourceFile);$('scan-image').src=sourceUrl;
 corners=defaultCorners();paintCorners();
 $('scan-feedback').textContent='Use the full-page outline, or adjust it to the paper edges before scanning.';
}
function paintCorners(){
 const polygon=$('scan-outline');
 if(!polygon)return;
 polygon.setAttribute('points',corners.map(p=>[p.x*100,p.y*100].join(',')).join(' '));
 for(const c of $('scan-overlay').querySelectorAll('[data-corner]')){
  const p=corners[Number(c.dataset.corner)];c.setAttribute('cx',p.x*100);c.setAttribute('cy',p.y*100);
 }
 for(const field of $('scan-fields').querySelectorAll('input')){
  if(document.activeElement!==field)field.value=(corners[Number(field.dataset.corner)][field.dataset.axis]*100).toFixed(1);
 }
}
if(tool==='document-scan'){
 for(const [i,name] of ['Top left','Top right','Bottom right','Bottom left'].entries()){
  const fieldset=node('fieldset');fieldset.append(node('legend',name));
  for(const [axis,title] of [['x','Horizontal %'],['y','Vertical %']]){
   const label=node('label',title),f=node('input');f.type='number';f.min='0';f.max='100';f.step='.1';f.required=true;f.dataset.corner=i;f.dataset.axis=axis;
   f.addEventListener('input',()=>{if(f.value!==''&&f.validity.valid){corners[i][axis]=Number(f.value)/100;changedCorners();}});
   label.append(f);fieldset.append(label);
  }
  $('scan-fields').append(fieldset);
 }
 const overlay=$('scan-overlay');let dragged=null;
 overlay.addEventListener('pointerdown',e=>{
  const c=e.target.closest('[data-corner]');if(!c||!e.isPrimary)return;
  dragged=Number(c.dataset.corner);overlay.setPointerCapture(e.pointerId);e.preventDefault();
 });
 overlay.addEventListener('pointermove',e=>{
  if(dragged===null||!e.isPrimary)return;
  const r=overlay.getBoundingClientRect();if(!r.width||!r.height)return;
  corners[dragged]={x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};changedCorners();
 });
 for(const e of ['pointerup','pointercancel','lostpointercapture'])overlay.addEventListener(e,()=>{dragged=null;});
 $('scan-reset').addEventListener('click',()=>{corners=defaultCorners();changedCorners();$('scan-feedback').textContent='Corners reset.';});
 $('scan-auto').addEventListener('click',()=>{
  if(!sourceFile||detector||active)return;
  let w;
  try{w=new Worker(new URL('./engine-worker.mjs',import.meta.url),{type:'module'});}catch{$('scan-feedback').textContent='Could not start the outline detector. Adjust the corners manually.';return;}
  detector=w;setReady();$('scan-feedback').textContent='Looking for the page outline…';
  const done=message=>{if(detector!==w)return;stopDetection();$('scan-feedback').textContent=message;};
  detectTimer=setTimeout(()=>done('No outline in time. Set the corners manually.'),12000);
  w.onmessage=({data})=>{
   if(detector!==w)return;
   if(data.result?.corners){corners=data.result.corners;paintCorners();clear();done('Suggested corners are shown. Check all four before scanning.');}
   else done(data.error||'Could not find a reliable outline. Adjust the corners manually.');
  };
  w.onerror=()=>done('Outline detection was unavailable. Adjust the corners manually.');
  w.postMessage({tool:'scan-detect',files:[sourceFile],settings:{}});
 });
}
function select(got){
 if(!got.length)return;
 const countLimit=tool==='photo-pdf'?20:1,sizeLimit=tool==='data-clean'?2*mib:12*mib;
 const next=countLimit===1?got:[...files,...got];
 if(next.length>countLimit||next.some(x=>x.size<1||x.size>sizeLimit)||next.reduce((sum,f)=>sum+f.size,0)>60*mib){
  $('file-error').textContent='Selection exceeds the file count or size limits shown above.';return;
 }
 $('file-error').textContent='';files=next;
 stop('Ready to process.');clear();drawQueue();
}
input.addEventListener('change',()=>{select([...input.files]);input.value='';});
drop.addEventListener('dragover',event=>{event.preventDefault();drop.classList.add('es-drag');});
drop.addEventListener('dragleave',()=>drop.classList.remove('es-drag'));
drop.addEventListener('drop',event=>{event.preventDefault();drop.classList.remove('es-drag');select([...(event.dataTransfer?.files||[])]);});
cancel.addEventListener('click',()=>stop('Cancelled. Your files are still selected.'));
form.addEventListener('change',()=>{if(active)stop('Options changed. Run again with the new settings.');clear();});
window.addEventListener('pagehide',()=>{stop();clear();stopDetection();if(sourceUrl){URL.revokeObjectURL(sourceUrl);sourceUrl=null;}});
window.addEventListener('pageshow',()=>{if(tool==='document-scan'&&files.length&&!sourceUrl)showGuide();});
function settings(){
 const v=new FormData(form);
 if(tool==='document-scan')return {corners,mode:v.get('mode'),limit:Number(v.get('limit')),format:v.get('scanFormat')};
 if(tool==='image-fit')return {target:Number(v.get('target'))*1024,format:v.get('format'),maxEdge:Number(v.get('maxEdge')),allowResize:v.has('allowResize')};
 if(tool==='photo-pdf')return {paper:v.get('paper'),orientation:v.get('orientation'),margin:Number(v.get('margin')),dpi:Number(v.get('dpi'))};
 return {delimiter:v.get('delimiter')==='tab'?'\t':v.get('delimiter'),trim:v.has('trim'),dropDuplicates:v.has('dropDuplicates'),dropBlank:v.has('dropBlank')};
}
function showTable(headers,rows,label){
 const frame=node('div'),tbl=node('table'),head=node('thead'),body=node('tbody'),line=node('tr');frame.className='es-table';frame.tabIndex=0;frame.setAttribute('role','region');frame.setAttribute('aria-label',label);
 for(const h of headers){const th=node('th',String(h).slice(0,100));th.scope='col';line.append(th);}
 head.append(line);for(const row of rows){const tr=node('tr');for(const value of row)tr.append(node('td',String(value).slice(0,240)));body.append(tr);}
 tbl.append(head,body);frame.append(tbl);return frame;
}
function show(output){
 $('summary').className='';$('result-title').textContent='Ready to download';$('report').hidden=true;
 if(tool==='image-fit'){
  const ext={'image/png':'png','image/webp':'webp','image/jpeg':'jpg'}[output.blob.type];
  $('download').textContent=output.targetMet?'Download image':'Download over-limit image';
  const url=link('download',output.blob,names[tool]+'.'+ext),img=node('img');
  img.src=url;img.alt='Processed image preview';img.decoding='async';$('detail').append(img);
  const source=' Original: '+kb(output.inputBytes)+' · '+output.inputWidth+' × '+output.inputHeight+' px.';
  $('summary').textContent=kb(output.blob.size)+' · '+output.width+' × '+output.height+' px · '+output.attempts+' encodes tested.'+source;
  if(!output.targetMet){$('result-title').textContent='File-size target not met';$('summary').className='es-alert';$('summary').textContent='Smallest result found: '+$('summary').textContent;}
 }else if(tool==='document-scan'){
  const ext=output.blob.type==='application/pdf'?'pdf':'png';
  $('download').textContent='Download scan';link('download',output.blob,'document-scan.'+ext);
  const img=node('img');img.alt='Straightened document scan';img.decoding='async';img.src=URL.createObjectURL(output.preview);urls.push(img.src);
  $('detail').append(img);$('summary').textContent=output.width+' × '+output.height+' px · '+kb(output.blob.size)+'. Check that all page edges are present.';
 }else if(tool==='photo-pdf'){
  $('download').textContent='Download PDF';link('download',output.blob,'photos.pdf');
  $('summary').textContent=output.pages+' '+(output.pages===1?'page':'pages')+' · '+kb(output.blob.size)+'. Pages are in the order shown above.';
 }else{
  const p=output.report;
  const tab=p.delimiter==='tab';
  $('download').textContent=tab?'Download cleaned TSV':'Download cleaned CSV';
  link('download',new Blob([output.csv],{type:tab?'text/tab-separated-values;charset=utf-8':'text/csv;charset=utf-8'}),tab?'cleaned-table.tsv':'cleaned-table.csv');
  link('report',new Blob([JSON.stringify(p,null,2)+'\n'],{type:'application/json'}),'column-profile.json');
  $('summary').textContent=p.outputRows+' of '+p.inputRows+' rows kept · '+p.duplicatesRemoved+' duplicates removed · '+p.blankRemoved+' blank rows removed · '+p.cellsTrimmed+' cells trimmed · '+p.protectedCells+' formula-like cells escaped on export.';
  $('detail').append(node('h3','Column profile'),showTable(['Column','Missing','Unique values','Numbers','Boolean','Text'],p.columns.map(x=>[x.name,x.missing,x.uniqueNonblank,x.types.number,x.types.boolean,x.types.text]),'Column profile'));
  $('detail').append(node('h3','Preview · first 12 rows, up to 12 columns'),showTable(output.header.slice(0,12),output.rows.map(row=>row.slice(0,12)),'Cleaned rows'));
 }
 result.hidden=false;
}
form.addEventListener('submit',event=>{
 event.preventDefault();if(!files.length||active||detector||!form.reportValidity())return;
 if(tool==='document-scan'){for(const input of $('scan-fields').querySelectorAll('input'))if(!input.reportValidity())return;}
 clear();progress.textContent='Processing on this device…';
 let worker;
 try{worker=new Worker(new URL('./engine-worker.mjs',import.meta.url),{type:'module'});}
 catch{progress.textContent='A local worker could not start in this browser.';return;}
 active={worker,timer:setTimeout(()=>stop('Processing took too long. Try fewer or smaller files.'),90000)};setReady();
 worker.onmessage=({data})=>{
  if(active?.worker!==worker)return;
  if(data.progress){progress.textContent=data.progress;return;}
  if(data.error){stop(data.error);return;}
  try{show(data.result);stop('Finished. See your result below.');}
  catch{clear();stop('The result could not be displayed.');}
 };
 worker.onerror=()=>{if(active?.worker===worker)stop('This browser could not run the local engine.');};
 try{worker.postMessage({tool,files,settings:settings()});}catch{stop('These files could not be opened by the local engine.');}
});
