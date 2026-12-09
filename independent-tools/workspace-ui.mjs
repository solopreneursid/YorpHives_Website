import {pageOrder} from './core.mjs';
// Shared consumer workspace. No network calls, no injected HTML, no external assets.
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(label,fn)=>{const b=node('button',label,'ws-secondary');b.type='button';b.addEventListener('click',fn);return b;};
const size=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
const field=(form,name)=>form.elements.namedItem(name);
const change=e=>e.dispatchEvent(new Event('change',{bubbles:true}));
const imageTypes=new Set(['image/png','image/jpeg','image/webp','image/avif']);
async function bitmap(file,source=true){
 if(!file.size||file.size>40*1048576)throw Error('Preview unavailable for this file size.');
 if(source){const {staticImageHeader}=await import('./core.mjs');staticImageHeader(new Uint8Array(await file.arrayBuffer()));}
 else if(!imageTypes.has(file.type))throw Error('Unsupported image preview.');
 const b=await createImageBitmap(file);if(b.width*b.height>16000000){b.close();throw Error('Image preview exceeds pixel budget.');}return b;
}
function scaledCanvas(b,max=900){const c=node('canvas'),s=Math.min(1,max/Math.max(b.width,b.height));c.width=Math.max(1,Math.round(b.width*s));c.height=Math.max(1,Math.round(b.height*s));c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c;}
function percent(e,c){const r=c.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
function rectangles(c,base,draw,finish){
 let start=null;const ctx=c.getContext('2d');const redraw=()=>{ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(base,0,0);draw(ctx);};
 c.classList.add('ws-draw');c.addEventListener('pointerdown',e=>{if(e.button!==0)return;start=percent(e,c);c.setPointerCapture(e.pointerId);});
 c.addEventListener('pointermove',e=>{if(!start)return;const p=percent(e,c);redraw();ctx.strokeStyle='#e7a200';ctx.lineWidth=3;ctx.strokeRect(start.x*c.width,start.y*c.height,(p.x-start.x)*c.width,(p.y-start.y)*c.height);});
 c.addEventListener('pointerup',e=>{if(!start)return;const p=percent(e,c),a=start;start=null;const x=Math.min(a.x,p.x),y=Math.min(a.y,p.y),w=Math.abs(a.x-p.x),h=Math.abs(a.y-p.y);if(w>=.01&&h>=.01)finish({x,y,w,h});redraw();});
 c.addEventListener('pointercancel',()=>{start=null;redraw();});redraw();return redraw;
}
export function createWorkspace(form,{input,output,operation=()=>'',advanced=false}={}){
 const upload=input.parentElement;upload.classList.add('ws-drop');
 const prompt=node('p','Drag files here or choose from your device.','ws-hint');upload.prepend(prompt);
 const list=node('div',undefined,'ws-files'),source=node('div',undefined,'ws-source'),result=node('div',undefined,'ws-result');
 list.setAttribute('role','group');list.setAttribute('aria-label','Selected files');source.hidden=true;result.hidden=true;upload.after(list,source);output.before(result);
 let epoch=0,resultEpoch=0,disposed=false,previewListeners=new AbortController();
 function releasePreviewListeners(){previewListeners.abort();previewListeners=new AbortController();}
 function clearResult(){resultEpoch++;result.replaceChildren();result.hidden=true;}
 function readiness(on){form.dataset.previewBusy=String(on);form.dispatchEvent(new Event('workspace-readiness'));}
 function reset(){epoch++;releasePreviewListeners();readiness(false);clearResult();source.replaceChildren();source.hidden=true;list.replaceChildren();list.hidden=input.disabled;upload.hidden=input.disabled;}
 function setFiles(files){
  if(input.disabled||!files.length&&!input.files.length)return;
  if(!input.multiple&&files.length>1)files=files.slice(0,1);
  if(files.length>20){list.replaceChildren(node('p','Choose at most 20 files.','ws-hint'));return;}
  try{const transfer=new DataTransfer();for(const f of files)transfer.items.add(f);input.files=transfer.files;change(input);}catch{list.replaceChildren(node('p','Drag and drop is unavailable. Use the file picker.','ws-hint'));}
 }
 upload.addEventListener('dragover',e=>{if(input.disabled)return;e.preventDefault();upload.classList.add('ws-drag');});
 upload.addEventListener('dragleave',()=>upload.classList.remove('ws-drag'));
 upload.addEventListener('drop',e=>{e.preventDefault();upload.classList.remove('ws-drag');if(!input.disabled&&e.dataTransfer?.files.length)setFiles([...e.dataTransfer.files]);});
 function fileList(){
  const files=[...input.files];list.replaceChildren();list.hidden=input.disabled||!files.length;
  for(let i=0;i<files.length;i++){
   const row=node('div',undefined,'ws-file-row'),label=node('span',files[i].name+' · '+size(files[i].size));row.append(label);
   if(input.multiple&&files.length>1){const move=(delta)=>{const a=[...files];[a[i],a[i+delta]]=[a[i+delta],a[i]];setFiles(a);};const up=button('↑',()=>move(-1)),down=button('↓',()=>move(1));up.disabled=i===0;down.disabled=i===files.length-1;up.setAttribute('aria-label','Move '+files[i].name+' up');down.setAttribute('aria-label','Move '+files[i].name+' down');row.append(up,down);}
   const remove=button('Remove',()=>setFiles(files.filter((_,j)=>i!==j)));remove.setAttribute('aria-label','Remove '+files[i].name);row.append(remove);list.append(row);
  }
 }
 async function pdfControls(file,id,op){
  if(file.size>12*1048576)return;
  const p=await import('./vendor/pdf-lib.mjs');const doc=await p.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true});if(id!==epoch||disposed)return;
  const n=doc.getPageCount();if(!n||n>300)return;source.append(node('p',n+' pages · page selection is local.','ws-hint'));source.hidden=false;
  const selection=field(form,'selection');
  if(selection&&['select','rotate','pdf-remove-pages'].includes(op)){
   const grid=node('div',undefined,'ws-pages'),selected=[];
   const apply=()=>{selection.value=selected.join(',');change(selection);for(const b of grid.children)b.setAttribute('aria-pressed',String(selected.includes(Number(b.dataset.page))));};
   source.append(node('p',op==='select'?'Choose pages in the order you want them.':op==='rotate'?'Choose pages to rotate. No selection means all pages.':'Choose pages to delete.','ws-hint'));
   for(let i=1;i<=n;i++){const b=button('Page '+i,()=>{const at=selected.indexOf(i);if(at>=0)selected.splice(at,1);else selected.push(i);apply();});b.dataset.page=i;b.setAttribute('aria-pressed','false');grid.append(b);}
   source.append(grid,button('Select all',()=>{selected.splice(0,selected.length,...Array.from({length:n},(_,i)=>i+1));apply();}),button('Clear selection',()=>{selected.length=0;apply();}));
   // The original range input is still supported for long documents.
   selection.addEventListener('input',()=>{if(id!==epoch)return;let values=[];try{const s=selection.value.trim();if(s)values=[...new Set(pageOrder(s,n).map(i=>i+1))];}catch{}selected.splice(0,selected.length,...values);for(const b of grid.children)b.setAttribute('aria-pressed',String(selected.includes(Number(b.dataset.page))));},{signal:previewListeners.signal});
  }
  if(op==='pdf-form-filler'){
   const values=field(form,'values');if(!values)return;const fields=doc.getForm().getFields();if(fields.length>80){source.append(node('p','More than 80 fields; this document exceeds the supported form limit.'));return;}
   const container=node('div',undefined,'ws-pdf-fields');const data=Object.create(null);
   const sync=()=>{values.value=JSON.stringify(data,null,2);change(values);};
   for(const f of fields){const name=f.getName(),label=node('label',name);let control;
    if(f instanceof p.PDFTextField){control=node('input');control.value=f.getText()||'';control.maxLength=1800;}
    else if(f instanceof p.PDFCheckBox){control=node('input');control.type='checkbox';control.checked=f.isChecked();}
    else if(f instanceof p.PDFDropdown||f instanceof p.PDFOptionList||f instanceof p.PDFRadioGroup){control=node('select');control.append(new Option('Choose an option',''));for(const option of f.getOptions())control.append(new Option(option,option));}
    else continue;
    // No name: only explicitly edited values are serialized for the existing engine.
    control.addEventListener('change',()=>{if(control.tagName==='SELECT'&&!control.value)delete data[name];else data[name]=control.type==='checkbox'?control.checked:control.value;sync();});
    label.append(control);container.append(label);
   }
   source.append(node('h3','Fill detected fields'),container,node('p','Only fields you edit are changed. The advanced JSON input below is optional for manual entry.','ws-hint'));
  }
 }
 async function refresh(){
  releasePreviewListeners();const id=++epoch;clearResult();fileList();source.replaceChildren();source.hidden=true;const f=input.files[0],op=operation();if(!f||input.disabled){readiness(false);return;}
  readiness(true);
  try{
   if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){
    if(advanced&&op==='pdf-redaction'){const m=await import('./workspace-pdf-preview.mjs');if(id===epoch)await m.attachRedaction(source,form,f,()=>id===epoch&&!disposed);return;}
    if(!advanced)await pdfControls(f,id,op);return;
   }
   if(!/\.(png|jpe?g|webp)$/i.test(f.name)&&!imageTypes.has(f.type))return;
   const b=await bitmap(f);try{
    if(id!==epoch||disposed)return;const base=scaledCanvas(b),c=node('canvas');c.width=base.width;c.height=base.height;c.getContext('2d').drawImage(base,0,0);
    source.append(node('h3','Original'),node('p',b.width+' × '+b.height+' pixels · '+size(f.size),'ws-hint'),c);source.hidden=false;
    if(['image-cropper','image-privacy-redactor'].includes(op)){
     source.append(node('p','Drag across the image to select the region. Fine-tune with the percentage fields below.','ws-hint'));
     const coords=()=>['x','y','w','h'].map(k=>Number(field(form,k).value)/100);
     const redraw=rectangles(c,base,ctx=>{const [x,y,w,h]=coords();if([x,y,w,h].every(Number.isFinite)){ctx.fillStyle=op==='image-privacy-redactor'?'#000':'rgba(35,122,70,.22)';ctx.fillRect(x*c.width,y*c.height,w*c.width,h*c.height);ctx.strokeStyle='#e6aa20';ctx.lineWidth=3;ctx.strokeRect(x*c.width,y*c.height,w*c.width,h*c.height);}},r=>{
      const x=Math.min(99,Math.floor(r.x*100)),y=Math.min(99,Math.floor(r.y*100)),w=Math.max(1,Math.min(100-x,Math.ceil((r.x+r.w)*100)-x)),h=Math.max(1,Math.min(100-y,Math.ceil((r.y+r.h)*100)-y));
      for(const [k,v] of Object.entries({x,y,w,h}))field(form,k).value=String(v);change(field(form,'x'));
     });
     for(const k of ['x','y','w','h'])field(form,k).addEventListener('input',redraw,{signal:previewListeners.signal});
    }else if(advanced&&op==='scanner'){
     const corners=field(form,'corners');if(!corners)return;let points=[{x:.08,y:.08},{x:.92,y:.08},{x:.92,y:.92},{x:.08,y:.92}],drag=-1;
     const ctx=c.getContext('2d'),draw=()=>{ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(base,0,0);if(!corners.value)return;ctx.strokeStyle='#e6aa20';ctx.lineWidth=3;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x*c.width,p.y*c.height):ctx.moveTo(p.x*c.width,p.y*c.height));ctx.closePath();ctx.stroke();for(const p of points){ctx.fillStyle='#175b40';ctx.beginPath();ctx.arc(p.x*c.width,p.y*c.height,8,0,Math.PI*2);ctx.fill();}};
     const sync=()=>{corners.value=points.map(p=>Math.round(p.x*100)+','+Math.round(p.y*100)).join(' ');change(corners);draw();};
     source.append(button('Adjust corners manually',sync),button('Use automatic detection',()=>{corners.value='';change(corners);draw();}),node('p','Drag the nearest corner handle. Automatic mode does not use the manual rectangle.','ws-hint'));
     c.classList.add('ws-draw');c.addEventListener('pointerdown',e=>{if(e.button!==0||!corners.value)return;const p=percent(e,c);drag=points.reduce((best,q,i)=>Math.hypot(q.x-p.x,q.y-p.y)<Math.hypot(points[best].x-p.x,points[best].y-p.y)?i:best,0);c.setPointerCapture(e.pointerId);});
     c.addEventListener('pointermove',e=>{if(drag<0)return;points[drag]=percent(e,c);draw();});c.addEventListener('pointerup',()=>{if(drag>=0){drag=-1;sync();}});c.addEventListener('pointercancel',()=>{drag=-1;draw();});
    }
   }finally{b.close();}
  }catch(e){if(id===epoch){source.append(node('p','Preview unavailable. You can still use the file and settings controls.','ws-hint'));source.hidden=false;}}finally{if(id===epoch)readiness(false);}
 }
 input.addEventListener('change',()=>{
  // A new file must never inherit another document's redaction or field mapping.
  for(const name of ['areas','values','corners','selection']){
   const e=field(form,name);if(e)e.value='';
  }
  void refresh();
 });
 const opSelect=field(form,'operation');if(advanced&&opSelect?.tagName==='SELECT')opSelect.addEventListener('change',()=>void refresh());
 async function showResult(r,files=[...input.files]){
  const id=++resultEpoch;result.replaceChildren();result.hidden=false;const inputBytes=files.reduce((n,f)=>n+f.size,0),outputBytes=r.blob.size;
  result.append(node('h3','Your result'),node('p',(inputBytes?'Input '+size(inputBytes)+' → ':'')+'Output '+size(outputBytes)+(inputBytes?' · '+(outputBytes<=inputBytes?Math.round((1-outputBytes/inputBytes)*100)+'% smaller':Math.round((outputBytes/inputBytes-1)*100)+'% larger'):'')+(r.metTarget===false?' · Target not reached':''),'ws-hint'));
  if(imageTypes.has(r.blob.type)){try{const b=await bitmap(r.blob,false);try{if(id===resultEpoch&&!disposed){result.append(scaledCanvas(b));result.setAttribute('aria-label','Processed image preview');}}finally{b.close();}}catch{}}
  else if(/^(text\/plain|text\/csv|application\/json)/.test(r.blob.type)&&outputBytes<=65536){try{const text=await r.blob.text();if(id===resultEpoch&&!disposed)result.append(node('pre',text.slice(0,2000)+(text.length>2000?'\n… Preview truncated; download the complete result.':''),'ws-text'));}catch{}}
 }
 return {reset,refresh,clearResult,showResult,dispose(){disposed=true;reset();}};
}
