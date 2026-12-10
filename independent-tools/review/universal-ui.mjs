import {storeZip} from './zip-write.mjs';
import {countEvent,bindDownload} from './usage-metrics.mjs';
import {presets,validatePreset} from './conversion-presets.mjs';
import {limits,formats,routes,validBatch,detectFormat,availableTargets,noteFor,needsDocument,convertOne} from './universal-core.mjs';
const el=id=>document.getElementById(id),node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,handler)=>{const b=node('button',text,'uc-secondary');b.type='button';b.addEventListener('click',handler);return b;};
const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
const pair=document.querySelector('main[data-pair-from]')?.dataset;
const state={rows:[],busy:false,scanning:true,epoch:0,worker:null,controller:null,zipUrl:null,encoders:['jpg','png']};
const list=el('uc-files'),input=el('uc-input'),status=el('uc-status'),run=el('uc-run'),cancel=el('uc-cancel'),zip=el('uc-zip'),zipLink=el('uc-zip-link'),all=el('uc-all'),form=el('uc-form');
function revoke(row){if(row.url)URL.revokeObjectURL(row.url);if(row.previewUrl)URL.revokeObjectURL(row.previewUrl);row.previewUrl=null;row.url=null;row.result=null;row.deliveryName=null;}
function clearZip(){if(state.zipUrl)URL.revokeObjectURL(state.zipUrl);state.zipUrl=null;zipLink.hidden=true;zipLink.removeAttribute('href');}
function ready(){return state.rows.filter(r=>r.result);}
function setBusy(on){state.busy=on;render();}
function render(){
 const locked=state.busy||state.scanning;
 for(const id of ['uc-preset','uc-apply-preset','uc-export-preset','uc-import-preset'])el(id).disabled=locked;
 input.disabled=locked;run.disabled=locked||!state.rows.some(r=>r.to&&!r.result);cancel.disabled=!state.busy;zip.disabled=locked||!ready().length;el('uc-clear').disabled=locked||!state.rows.length;
 
 const compatible=state.rows.filter(r=>r.options.length);
 const common=compatible.length?compatible[0].options.filter(to=>compatible.every(r=>r.options.includes(to))):[];
 all.replaceChildren(new Option('Choose common output…',''),...common.map(to=>new Option(formats[to],to)));all.disabled=locked||!common.length;
 list.replaceChildren();
 for(const [i,r] of state.rows.entries()){
  const row=node('article',undefined,'uc-row'),title=node('div',undefined,'uc-file-info');
  title.append(node('strong',r.file.name),node('span',size(r.file.size)+' · '+(r.from?formats[r.from]:'Not supported'),'uc-muted'));
  row.append(title);
  if(r.options.length){
   const label=node('label','Convert to'),select=node('select');select.setAttribute('aria-label','Output format for '+r.file.name);for(const to of r.options)select.append(new Option(formats[to]+(to===r.from?' (re-encode)':''),to));select.value=r.to;select.disabled=locked;
   select.addEventListener('change',()=>{revoke(r);clearZip();r.to=select.value;r.error='';r.state='Ready';render();});label.append(select);row.append(label);
   const note=noteFor(r.from,r.to);if(note)row.append(node('p',note,'uc-note'));
  }
  const message=node('p',r.error||r.state||'Ready','uc-message');if(r.error)message.classList.add('uc-error');row.append(message);
  if(r.result){row.append(node('p',size(r.file.size)+' → '+size(r.result.blob.size)+(r.result.metTarget===false?' · Target not reached':''),'uc-muted'));if(r.result.note)row.append(node('p',r.result.note,'uc-note'));const name=r.deliveryName||r.result.filename;const a=node('a','Download '+name,'uc-download');a.href=r.url;a.download=name;bindDownload(a,()=> 'converter');if(r.deliveryName)row.append(node('p','WebP is packaged in a ZIP for Firefox download compatibility. Extract the original WebP file.','uc-note'));row.append(a);if(r.previewUrl){const details=node('details');details.append(node('summary','Preview image'));const img=node('img');img.src=r.previewUrl;img.alt='Converted image preview';img.loading='lazy';img.className='uc-result-preview';details.append(img);row.append(details);}}
  const remove=button('Remove',()=>{revoke(r);clearZip();state.rows.splice(i,1);render();});remove.setAttribute('aria-label','Remove '+r.file.name);remove.disabled=locked;row.append(remove);list.append(row);
 }
 el('uc-count').textContent=state.rows.length+' / '+limits.files+' files · '+size(state.rows.reduce((n,r)=>n+r.file.size,0));
 el('uc-empty').hidden=state.rows.length>0;
 const raster=['jpg','png','webp','avif'];
 el('uc-image-presets').hidden=!state.rows.some(r=>raster.includes(r.from)&&r.options.some(to=>raster.includes(to)));
 el('uc-image-settings').hidden=!state.rows.some(r=>['jpg','png','webp','avif'].includes(r.from)&&['jpg','png','webp','avif'].includes(r.to));
 el('uc-svg-settings').hidden=!state.rows.some(r=>r.from==='svg'&&r.to==='png');
 for(const e of el('uc-settings').querySelectorAll('input,select'))e.disabled=locked||Boolean(e.closest('[hidden]'));
}
async function add(files){
 if(state.busy||state.scanning||!files.length)return false;
 try{validBatch([...state.rows.map(r=>r.file),...files]);}catch(e){status.textContent=e.message;input.value='';return false;}
 state.scanning=true;status.textContent='Checking file formats locally…';render();
 try{
  for(const f of files){
   const row={file:f,from:null,to:null,options:[],state:'Ready',error:'',result:null,url:null};
   try{const d=await detectFormat(f);row.from=d.format;row.options=availableTargets(d.format,f.size,state.encoders);row.to=(pair&&row.from===pair.pairFrom&&row.options.includes(pair.pairTo)?pair.pairTo:row.options[0])||null;if(!row.to)row.error=d.format==='pdf'?'PDF input conversion is not enabled in this preview.':'No compatible output within the current size and browser limits.';}catch(e){row.error=String(e.message||e);}
   state.rows.push(row);
  }
  status.textContent=pair&&state.rows.some(r=>r.from!==pair.pairFrom)?'Some files differ from this shortcut. Review each detected format and selected output.':'Choose output formats and convert.';clearZip();
 }finally{state.scanning=false;input.value='';render();}
 return true;
}
function stop(){
 state.epoch++;if(state.worker){state.worker.terminate();state.worker=null;}state.controller?.abort();state.controller=null;
 for(const row of state.rows)if(row.state==='Converting…')row.state='Cancelled';state.busy=false;status.textContent='Cancelled. Completed downloads are retained.';render();
}
function work(data,epoch,report){
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL('./universal-worker.mjs',import.meta.url),{type:'module'});state.worker=w;
  const clean=()=>{clearTimeout(timer);w.terminate();if(state.worker===w)state.worker=null;};
  const timer=setTimeout(()=>{clean();reject(Error('Conversion time limit reached.'));},120000);
  const signal=state.controller?.signal;const abort=()=>{clean();reject(Error('Cancelled.'));};signal?.addEventListener('abort',abort,{once:true});
  const finish=(fn,value)=>{signal?.removeEventListener('abort',abort);clean();fn(value);};
  w.onerror=()=>finish(reject,Error('Local engine could not start.'));
  w.onmessage=({data:d})=>{if(epoch!==state.epoch)return finish(reject,Error('Cancelled.'));if(d.error)finish(reject,Error(d.error));else if(d.result)finish(resolve,d.result);else if(d.progress)report?.(d.progress);};
  try{w.postMessage(data);}catch(e){finish(reject,e);}
 });
}
function settings(){return {quality:el('uc-quality').value,maxEdge:el('uc-edge').value,target:el('uc-target').value,svgWidth:el('uc-svg-width').value,svgHeight:el('uc-svg-height').value};}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(state.busy||state.scanning||!form.reportValidity())return;
 const rows=state.rows.filter(r=>r.to&&!r.result);if(!rows.length)return;
 const opts=settings(),epoch=++state.epoch;state.controller=new AbortController();clearZip();for(const r of rows){revoke(r);r.error='';r.state='Queued';}setBusy(true);
 let total=ready().reduce((sum,r)=>sum+r.result.blob.size,0),done=0;
 for(const r of rows){
  if(epoch!==state.epoch)return;r.state='Converting…';countEvent('converter','attempt');status.textContent='Converting '+(done+1)+' of '+rows.length+'…';render();
  try{
   const result=needsDocument(r.from,r.to)?await convertOne(r.file,r.from,r.to,opts,()=>{},state.controller.signal):await work({kind:'convert',file:r.file,from:r.from,to:r.to,settings:opts},epoch,p=>{if(p.width&&p.height)status.textContent='Converting '+(done+1)+' of '+rows.length+' · '+p.width+' × '+p.height;});
   if(epoch!==state.epoch)return;if(total+result.blob.size>limits.output)throw Error('Batch output exceeds 48 MB. Download completed files and convert smaller batches.');
   let delivery=result.blob,name=result.filename;
   // Firefox's direct WebP attachment path repeatedly timed out in actual download acceptance.
   // Deliver a single-entry ZIP instead, preserving original output bytes and the mixed-batch result.
   if(r.to==='webp'&&/Firefox\//.test(navigator.userAgent)){delivery=new Blob([storeZip({[result.filename]:new Uint8Array(await result.blob.arrayBuffer())})],{type:'application/zip'});name=result.filename+'.zip';}
   if(epoch!==state.epoch)return;
   total+=result.blob.size;r.result=result;r.deliveryName=name===result.filename?null:name;r.url=URL.createObjectURL(new Blob([delivery],{type:'application/octet-stream'}));r.state='Complete';countEvent('converter','success');if(['image/png','image/jpeg','image/webp'].includes(result.blob.type)&&result.blob.size<=4*1048576)r.previewUrl=URL.createObjectURL(result.blob);
  }catch(e){if(epoch!==state.epoch)return;r.error=String(e?.message||e);r.state='Failed';countEvent('converter','failure');}done++;render();
 }
 if(epoch===state.epoch){state.controller=null;status.textContent=ready().length+' of '+state.rows.filter(r=>r.to).length+' conversions completed.';setBusy(false);}
});
zip.addEventListener('click',async()=>{
 if(state.busy||state.scanning||!ready().length)return;const epoch=++state.epoch;state.controller=new AbortController();clearZip();setBusy(true);status.textContent='Preparing ZIP locally…';
 try{const r=await work({kind:'zip',entries:ready().map(x=>({blob:x.result.blob,filename:x.result.filename}))},epoch);if(epoch!==state.epoch)return;state.zipUrl=URL.createObjectURL(new Blob([r.blob],{type:'application/octet-stream'}));zipLink.href=state.zipUrl;zipLink.download=r.filename;zipLink.hidden=false;status.textContent='ZIP ready. Download all completed files.';}
 catch(e){if(epoch===state.epoch)status.textContent=String(e.message||e);}finally{if(epoch===state.epoch){state.controller=null;setBusy(false);}}
});
input.addEventListener('change',()=>void add([...input.files]));
const drop=el('uc-drop');drop.addEventListener('dragover',e=>{e.preventDefault();if(!state.busy&&!state.scanning)drop.classList.add('uc-drag');});drop.addEventListener('dragleave',()=>drop.classList.remove('uc-drag'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('uc-drag');const files=[...e.dataTransfer.files];void encoderReady.then(()=>add(files));});
all.addEventListener('change',()=>{if(!all.value)return;for(const row of state.rows)if(row.options.includes(all.value)){revoke(row);row.to=all.value;row.state='Ready';row.error='';}clearZip();render();});
el('uc-settings').addEventListener('change',()=>{for(const r of state.rows){if(r.result){revoke(r);r.state='Ready';}}clearZip();render();});
el('uc-clear').addEventListener('click',()=>{for(const r of state.rows)revoke(r);state.rows=[];clearZip();status.textContent='Choose files to begin.';render();});
cancel.addEventListener('click',stop);
window.addEventListener('pagehide',()=>{stop();for(const r of state.rows)revoke(r);clearZip();});
render();
const encoderReady=(async()=>{try{const c=document.createElement('canvas');c.width=c.height=2;const b=await new Promise(r=>c.toBlob(r,'image/webp'));if(b?.type==='image/webp')state.encoders.push('webp');}catch{}state.scanning=false;render();})();
render();

const presetSelect=el('uc-preset'),presetStatus=el('uc-preset-status');
presetSelect.replaceChildren(...presets.map((p,i)=>new Option(p.name,String(i))));
function applyPreset(p){
 if(state.busy||state.scanning)return;
 p=validatePreset(p);el('uc-quality').value=p.quality;el('uc-edge').value=p.maxEdge;el('uc-target').value='';
 let count=0;
 for(const r of state.rows){if(!['jpg','png','webp','avif','heic'].includes(r.from))continue;if(r.options.includes(p.to)){revoke(r);r.to=p.to;r.state='Ready';r.error='';count++;}else if(r.result&&['jpg','png','webp','avif'].includes(r.to)){revoke(r);r.state='Ready';r.error='';}}
 clearZip();render();presetStatus.textContent=p.name+' applied to '+count+' compatible files. Other image outputs must be regenerated with the new settings.';
}
el('uc-apply-preset').addEventListener('click',()=>applyPreset(presets[Number(presetSelect.value)]));
el('uc-import-preset').addEventListener('change',async e=>{
 const file=e.target.files[0];try{if(!file||file.size>8192)throw Error('Choose a preset JSON under 8 KB.');applyPreset(validatePreset(JSON.parse(await file.text())));}catch(err){presetStatus.textContent=err.message;}finally{e.target.value='';}
});
el('uc-export-preset').addEventListener('click',()=>{
 try{const targets=[...new Set(state.rows.filter(r=>['jpg','png','webp'].includes(r.from)&&['jpg','png','webp'].includes(r.to)).map(r=>r.to))];if(targets.length!==1)throw Error('Select one common image output format before exporting.');
 const p=validatePreset({version:1,name:'Custom image preset',to:targets[0],quality:Number(el('uc-quality').value),maxEdge:Number(el('uc-edge').value)});
 if(el('uc-target').value)throw Error('Target-size settings are not portable in preset version 1.');
 const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/octet-stream'}));const a=node('a','Download preset','uc-download');a.href=url;a.download='conversion-preset.json';presetStatus.replaceChildren(a);setTimeout(()=>{URL.revokeObjectURL(url);if(a.isConnected)a.replaceWith('Preset link expired; export again.');},60000);
 }catch(err){presetStatus.textContent=err.message;}
});

import('./file-handoff.mjs').then(({receiveFiles})=>receiveFiles(async files=>{for(let i=0;state.scanning&&i<100;i++)await new Promise(r=>setTimeout(r,50));if(state.scanning||state.busy)throw Error('Converter not ready');if(!await add(files))throw Error('Files rejected');}));
