// Enhance native sections without any changes to opt-in history or stored values.
const index=document.querySelector('#tool-index');
const fold=index?.querySelector('.fp-index-fold');
const jump=document.querySelector('[data-fp-index-jump]');
function revealFromHash(){
 const id=location.hash.slice(1);
 if(fold&&(id==='tool-index'||/^tool-index-[A-Z]$/.test(id)))fold.open=true;
 if(/^tool-index-[A-Z]$/.test(id))requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'start'}));
}
jump?.addEventListener('click',()=>{fold.open=true;fold.querySelector('summary').focus({preventScroll:true});});
addEventListener('hashchange',revealFromHash);revealFromHash();
index?.querySelector('.fp-alphabet')?.addEventListener('click',event=>{
 const href=event.target.closest('[data-fp-letter]')?.getAttribute('href');
 if(!href)return;
 requestAnimationFrame(()=>document.getElementById(href.slice(1))?.querySelector('h3')?.focus({preventScroll:true}));
});
for(const badge of document.querySelectorAll('[data-fp-count]')){
 const target=document.getElementById(badge.dataset.fpCount);
 if(!target)continue;
 const refresh=()=>{
  const count=target.querySelectorAll('a').length;
  badge.textContent=String(count);badge.hidden=!count;
  if(target.id==='yp-recent'&&!count){
   let enabled=false;try{enabled=localStorage.getItem('next-yorphives-recent-tools-enabled-v1')==='1';}catch{}
   const message=enabled?'No history yet. Open a supported tool to see it here.':'No recent tools. History is off by default.';
   const p=target.querySelector('p');if(p&&p.textContent!==message)p.textContent=message;
  }
 };
 new MutationObserver(refresh).observe(target,{childList:true});refresh();
}
const meta=document.querySelector('.fp-search-meta'),main=document.querySelector('.ft-main');
if(meta&&main){
 const place=()=>{const bar=main.querySelector('.yp-bar');if(bar&&!meta.contains(bar))meta.append(bar);};
 const watch=new MutationObserver(place);
 watch.observe(main,{subtree:true,childList:true});place();
 addEventListener('load',()=>{place();watch.disconnect();},{once:true});
}
