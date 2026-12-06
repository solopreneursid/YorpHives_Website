import {catalog,pending} from './catalog.mjs';
const el=id=>document.getElementById(id);
const all=el('catalog'),section=el('workspace'),form=el('tool-form'),status=el('status'),link=el('download'),file=el('files'),fields=el('fields');
let current=null,active=null,objectUrl=null,category='All';
function clear(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;link.hidden=true;link.removeAttribute('href');}
function cancel(){if(active){const a=active;active=null;clearTimeout(a.timer);a.worker?.terminate();a.controller?.abort();}el('run').disabled=false;el('cancel').disabled=true;}
function showCatalog(){if(location.pathname.startsWith('/tools/')){location.assign('/tools/');return;}cancel();clear();current=null;section.hidden=true;all.hidden=false;el('pending').hidden=false;el('search').parentElement.hidden=false;el('categories').hidden=false;}
function button(text,handler){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=handler;return b;}
const cats=['All',...new Set(catalog.map(x=>x[2]))];
for(const c of cats){const b=button(c,()=>{category=c;render();});b.dataset.category=c;el('categories').append(b);}
function render(){const q=el('search').value.trim().toLowerCase();all.replaceChildren();
 for(const t of catalog.filter(t=>(category==='All'||t[2]===category)&&t.join(' ').toLowerCase().includes(q))){
  const b=button('',()=>open(t));b.className='card';b.dataset.tool=t[0];const title=document.createElement('strong'),desc=document.createElement('span');title.textContent=t[1];desc.textContent=t[5];b.append(title,desc);all.append(b);
 }
 if(!all.children.length)all.textContent='No matching tools.';
 for(const b of el('categories').children)b.setAttribute('aria-pressed',String(b.dataset.category===category));
}
function field(name,label,options){const l=document.createElement('label');l.textContent=label;let input;
 if(Array.isArray(options)){input=document.createElement('select');for(const [value,text] of options){const o=document.createElement('option');o.value=value;o.textContent=text;input.append(o);}}
 else{input=document.createElement('input');Object.assign(input,options);}
 input.name=name;l.append(input);fields.append(l);return input;}
function open(t){const save=el('save-current');if(save){save.hidden=false;import('/tools/save-tool.mjs').then(m=>{const route='tools/'+t[0]+'/';const read=()=>{try{return m.readSaved(localStorage).includes(route)}catch{return false}};const draw=()=>{save.textContent=read()?'♥ Saved tool':'♡ Save this tool';save.setAttribute('aria-pressed',String(read()));};save.onclick=()=>{try{m.toggleSaved(localStorage,route);draw();}catch{save.textContent='Saving unavailable';}};draw();}).catch(()=>{save.hidden=true;});}cancel();clear();current=t;form.reset();fields.replaceChildren();status.textContent='';el('tool-title').textContent=t[1];el('tool-description').textContent=t[5];file.multiple=['merge','images-to-pdf','batch-image-converter','batch-file-renamer','duplicate-file-finder','batch-find-replace'].includes(t[4]);file.accept=t[3]==='pdf'||t[3]==='edit'?'.pdf,application/pdf':t[3]==='image'||t[3]==='media'?'image/jpeg,image/png,image/webp':t[3]==='office-pdf'?'.docx,.xlsx':'';
 let limit='Use test copies. File size limits apply.';
 if(t[3]==='image'){field('format','Output format',[['image/jpeg','JPEG'],['image/webp','WebP'],['image/png','PNG']]);field('maxEdge','Maximum edge (pixels)',{type:'number',min:64,max:6000,value:2400,required:true});field('quality','Quality (10–100)',{type:'number',min:10,max:100,value:85,required:true});field('target','Target KB (optional)',{type:'number',min:1,max:20480,value:t[0]==='image-compress'?'100':''});limit=t[4]==='smart'?'Smart mode tests sampled encodings at fixed output dimensions, up to 4 megapixels. Target is optional; JPEG flattens transparency.':'JPEG, PNG, WebP up to 20 MB; animated images not supported. JPEG flattens transparency.';
 }else if(t[3]==='studio'){
 const op=t[4];if(['pdf-remove-pages','pdf-page-counter','pdf-flatten'].includes(op)){file.accept='.pdf,application/pdf';limit='PDF up to 12 MB and 300 pages. Edits may invalidate signatures.';}
 if(['pdf-remove-pages','csv-column-extractor'].includes(op))field('selection',op==='pdf-remove-pages'?'Pages to delete, e.g. 2,4-5':'Columns to export, e.g. 3,1-2',{type:'text',required:true,maxLength:4096});
 if(['images-to-pdf','batch-image-converter'].includes(op)){file.accept='image/jpeg,image/png,image/webp';limit='Up to 12 images, 8 MB each and 30 MB total. Images to PDF uses JPEG and flattens transparency.';}
 if(op==='batch-image-converter'){field('format','Output format',[['image/jpeg','JPEG'],['image/webp','WebP'],['image/png','PNG']]);field('maxEdge','Maximum edge (pixels)',{type:'number',min:64,max:6000,value:2400,required:true});field('quality','Quality (10–100)',{type:'number',min:10,max:100,value:85,required:true});}
 if(op==='batch-file-renamer')field('prefix','Filename prefix',{type:'text',value:'file',maxLength:32,required:true});
 if(['batch-find-replace','text-find-replace'].includes(op)){field('find','Find text',{type:'text',maxLength:200,required:true});field('replacement','Replace with (empty allowed)',{type:'text',maxLength:200});}
 if(op==='case-converter')field('caseMode','Output case',[['upper','Uppercase'],['lower','Lowercase']]);
 if(['batch-file-renamer','duplicate-file-finder','batch-find-replace'].includes(op))limit='Up to 20 files, 12 MB each and 30 MB total. Originals are never changed.';
 if(['csv-cleaner','csv-column-extractor','word-counter','case-converter','text-find-replace'].includes(op))limit='UTF-8 text up to 2 MB.';
 }else if(t[3]==='pdf'){if(['select','rotate'].includes(t[4]))field('selection','Pages, e.g. 3,1-2',{type:'text',maxLength:4096,required:t[4]==='select'});if(t[4]==='rotate')field('rotation','Rotate by degrees',[['90','90'],['180','180'],['270','270']]);limit='Up to 12 PDFs, 40 MB total, 300 output pages. Changes may invalidate signatures or lose document-wide features.';
 }else if(t[3]==='edit'){if(t[4]==='watermark')field('text','Watermark (ASCII)',{type:'text',maxLength:120,required:true});limit='Up to 20 MB. Changes may invalidate signatures. Metadata clearing is not sanitization.';
 }else if(t[3]==='media'){field('seconds','Duration in seconds',{type:'number',min:1,max:5,value:2,required:true});limit='VP8 IVF is not MP4. Requires WebCodecs support.';
 }else if(t[3]==='office-pdf')limit='Up to 2 MB. Printable ASCII only. Does not preserve original layouts, charts, images or formulas.';
 else if(t[4]==='csv-xlsx')limit='UTF-8 CSV, up to 2 MB. All cells are text, including formulas.';
 else limit='UTF-8 text up to 2 MB; binary files up to 8 MB.';
 el('limits').textContent=limit;all.hidden=true;el('pending').hidden=true;el('search').parentElement.hidden=true;el('categories').hidden=true;section.hidden=false;section.focus();}
el('back').onclick=showCatalog;el('search').oninput=render;el('cancel').onclick=()=>{cancel();status.textContent='Cancelled.';};form.onchange=()=>{cancel();clear();status.textContent='';};
form.onsubmit=async e=>{e.preventDefault();if(!current||active)return;clear();const files=[...file.files];if(!files.length)return;const d=new FormData(form),kind=current[3],options={resampling:'quality',operation:current[4],selection:String(d.get('selection')||''),rotation:Number(d.get('rotation')||90),text:String(d.get('text')||''),format:d.get('format'),maxEdge:Number(d.get('maxEdge')),quality:Number(d.get('quality'))/100,target:d.get('target')?Number(d.get('target'))*1024:null,seconds:Number(d.get('seconds')),prefix:String(d.get('prefix')||'file'),find:String(d.get('find')||''),replacement:String(d.get('replacement')||''),caseMode:String(d.get('caseMode')||'upper')};
 const a={timer:null};active=a;el('run').disabled=true;el('cancel').disabled=false;status.textContent='Processing on this device…';a.timer=setTimeout(()=>{if(active===a){cancel();status.textContent='Processing time limit reached.';}},120000);
 function done(r){if(active!==a)return;cancel();objectUrl=URL.createObjectURL(r.blob);link.href=objectUrl;link.download=r.filename;link.hidden=false;status.textContent=r.note||('Output: '+r.blob.size+' bytes'+(r.original?' · Original retained':r.metTarget===false?' · Target not reached':'')+(r.metrics?' · SSIM '+r.metrics.ssim.toFixed(4)+' · PSNR '+r.metrics.psnr.toFixed(1)+' dB':'')+'.');}
 function fail(e){if(active===a){cancel();status.textContent=String(e?.message||e||'Processing failed.');}}
 try{if(kind==='office-pdf'){a.controller=new AbortController();const m=await import('./office-pdf.mjs');done(await m.officeContentPdf(files[0],{...options,signal:a.controller.signal}));return;}
 a.worker=new Worker(new URL('./preview-worker.mjs',import.meta.url),{type:'module'});a.worker.onerror=()=>fail('Could not start local engine.');a.worker.onmessage=({data})=>{if(active!==a)return;if(data.error)fail(data.error);else if(data.result)done(data.result);else if(data.progress)status.textContent='Processing…';};a.worker.postMessage({kind,files,options});
 }catch(e){fail(e);}
};
for(const [name,reason] of pending){const li=document.createElement('li');li.textContent=name+' — '+reason;el('pending-list').append(li);}
window.addEventListener('pagehide',()=>{cancel();clear();});render();
const direct=/^\/tools\/([a-z0-9-]+)\/?(?:index\.html)?$/.exec(location.pathname);if(direct){const tool=catalog.find(t=>t[0]===direct[1]);if(tool)open(tool);}
