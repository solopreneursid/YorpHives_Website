// Independent presentation shell; no input values, network requests or processor mutations.
(()=>{'use strict';
const meta=k=>document.querySelector('meta[name="yh-tool-'+k+'"]')?.content;
const app=meta('app'),title=meta('name'),hub=meta('hub'),notice=meta('notice');
if(!app||!title||!hub||!notice)return;
document.documentElement.dataset.yhApp=app;
const aliases={bentopdf:['YorpHives PDF Lab','BentoPDF'],squoosh:['Squoosh'],vert:['VERT'],toolkit:['Offline Office Toolkit','NeonSig'],invoice:['Invoice PDF Solo'],czqr:['czQR','CZQR'],unzipify:['Unzipify'],checksum:['File Integrity Checker'],certificate:['Certificate Generator'],renamer:['Batch File Renamer'],omnitools:['OmniTools'], 'it-tools':['IT-Tools','IT Tools'],'doc-scanner':['Doc Scanner','doc-scanner'],cloakimg:['CloakIMG'], 'data-cleaner':['Data Cleaner Tool']};
const create=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
function install(){
 if(!document.body||document.querySelector('[data-yh-shell]'))return;
 const header=create('header','yh-tool-header');header.dataset.yhShell='1';header.setAttribute('aria-label','Product navigation');
 const brand=create('a','yh-tool-brand');brand.href=hub;const logo=create('img');logo.src='/yh-ui/brand-icon.webp';logo.alt='';logo.width=36;logo.height=36;brand.append(logo,create('span','','yorpHives'));
 const nav=create('nav','yh-tool-nav');nav.setAttribute('aria-label','Tool navigation');const back=create('a','','← Free Tools');back.href=hub;const source=create('a','','Source & licenses');source.href=notice;nav.append(back,source);
 header.append(brand,nav);
 document.body.prepend(header);
 document.title=title+' | YorpHives';
 // Only replace exact known brand labels in headings and navigation, not tool input,
 // output, source attribution, or processing controls.
 const targets=document.querySelectorAll('h1,h2,nav a,nav button,header a,header span,header strong');
 for(const e of targets){
  if(e.closest('[data-yh-shell],footer,[role="dialog"],[contenteditable]'))continue;
  for(const n of e.childNodes){if(n.nodeType!==Node.TEXT_NODE)continue;const raw=n.textContent.trim();if((aliases[app]||[]).includes(raw))n.textContent=n.textContent.replace(raw,title);}
 }
 // A known upstream donation link is not a primary product action.
 if(app==='czqr')document.querySelectorAll('a[href^="https://www.paypal.com/paypalme/"]').forEach(a=>a.hidden=true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
// Framework-rendered headings may mount shortly after DOMContentLoaded. Apply
// only to exact, known presentation labels; leave the application DOM structure intact.
function refresh(){document.title=title+' | YorpHives';for(const e of document.querySelectorAll('h1,nav a,nav button,header a,header strong')){if(e.closest('[data-yh-shell],footer,[role="dialog"],[contenteditable]'))continue;for(const n of e.childNodes)if(n.nodeType===3&&(aliases[app]||[]).includes(n.textContent.trim()))n.textContent=title;}}
function normalizeTitle(){
 const desired=title+' | YorpHives';
 if(document.title!==desired)document.title=desired;
}
if(document.head)new MutationObserver(normalizeTitle).observe(document.head,{childList:true,characterData:true,subtree:true});
normalizeTitle();
function nativeLabels(){
 for(const a of document.querySelectorAll('aside > a[href="/review.html"]')){
  if(a.textContent.trim()==='Preview · source & license'||a.textContent.trim()==='Review · source & license')a.parentElement.hidden=true;
 }
 if(app==='doc-scanner'){
  const heading=document.querySelector('#root > h1');
  if(heading&&heading.textContent.trim()==='doc-scanner')heading.textContent='Document Scanner';
 }
 if(app==='czqr'){
  for(const a of document.querySelectorAll('a.gh-fab[href="https://github.com/cyberzilla/czQR"]'))a.hidden=true;
 }
 if(app==='bentopdf'){
  const logo=document.getElementById('nav-logo');
  const brand=document.querySelector('#nav-brand a');
  if(logo){logo.hidden=true;logo.style.display='none';}
  if(brand&&brand.textContent.trim()!=='PDF Studio')brand.textContent='PDF Studio';
 }
 if(app==='vert'){
  for(const a of document.querySelectorAll('a.bg-accent[href="/"]')){
   if(a.closest('[data-yh-shell]')||!a.querySelector('svg'))continue;
   a.classList.add('yh-vert-brand');
   if(!a.querySelector('.yh-vert-label'))a.append(create('span','yh-vert-label','Converter'));
   a.setAttribute('aria-label','File Converter');
  }
 }
}
nativeLabels();setTimeout(nativeLabels,700);setTimeout(nativeLabels,1800);
setTimeout(refresh,700);setTimeout(refresh,1800);
})();
