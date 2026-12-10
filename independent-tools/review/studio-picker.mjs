import {readSaved,toggleSaved} from '/tools/save-tool.mjs';
import {getTool,searchTools} from '/productivity-core.mjs';
import {commercial} from '/commercial/specs.mjs';
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const storage=()=>{try{return localStorage;}catch{return null;}};
const key=id=>'tools/'+id+'/';
const priorStudios=document.body.dataset.engineStudio==='true'
 ? (await import('/engine-studio/specs.mjs')).studios.map(s=>({...s,newStudio:true,path:new URL('../engine-studio/'+s.id+'/',import.meta.url).pathname}))
 : [];
const newStudios=[...priorStudios,...commercial];
for(const root of document.querySelectorAll('[data-yh-studios]')){
 const input=root.querySelector('#ys-search'),clear=root.querySelector('[data-ys-clear]'),status=root.querySelector('[data-ys-status]'),empty=root.querySelector('[data-ys-empty]');
 const result=root.querySelector('[data-ft-search-results]'),list=root.querySelector('[data-ft-result-list]'),title=root.querySelector('#ft-search-results');
 const directory=root.querySelector('#ft-directory-title'),emptyCopy=root.querySelector('[data-ft-empty-copy]');
 const buttons=[...document.querySelectorAll('[data-ys-filter],[data-ft-filter]')],groups=[...root.querySelectorAll('[data-ys-group]')];
 const allowed=new Map(groups.map(group=>[group.dataset.ysGroup,new Set([...group.querySelectorAll('[data-engine]')].map(link=>link.dataset.engine))]));
 const chrome=[...root.querySelectorAll('[data-ft-home]')];
 const params=new URL(location.href).searchParams;
 const defaultFilter=document.body.dataset.ftDefault||'all',requested=params.get('category');
 let filter=params.get('saved')==='1'?'saved':requested==='all'||allowed.has(requested)?requested:defaultFilter;
 if(params.get('q'))input.value=params.get('q').slice(0,160);
 function matches(query,text){return query.every(word=>norm(text).includes(word));}
 const filterId=button=>button.dataset.ftFilter||button.dataset.ysFilter;
 function pin(id,label){const b=make('button','☆','ft-pin');b.type='button';b.dataset.ftPin=id;b.setAttribute('aria-label','Save '+label);return b;}
 function paintPin(b,saved){
  const id=b.dataset.ftPin,t=getTool(id),on=saved.has(key(id));
  b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Remove favorite: ':'Save ')+(t?.title||id));b.textContent=on?'★':'☆';
 }
 function update(){
  const query=norm(input.value).split(' ').filter(Boolean),saved=new Set(readSaved(storage()));
  let total=0;
  for(const group of groups){
   let visible=0;
   const groupOk=filter==='all'||filter==='saved'||group.dataset.ysGroup===filter;
   for(const card of group.querySelectorAll('[data-ys-card]')){
    const actions=[...card.querySelectorAll('[data-engine]')];
    const isSaved=filter!=='saved'||actions.some(a=>saved.has(key(a.dataset.engine)));
    const visibleCard=groupOk&&isSaved&&matches(query,card.dataset.search);
    card.hidden=!visibleCard;
    if(visibleCard)visible++;
   }
   group.hidden=!visible;total+=visible;
  }
  let hits=[];
  if(query.length){
   const category={pdf:'PDF',images:'Image',data:'Data'}[filter];
   const built=newStudios.filter(s=>(filter==='all'||s.category===category||filter==='business'&&s.commerce||filter==='saved'&&s.commerce&&saved.has(key(s.id)))&&matches(query,[s.title,s.description,s.keywords].join(' ')));
   hits=[...built,...searchTools(input.value).filter(t=>!t.newStudio&&(filter==='all'||(filter==='saved'?saved.has(key(t.id)):allowed.get(filter)?.has(t.id))))];
  }
  else if(filter==='saved'){hits=[...saved].map(p=>getTool(p.split('/')[1])).filter(Boolean);}
  if(result){
   result.hidden=!hits.length;
   title.textContent=filter==='saved'?(query.length?'Matching favorites':'Saved tools'):'Open a matching tool';
   const active=document.activeElement?.closest?.('[data-ft-result-list] [data-ft-pin]')?.dataset.ftPin;
   list.replaceChildren();
   for(const t of hits){
    const card=make('div',undefined,'ft-result'),a=make('a',t.title);
    a.href=t.path;a.append(make('small',t.category+(t.newStudio?' · New workspace':'')));card.append(a);if(!t.newStudio||t.commerce)card.append(pin(t.id,t.title));list.append(card);
   }
   if(active){
    const newFocus=[...list.querySelectorAll('[data-ft-pin]')].find(b=>b.dataset.ftPin===active);
    (newFocus||input).focus({preventScroll:true});
   }
  }
  chrome.forEach(node=>{node.hidden=Boolean(query.length||filter!=='all');});
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(filterId(b)===filter)));
  for(const b of root.querySelectorAll('[data-ft-pin]'))paintPin(b,saved);
  if(directory){
   directory.closest('.ft-directory-head').hidden=filter==='business'&&total>0;
   if(filter==='all'){directory.replaceChildren('Pick a ',make('em','category.'));}
   else directory.textContent=filter==='saved'?'Saved workspaces':groups.find(g=>g.dataset.ysGroup===filter)?.querySelector('h2')?.textContent||'Browse tools';
  }
  clear.hidden=!input.value;
  empty.hidden=total>0||hits.length>0;
  if(emptyCopy)emptyCopy.textContent=filter==='saved'&&!query.length?'Star a tool in the directory to keep it here.':'Try a simpler search or choose another category.';
  status.textContent=total+' matching '+(total===1?'task card':'task cards')+(hits.length?' · '+hits.length+' direct '+(hits.length===1?'tool':'tools'):'');
 }
 root.addEventListener('click',event=>{
  const b=event.target.closest('[data-ft-pin]');if(!b)return;
  if(toggleSaved(storage(),key(b.dataset.ftPin))===null){status.textContent='Saving is unavailable in this browser.';return;}
  update();window.dispatchEvent(new Event('yh-favorites-change'));
 });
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
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){input.value='';update();}
  if(e.key==='Enter'&&list?.querySelector('a')){e.preventDefault();location.assign(list.querySelector('a').href);}
  if(e.key==='ArrowDown'&&list?.querySelector('a')){e.preventDefault();list.querySelector('a').focus();}
 });
 clear.addEventListener('click',()=>{input.value='';update();input.focus();});
 buttons.forEach(b=>b.addEventListener('click',()=>{
  filter=filterId(b);update();
  const url=new URL(location.href);url.searchParams.delete('saved');
  if(filter==='saved'){url.searchParams.set('saved','1');url.searchParams.delete('category');}
  else if(filter===defaultFilter)url.searchParams.delete('category');
  else url.searchParams.set('category',filter);
  if(!input.value)url.searchParams.delete('q');
  if(url.hash==='#ys-group-business'&&filter!=='business')url.hash='';
  history.replaceState(history.state,'',url);
  const target=filter==='business'?root.querySelector('[data-ys-group=business]:not([hidden])'):directory;
  if(b.hasAttribute('data-ft-filter'))target?.scrollIntoView({block:'start'});
 }));
 window.addEventListener('storage',update);
 window.addEventListener('pageshow',update);
 update();
 if(filter==='business'&&location.hash==='#ys-group-business'){
  requestAnimationFrame(()=>root.querySelector('[data-ys-group=business]:not([hidden])')?.scrollIntoView({block:'start'}));
 }
}
