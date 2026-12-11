// The showcase reads the same registry as the Free Tools directory and only
// public portfolio entries. No private project discovery or third-party reads.
import {qualifiedProducts} from './product-policy.mjs';

export const SIZE=6;
const toolRoute=/^\/tools\/workbench\/(?:tools|commercial|engine-studio)\/[a-z0-9][a-z0-9-]*\/$/;
const clean=value=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
export const summarize=text=>{
 const line=clean(text);
 const sentence=line.match(/^.{28,110}?[.!?](?=\s|$)/u)?.[0];
 if(sentence)return sentence;
 if(line.length<=112)return line;
 return line.slice(0,110).replace(/\s+\S*$/u,'').replace(/[,;:]+$/u,'')+'…';
};
export function toolItems(items) {
 return (Array.isArray(items)?items:[]).filter(t=>t?.published!==false&&t?.visibility!=='private'&&
   toolRoute.test(t?.path||'')&&clean(t?.title)&&clean(t?.description)).map(t=>({
   href:t.path,title:clean(t.title),description:clean(t.description),label:clean(t.category)||'Utility',
   kind:'tool',commerce:t.commerce===true
 }));
}
function pilotDestination(raw){
 try{
  const url=new URL(raw,'https://yorphives.com/');
  if(url.protocol!=='https:'||url.port||url.username||url.password||
    !/^(?:[a-z0-9][a-z0-9-]*\.)?yorphives\.com$/.test(url.hostname))return '';
  if(url.hostname==='yorphives.com'&&!/^\/(?:[a-z0-9][a-z0-9-]*\/)+$/.test(url.pathname))return '';
  if(toolRoute.test(url.pathname))return '';
  return url.origin+url.pathname;
 }catch{return '';}
}
export function listedPilots(doc){
 return [...doc.querySelectorAll('#ventures article[data-hqv-pilot]')].flatMap(n=>{
  const value=sel=>clean(n.querySelector(sel)?.textContent);
  const badge=value('.hqv-app-badge');
  const phase=/^live\s*·\s*public\s+(pilot|beta)$/i.exec(badge)?.[1]?.toLowerCase();
  const title=value('h3'),description=value('.hqv-app-description');
  const href=pilotDestination(n.querySelector('.hqv-app-open[href]')?.getAttribute('href')||'');
  return phase&&title&&description&&href?[{href,title,description,label:'Public '+phase,kind:'app'}]:[];
 });
}
export function launchedApps(items){
 return qualifiedProducts(items)
  .filter(a=>!toolRoute.test('/'+a.url))
  .map(a=>({href:'/'+a.url,title:clean(a.name),description:clean(a.description),label:'Launched',kind:'app'}));
}
function canonical(href){return new URL(href,'https://yorphives.com/').href.replace(/\/$/,'');}
function unique(items){
 const seen=new Set();
 return items.filter(x=>{
  const key=canonical(x.href);
  if(seen.has(key))return false;seen.add(key);return true;
 });
}
function shuffle(items,rng){
 const result=[...items];
 for(let i=result.length-1;i>0;i--){
  const j=Math.min(i,Math.max(0,Math.floor(rng()*(i+1))||0));
  [result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}
export function selectPicks(items,{size=SIZE,rng=Math.random,previous=[]}={}){
 const uniqueItems=unique(items);
 const usedBefore=new Set(previous.filter(x=>x.kind==='tool').map(x=>x.href));
 const allTools=uniqueItems.filter(x=>x.kind==='tool');
 const apps=shuffle(uniqueItems.filter(x=>x.kind==='app'),rng);
 const appCount=Math.min(apps.length,2,Math.max(0,size-(allTools.length?1:0)));
 const randomTools=shuffle(allTools,rng);
 const toolOrder=[...randomTools.filter(t=>!usedBefore.has(t.href)),...randomTools.filter(t=>usedBefore.has(t.href))];
 const chosenTools=[],categories=new Set(),target=Math.max(0,size-appCount);
 const add=t=>{if(t){chosenTools.push(t);categories.add(t.label);}};
 if(target)add(toolOrder.find(t=>t.commerce));
 for(const t of toolOrder)if(chosenTools.length<target&&!chosenTools.includes(t)&&!categories.has(t.label))add(t);
 for(const t of toolOrder)if(chosenTools.length<target&&!chosenTools.includes(t))add(t);
 const featuredApps=apps.slice(0,Math.min(size-chosenTools.length,apps.length));
 const display=shuffle(chosenTools,rng);
 for(let i=0;i<featuredApps.length;i++)display.splice(Math.min(display.length,1+i*3),0,featuredApps[i]);
 return display.slice(0,size);
}

const glyphs={PDF:'PDF',Image:'IMG',Data:'CSV',Office:'DOC',Files:'ZIP',Text:'Aa',Audio:'WAV',Media:'▶',Everyday:'✦',Accounting:'Σ',Marketing:'↗',Operations:'↔',Merchant:'▦',Estimating:'⌗'};
function textNode(tag,content,cls){
 const el=document.createElement(tag);el.textContent=content;
 if(cls)el.className=cls;
 return el;
}
function card(item){
 const a=textNode('a','','home-pick');
 a.href=item.href;
 a.dataset.kind=item.kind;
 const top=textNode('span','','home-pick-top');
 const badge=textNode('span',item.kind==='app'?'HQ':(glyphs[item.label]||'✦'),'home-pick-icon');
 badge.setAttribute('aria-hidden','true');
 top.append(badge,textNode('span',(item.kind==='app'?'HQventures':'Free tool')+' · '+item.label,'home-pick-label'));
 const arrow=textNode('span','↗','home-pick-arrow');arrow.setAttribute('aria-hidden','true');top.append(arrow);
 a.append(top,textNode('h3',item.title),textNode('p',summarize(item.description),'home-pick-description'));
 return a;
}
export function createLiveShowcase(section,{rng=Math.random}={}){
 if(!section)return {update(){}};
 const rail=section.querySelector('#featured-tools-grid'),button=section.querySelector('[data-pick-shuffle]');
 const prev=section.querySelector('[data-pick-prev]'),next=section.querySelector('[data-pick-next]');
 const status=section.querySelector('[data-pick-status]');
 const fallback=[...rail.querySelectorAll('a.home-pick')].map(a=>({
   href:a.getAttribute('href'),title:a.querySelector('h3').textContent,
   description:a.querySelector('.home-pick-description').textContent,label:a.dataset.category,kind:'tool'
 }));
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let registry=fallback,approved=[],selection=[],queued=false;
 const pool=()=>unique([...approved,...listedPilots(document),...registry]);
 function controls(){
  const scrollable=rail.scrollWidth-rail.clientWidth>3;
  prev.setAttribute('aria-disabled',String(!scrollable||rail.scrollLeft<=2));
  next.setAttribute('aria-disabled',String(!scrollable||rail.scrollLeft>=rail.scrollWidth-rail.clientWidth-2));
 }
 function render(items,announce=false){
  if(!items.length)return;
  selection=items;
  rail.replaceChildren(...items.map(card));
  rail.scrollTo({left:0,behavior:'instant'});
  controls();
  if(announce)status.textContent='Showing '+items.length+' picks: '+items.map(i=>i.title).join(', ')+'.';
 }
 function updatePicks({shuffleNow=false,initial=false}={}){
  if(!shuffleNow&&rail.contains(document.activeElement)){queued=true;return;}
  const current=pool();
  const apps=new Set(selection.filter(i=>i.kind==='app').map(i=>i.href));
  const nextApps=current.filter(i=>i.kind==='app');
  const needsApps=apps.size<Math.min(nextApps.length,2)||[...apps].some(a=>!nextApps.some(p=>p.href===a));
  if(shuffleNow||initial||!selection.length||needsApps){
   queued=false;
   render(selectPicks(current,{rng,previous:shuffleNow?selection:[]}),shuffleNow);
  }
  button.disabled=current.length<=selection.length;
 }
 const upper=()=>Math.max(0,rail.scrollWidth-rail.clientWidth);
 function move(way){
  const max=upper(),x=rail.scrollLeft,r=rail.getBoundingClientRect(),behavior=motion.matches?'instant':'smooth';
  const positions=[...rail.children].map(c=>Math.min(max,Math.max(0,c.getBoundingClientRect().left-r.left+x-2)));
  const left=way==='first'?0:way==='last'?max:way>0?(positions.find(p=>p>x+3)??max):(positions.reverse().find(p=>p<x-3)??0);
  rail.scrollTo({left,behavior});
 }
 section.dataset.showcaseReady='true';
 rail.addEventListener('scroll',controls,{passive:true});
 new ResizeObserver(controls).observe(rail);
 prev.addEventListener('click',()=>{if(prev.getAttribute('aria-disabled')==='false')move(-1);});
 next.addEventListener('click',()=>{if(next.getAttribute('aria-disabled')==='false')move(1);});
 button.addEventListener('click',()=>updatePicks({shuffleNow:true}));
 rail.addEventListener('keydown',e=>{
  if(e.target!==rail||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const command={ArrowLeft:-1,ArrowRight:1,Home:'first',End:'last'}[e.key];
  if(!command)return;e.preventDefault();move(command);
 });
 rail.addEventListener('focusout',()=>requestAnimationFrame(()=>{if(queued&&!rail.contains(document.activeElement))updatePicks({initial:true});}));
 // Show useful fallback links while the shared tool registry loads.
 void import('/tools/workbench/productivity-core.mjs').then(({tools})=>{
  const found=toolItems(tools);
  if(found.length)registry=found;
 }).catch(()=>{}).finally(()=>updatePicks({initial:true}));
 return {update(items){
  approved=launchedApps(items);
  if(selection.length)updatePicks();
 }};
}
