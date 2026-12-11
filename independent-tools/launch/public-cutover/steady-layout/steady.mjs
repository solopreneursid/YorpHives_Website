// Interface-only dialogs. Existing chooser detection, file handoff, and storage stay in their source modules.
const triggerFK=new WeakMap();
function openPanel(panel,owner){
 if(!panel||panel.open||document.querySelector('dialog[open]'))return;
 triggerFK.set(panel,owner);
 panel.showModal();
 panel.querySelector('[data-st-close]')?.focus({preventScroll:true});
}
for(const btn of document.querySelectorAll('[data-st-open]')){
 const panel=document.getElementById(btn.dataset.stOpen);
 btn.addEventListener('click',()=>openPanel(panel,btn));
}
for(const panel of document.querySelectorAll('dialog.st-drawer')){
 panel.querySelector('[data-st-close]')?.addEventListener('click',()=>panel.close());
 panel.addEventListener('click',fn);
 function fn(e){
  if(e.target!==panel)return;
  const b=panel.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close();
 }
 panel.addEventListener('close',()=>{
  const owner=triggerFK.get(panel),input=document.getElementById('yp-input');
  const fallback=panel.id==='st-file'?input:null;
  if(document.activeElement===document.body||panel.contains(document.activeElement))
   (owner&&!owner.disabled?owner:fallback)?.focus({preventScroll:true});
 });
}
const file=document.getElementById('yp-input');
const clear=document.getElementById('yp-clear');
const view=document.querySelector('.st-file-trigger');
const panel=document.getElementById('st-file');
if(file&&clear&&view&&panel){
 const start=()=>{view.disabled=false;openPanel(panel,file);};
 file.addEventListener('change',()=>{if(file.files?.length)start();},{capture:true});
 document.getElementById('yp-drop').addEventListener('drop',e=>{if(e.dataTransfer?.files.length)start();},{capture:true});
 document.addEventListener('paste',e=>{
  const current=document.activeElement;
  if(!e.clipboardData?.files.length||current?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(current?.tagName||''))return;
  if(!document.querySelector('dialog[open]'))start();
 });
 clear.addEventListener('click',()=>{view.disabled=true;panel.close();});
}
