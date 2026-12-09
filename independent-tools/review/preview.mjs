import {countEvent,bindDownload} from './usage-metrics.mjs';
import {createWorkspace} from './workspace-ui.mjs';
import {catalog,pending} from './catalog.mjs';
const el=id=>document.getElementById(id);
const all=el('catalog'),section=el('workspace'),form=el('tool-form'),status=el('status'),link=el('download'),file=el('files'),fields=el('fields');
let current=null,active=null,objectUrl=null,category='All';
bindDownload(link,()=>current?.[0]);
const workspace=createWorkspace(form,{input:file,output:link,operation:()=>current?.[4]||''});
function clear(){workspace.clearResult();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;link.hidden=true;link.removeAttribute('href');}
function cancel(){if(active){const a=active;active=null;clearTimeout(a.timer);a.worker?.terminate();a.controller?.abort();}el('run').disabled=form.dataset.previewBusy==='true';el('cancel').disabled=true;}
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
 else{const {multiline,...attrs}=options;input=document.createElement(multiline?'textarea':'input');Object.assign(input,attrs);}
 input.name=name;l.append(input);fields.append(l);return input;}
function open(t){const save=el('save-current');if(save){save.hidden=false;import('/tools/save-tool.mjs').then(m=>{const route='tools/'+t[0]+'/';const read=()=>{try{return m.readSaved(localStorage).includes(route)}catch{return false}};const draw=()=>{save.textContent=read()?'♥ Saved tool':'♡ Save this tool';save.setAttribute('aria-pressed',String(read()));};save.onclick=()=>{try{m.toggleSaved(localStorage,route);draw();}catch{save.textContent='Saving unavailable';}};draw();}).catch(()=>{save.hidden=true;});}cancel();clear();current=t;form.reset();fields.replaceChildren();workspace.reset();status.textContent='';el('tool-title').textContent=t[1];el('tool-description').textContent=t[5];file.required=!['invoice-generator','quotation-generator','certificate-generator','business-proposal-generator','qr-code-generator','barcode-generator'].includes(t[4]);file.disabled=!file.required;file.parentElement.hidden=!file.required;file.multiple=['text-diff','spreadsheet-merger','merge','images-to-pdf','batch-image-converter','batch-file-renamer','duplicate-file-finder','batch-find-replace'].includes(t[4]);file.accept=t[3]==='pdf'||t[3]==='edit'?'.pdf,application/pdf':t[3]==='image'||t[3]==='media'?'image/jpeg,image/png,image/webp':t[3]==='office-pdf'?'.docx,.xlsx':'';
 let limit='Use test copies. File size limits apply.';
 if(t[3]==='image'){field('format','Output format',[['image/jpeg','JPEG'],['image/webp','WebP'],['image/png','PNG']]);field('maxEdge','Maximum edge (pixels)',{type:'number',min:64,max:6000,value:2400,required:true});field('quality','Quality (10–100)',{type:'number',min:10,max:100,value:85,required:true});field('target','Target KB (optional)',{type:'number',min:1,max:20480,value:t[0]==='image-compress'?'100':''});limit=t[4]==='smart'?'Smart mode tests sampled encodings at fixed output dimensions, up to 4 megapixels. Target is optional; JPEG flattens transparency.':'JPEG, PNG, WebP up to 20 MB; animated images not supported. JPEG flattens transparency.';
 }else if(t[3]==='svg'){file.accept='.svg,image/svg+xml';field('width','Width (pixels)',{type:'number',min:32,max:2048,value:512,required:true});field('height','Height (pixels)',{type:'number',min:32,max:2048,value:512,required:true});limit='Safe SVG subset only; external resources and active markup are rejected.';
 }else if(t[3]==='sheet'){
 file.accept='.xlsx';field('sheet','Worksheet number',{type:'number',min:1,max:100,value:1,required:true});limit='XLSX cached values only. Merging requires matching headers; formatting and formulas are not preserved.';
 }else if(t[3]==='replacement'){
 const op=t[4];const txt=(key,label,max=120,value='')=>field(key,label,{type:'text',maxLength:max,value,required:true});const area=(key,label,max=1800)=>field(key,label,{multiline:true,rows:4,maxLength:max,required:true});const num=(key,label,min,max,value)=>field(key,label,{type:'number',min,max,value,required:true});
 if(op.startsWith('image-')||op==='passport-photo-maker'){file.accept='image/jpeg,image/png,image/webp';limit='JPEG, PNG and WebP up to 12 MB and 16 megapixels. PNG output; originals unchanged.';}
 if(['image-cropper','image-privacy-redactor'].includes(op)){num('x','Left (%)',0,99,0);num('y','Top (%)',0,99,0);num('w','Width (%)',1,100,50);num('h','Height (%)',1,100,50);}
 if(op==='image-rotate-flip'){field('rotation','Rotation',[['0','0°'],['90','90°'],['180','180°'],['270','270°']]);field('flip','Reflection',[['none','None'],['horizontal','Horizontal'],['vertical','Vertical']]);}
 if(op==='image-watermark')txt('text','Watermark text');
 if(op==='passport-photo-maker'){num('width','Width in pixels',64,2000,413);num('height','Height in pixels',64,2000,531);limit='Fit and center on white canvas. Does not verify official biometric requirements.';}
 if(op.startsWith('pdf-')){file.accept='.pdf,application/pdf';limit='Unencrypted PDF up to 12 MB. Existing signatures may be invalidated.';}
 if(op==='pdf-visual-signature'){txt('text','Signature text',70);num('pageNumber','Page number',1,300,1);}
 if(op==='pdf-form-filler')area('values','Field name/value JSON object',6000);
 if(op==='zip-extractor'){file.accept='.zip';txt('entry','Exact file path inside ZIP',240);limit='Extract one file at a time. Use Inspect ZIP to obtain the exact entry path.';}
 if(['invoice-generator','quotation-generator'].includes(op)){txt('business','Business name',90);txt('client','Client name',90);txt('reference','Document number',45,'001');txt('currency','Currency code',3,'INR');txt('tax','Tax percentage',12,'0');area('items','One item per line: Description | Quantity | Unit price');limit='Printable ASCII text. Review all amounts and legal requirements before issuing.';}
 if(op==='certificate-generator'){txt('recipient','Recipient',95);txt('title','Achievement',85);txt('organization','Organization',100);area('detail','Details',220);txt('date','Date',45);limit='Printable Latin text; not an accredited credential.';}
 if(op==='business-proposal-generator'){txt('company','Company',95);txt('client','Client',95);txt('project','Project',120);area('overview','Overview',1500);area('deliverables','Deliverables',1800);area('timeline','Timeline',450);txt('currency','Currency',3,'INR');field('cost','Estimated budget (optional)',{type:'text',maxLength:18});limit='Printable ASCII text; review terms before sending.';}
 if(op==='qr-code-scanner'){file.accept='image/jpeg,image/png,image/webp';limit='Decode a QR image locally; links are never opened.';}
 if(op==='barcode-generator'){txt('text','Barcode text',100);field('barcodeFormat','Barcode format',[['CODE128','CODE128'],['CODE39','CODE39'],['EAN13','EAN-13']]);limit='Printable ASCII; EAN-13 requires 12 or 13 digits.';}
 if(op==='qr-code-generator'){area('text','Text or URL',1000);limit='Up to 1,000 UTF-8 bytes. QR PNG, medium error correction.';}
 if(op==='regex-tester'){txt('pattern','Regular expression',500);field('flags','Flags (gimsu)',{type:'text',maxLength:5,value:'g'});limit='Maximum 100,000 input characters; regex worker timeout 2 seconds.';}
 if(op==='text-diff')limit='Two UTF-8 text files. Up to 4,000 combined lines and one million line pairs.';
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
 el('limits').textContent=limit;all.hidden=true;el('pending').hidden=true;el('search').parentElement.hidden=true;el('categories').hidden=true;section.hidden=false;workspace.reset();section.focus();}
el('back').onclick=showCatalog;el('search').oninput=render;el('cancel').onclick=()=>{cancel();status.textContent='Cancelled.';};form.addEventListener('workspace-readiness',()=>{el('run').disabled=Boolean(active)||form.dataset.previewBusy==='true';});
const invalidate=()=>{cancel();clear();status.textContent='';};form.onchange=invalidate;form.addEventListener('input',invalidate);
form.onsubmit=async e=>{e.preventDefault();if(!current||active||form.dataset.previewBusy==='true')return;clear();const files=[...file.files];if(file.required&&!files.length)return;const metricId=current[0];countEvent(metricId,'attempt');const d=new FormData(form),kind=current[3],options={...Object.fromEntries(Array.from(d.entries()).filter(([k])=>k!=='files')),resampling:'quality',operation:current[4],selection:String(d.get('selection')||''),rotation:Number(d.get('rotation')||90),text:String(d.get('text')||''),format:d.get('format'),maxEdge:Number(d.get('maxEdge')),quality:Number(d.get('quality'))/100,target:d.get('target')?Number(d.get('target'))*1024:null,seconds:Number(d.get('seconds')),prefix:String(d.get('prefix')||'file'),find:String(d.get('find')||''),replacement:String(d.get('replacement')||''),caseMode:String(d.get('caseMode')||'upper')};
 const a={timer:null};active=a;el('run').disabled=true;el('cancel').disabled=false;status.textContent='Processing on this device…';a.timer=setTimeout(()=>{if(active===a){countEvent(metricId,'failure');cancel();status.textContent='Processing time limit reached.';}},options.operation==='regex-tester'?2000:120000);
 function done(r){if(active!==a)return;cancel();objectUrl=URL.createObjectURL(r.blob);link.href=objectUrl;link.download=r.filename;link.hidden=false;countEvent(metricId,'success');void workspace.showResult(r,files);status.textContent=r.note||('Output: '+r.blob.size+' bytes'+(r.original?' · Original retained':r.metTarget===false?' · Target not reached':'')+(r.metrics?' · SSIM '+r.metrics.ssim.toFixed(4)+' · PSNR '+r.metrics.psnr.toFixed(1)+' dB':'')+'.');}
 function fail(e){if(active===a){countEvent(metricId,'failure');cancel();status.textContent=String(e?.message||e||'Processing failed.');}}
 try{if(kind==='svg'){const m=await import('./svg-raster.mjs');done(await m.rasterSvg(files[0],options));return;}if(kind==='sheet'){const m=await import('./spreadsheet-engine.mjs');done(await m.spreadsheet(files,options));return;}if(kind==='office-pdf'){a.controller=new AbortController();const m=await import('./office-pdf.mjs');done(await m.officeContentPdf(files[0],{...options,signal:a.controller.signal}));return;}
 a.worker=new Worker(new URL('./preview-worker.mjs',import.meta.url),{type:'module'});a.worker.onerror=()=>fail('Could not start local engine.');a.worker.onmessage=({data})=>{if(active!==a)return;if(data.error)fail(data.error);else if(data.result)done(data.result);else if(data.progress)status.textContent='Processing…';};a.worker.postMessage({kind,files,options});
 }catch(e){fail(e);}
};
for(const [name,reason] of pending){const li=document.createElement('li');li.textContent=name+' — '+reason;el('pending-list').append(li);}
window.addEventListener('pagehide',()=>{cancel();clear();});render();
const direct=/^\/tools\/([a-z0-9-]+)\/?(?:index\.html)?$/.exec(location.pathname);if(direct){const tool=catalog.find(t=>t[0]===direct[1]);if(tool)open(tool);}

if(direct&&current){import('./file-handoff.mjs').then(({receiveFiles})=>receiveFiles(async files=>{if(file.disabled||(!file.multiple&&files.length!==1))throw Error('Incompatible selection');const dt=new DataTransfer();for(const f of files)dt.items.add(f);file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));}));}
