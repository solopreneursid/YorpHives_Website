import {localizedDescriptions,currentLanguage} from './tool-languages.mjs';
import {bindLanguage} from './language.mjs';
import {quick,searchTools,recommendations,readRecent,recordRecent,getTool,RECENT,ENABLED} from './productivity-core.mjs';
import {readSaved,toggleSaved,SAVED_KEY} from '/tools/save-tool.mjs';
import {sendFiles} from './file-handoff.mjs';
import {relativeReviewPath} from './review-paths.mjs';
import {validBatch,detectFormat,availableTargets,formats} from './universal-core.mjs';
const el=id=>document.getElementById(id),node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b;};
const storage=()=>{try{return localStorage;}catch{return null;}};
const link=t=>{const a=node('a',t.title,'yp-link');a.href=t.path;return a;};
const direct=/^\/tools\/([a-z0-9-]+)\/$/.exec(relativeReviewPath(location.pathname)??'');if(direct)recordRecent(storage(),direct[1]);
const bar=node('nav',undefined,'yp-bar');bar.setAttribute('aria-label','Productivity navigation');const home=node('a','All tools'),settings=node('a','Privacy & settings');home.href='/tools/';settings.href='/tools/settings/';const inlineSearch=el('ys-search'),open=button('Search tools · Ctrl/⌘ K',openSearch);home.hidden=Boolean(document.querySelector('.yhb-breadcrumb'));open.hidden=Boolean(inlineSearch);bar.append(home,open,settings);document.querySelector('main')?.prepend(bar);
if(direct&&['converter','file-workflows'].includes(direct[1])){const route='tools/'+direct[1]+'/',save=button('Save tool',()=>{toggleSaved(storage(),route);drawSave();});function drawSave(){const saved=readSaved(storage()).includes(route);save.textContent=saved?'Saved tool':'Save tool';save.setAttribute('aria-pressed',String(saved));}drawSave();bar.append(save);}
const dialog=node('dialog',undefined,'yp-dialog'),q=node('input'),results=node('div',undefined,'yp-results');dialog.setAttribute('aria-label','Search tools');q.type='search';q.setAttribute('aria-label','Search all tools');q.placeholder='Find a task, e.g. trim WAV';dialog.append(button('Close',()=>dialog.close()),q,results);document.body.append(dialog);let focus;
function draw(){results.replaceChildren();const items=searchTools(q.value);if(!items.length)results.append(node('p','No matching available tool.'));for(const t of items){const a=link(t);a.append(node('small',t.category+' · '+(localizedDescriptions[t.id]?.[currentLanguage()]||t.description)));results.append(a);}}
function openSearch(){if(dialog.open||document.querySelector('dialog[open]'))return;if(inlineSearch){inlineSearch.focus();return;}focus=document.activeElement;draw();dialog.showModal();q.focus();}
q.oninput=draw;q.onkeydown=e=>{if(e.key==='Enter'&&results.querySelector('a')){e.preventDefault();location.assign(results.querySelector('a').href);}if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('a')?.focus();}};dialog.onclose=()=>focus?.focus();document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch();}});
bindLanguage(bar);
function list(root,items,empty){root.replaceChildren();if(!items.length)root.append(node('p',empty));else for(const t of items)root.append(link(t));}
if(el('yp-dashboard')){
 const input=el('yp-input'),drop=el('yp-drop'),detected=el('yp-detected'),actions=el('yp-actions'),status=el('yp-status');let epoch=0;
 list(el('yp-quick'),quick,'');function refresh(){list(el('yp-recent'),readRecent(storage()).map(getTool),'No recent tools. History is off by default.');list(el('yp-favorites'),readSaved(storage()).map(p=>getTool(p.split('/')[1])).filter(Boolean),'Star a tool to keep it here.');}refresh();window.addEventListener('pageshow',refresh);window.addEventListener('storage',refresh);window.addEventListener('yh-favorites-change',refresh);
 function reset(){epoch++;el('yp-clear').hidden=true;input.value='';detected.replaceChildren();actions.replaceChildren();status.textContent='Choose files to see available operations.';}
 async function inspect(files){if(!files.length)return;const id=++epoch;el('yp-clear').hidden=false;detected.replaceChildren();actions.replaceChildren();status.textContent='Checking files locally…';
 try{validBatch(files);const c=document.createElement('canvas');c.width=c.height=1;const webp=await new Promise(r=>c.toBlob(r,'image/webp')),encoders=['jpg','png',...(webp?.type==='image/webp'?['webp']:[])];const rows=[];
 for(const f of files){try{const d=await detectFormat(f);rows.push({name:f.name,bytes:f.size,format:d.format,convertible:availableTargets(d.format,f.size,encoders).length>0});}catch(e){rows.push({name:f.name,error:e.message});}}
 if(id!==epoch)return;for(const r of rows)detected.append(node('li',r.name+' — '+(r.format?formats[r.format]:r.error)));const rec=recommendations(rows);
 for(const t of rec)actions.append(button(t.title,()=>{try{sendFiles(t.path,files,m=>{if(id===epoch)status.textContent=m;});}catch(e){status.textContent=e.message;}}));
 status.textContent=rec.length?'Choose a task to open these files in a new tab.':'No compatible operation. Remove unsupported files and try again.';
 }catch(e){if(id===epoch)status.textContent=e.message;}finally{if(id===epoch)input.value='';}}
 input.onchange=()=>void inspect([...input.files]);el('yp-clear').onclick=reset;drop.ondragover=e=>{e.preventDefault();drop.classList.add('yp-drag');};drop.ondragleave=()=>drop.classList.remove('yp-drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('yp-drag');void inspect([...e.dataTransfer.files]);};
 document.addEventListener('paste',e=>{if(dialog.open||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)||document.activeElement?.isContentEditable)return;const files=[...(e.clipboardData?.files||[])];if(files.length){e.preventDefault();void inspect(files);}});
}
if(el('yp-settings')){const s=storage(),check=el('yp-history'),msg=el('yp-storage-status');try{check.checked=s?.getItem(ENABLED)==='1';}catch{}check.onchange=()=>{try{s.setItem(ENABLED,check.checked?'1':'0');if(!check.checked)s.removeItem(RECENT);msg.textContent='Preference updated.';}catch{msg.textContent='Storage unavailable.';}};el('yp-clear-history').onclick=()=>{try{for(const k of [RECENT,ENABLED,SAVED_KEY])s.removeItem(k);check.checked=false;msg.textContent='History and favorites cleared.';}catch{msg.textContent='Storage unavailable.';}};for(const [name,on] of [['Web Workers',typeof Worker==='function'],['OffscreenCanvas',typeof OffscreenCanvas==='function'],['Web Crypto',Boolean(crypto?.subtle)],['Service workers',Boolean(navigator.serviceWorker)]])el('yp-capabilities').append(node('li',name+': '+(on?'available':'unavailable')));}
