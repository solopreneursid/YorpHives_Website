// The same two navigation surfaces as the homepage, with no data collection.
const toggle=document.getElementById('yhui-menu-toggle');
const menu=document.getElementById('yhui-mobile-menu');
const mq=matchMedia('(max-width:760px)');
if(toggle&&menu){
 const icon=toggle.querySelector('use');
 function setOpen(open,focus=false){
  menu.hidden=!open;
  document.body.classList.toggle('yhui-menu-open',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'Close menu':'Open menu');
  icon?.setAttribute('href',open?'#yhui-i-close':'#yhui-i-menu');
  if(focus)toggle.focus();
 }
 toggle.addEventListener('click',()=>setOpen(menu.hidden));
 menu.addEventListener('click',e=>{if(e.target.closest('a'))setOpen(false);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden)setOpen(false,true);});
 mq.addEventListener('change',()=>{if(!mq.matches)setOpen(false);});
 addEventListener('pageshow',()=>setOpen(false));
}
const yr=document.querySelector('[data-yhui-year]');
if(yr)yr.textContent=String(new Date().getFullYear());
if(document.body.dataset.yhSiteTools==='directory'){
 // Keep settings available without pushing the hero down below the fold.
 function placeSettings(){
  const bar=document.querySelector('.ft-main > .yp-bar');
  const search=document.querySelector('.ft-search');
  if(bar&&search&&!search.contains(bar)){search.append(bar);return true;}
  return false;
 }
 if(!placeSettings()){
  const observer=new MutationObserver(()=>{if(placeSettings())observer.disconnect();});
  const main=document.querySelector('.ft-main');
  if(main)observer.observe(main,{childList:true});
  addEventListener('load',()=>observer.disconnect(),{once:true});
 }
}
