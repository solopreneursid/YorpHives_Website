import {readSaved} from '/tools/save-tool.mjs';
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
for(const root of document.querySelectorAll('[data-yh-studios]')){
 const input=root.querySelector('#ys-search'),clear=root.querySelector('[data-ys-clear]'),status=root.querySelector('[data-ys-status]'),empty=root.querySelector('[data-ys-empty]');
 const buttons=[...root.querySelectorAll('[data-ys-filter]')];
 const groups=[...root.querySelectorAll('[data-ys-group]')];
 let filter='all';
 const params=new URL(location.href).searchParams;
 if(params.get('q'))input.value=params.get('q').slice(0,160);
 if(params.get('saved')==='1')filter='saved';
 const saved=()=>{try{return new Set(readSaved(localStorage))}catch{return new Set()}};
 function matches(query,text){return query.every(word=>norm(text).includes(word))}
 function update(){
  const query=norm(input.value).split(' ').filter(Boolean);const savedRoutes=saved();
  let total=0;
  for(const group of groups){
   let visible=0;
   const groupOk=filter==='all'||filter==='saved'||group.dataset.ysGroup===filter;
   for(const card of group.querySelectorAll('[data-ys-card]')){
    const actions=[...card.querySelectorAll('[data-ys-action]')];
    const groupMatch=matches(query,card.dataset.search);
    const isSaved=filter!=='saved'||actions.some(a=>savedRoutes.has(new URL(a.href,location.href).pathname.slice(1)))||[...savedRoutes].some(route=>card.dataset.search?.includes(route.split('/')[1]?.replaceAll('-',' ')));
    const visibleCard=groupOk&&isSaved&&groupMatch;
    card.hidden=!visibleCard;
    if(visibleCard)visible++;

   }
   group.hidden=!visible;
   total+=visible;
  }
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ysFilter===filter)));
  clear.hidden=!input.value;empty.hidden=total>0;
  status.textContent=total+' matching '+(total===1?'tool':'tools')+(query.length?' · search by individual operation':'');
 }
 let trigger=null;
 for(const button of root.querySelectorAll('[data-ys-open]')){
  const dialog=document.getElementById(button.dataset.ysOpen);
  if(!(dialog instanceof HTMLDialogElement))throw Error('Missing operation dialog');
  button.addEventListener('click',()=>{
   if(dialog.open)return;
   trigger=button;dialog.showModal();dialog.querySelector('[data-ys-close]').focus({preventScroll:true});
  });
  dialog.querySelector('[data-ys-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{if(trigger===button){button.focus({preventScroll:true});trigger=null;}});
 }
 input.addEventListener('input',update);
 input.addEventListener('keydown',e=>{if(e.key==='Escape'){input.value='';update()}});
 clear.addEventListener('click',()=>{input.value='';update();input.focus()});
 buttons.forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.ysFilter;update()}));
 window.addEventListener('storage',update);
 update();
}
