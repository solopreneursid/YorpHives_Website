// Independent presentation shell; no input values, network requests or processor mutations.
(()=>{'use strict';
const meta=k=>document.querySelector('meta[name="yh-tool-'+k+'"]')?.content;
const app=meta('app'),title=meta('name'),hub=meta('hub'),notice=meta('notice');
if(!app||!title||!hub||!notice)return;
document.documentElement.dataset.yhApp=app;
const aliases={bentopdf:['YorpHives PDF Lab','BentoPDF'],squoosh:['Squoosh'],vert:['VERT','VERT supports...','VERT supports…'],toolkit:['Offline Office Toolkit','NeonSig'],invoice:['Invoice PDF Solo'],czqr:['czQR','CZQR'],unzipify:['Unzipify'],checksum:['File Integrity Checker'],certificate:['Certificate Generator'],renamer:['Batch File Renamer'],omnitools:['OmniTools'], 'it-tools':['IT-Tools','IT Tools'],'doc-scanner':['Doc Scanner','doc-scanner'],cloakimg:['CloakIMG'], 'data-cleaner':['Data Cleaner Tool']};
const create=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
function install(){
 if(!document.body||document.querySelector('[data-yh-shell]'))return;
 const header=create('header','yh-tool-header');header.dataset.yhShell='1';header.setAttribute('aria-label','Product navigation');
 const brand=create('a','yh-tool-brand');brand.href=hub;const logo=create('img');logo.src='/yh-ui/brand-icon.webp';logo.alt='';logo.width=36;logo.height=36;brand.append(logo,create('span','','yorpHives'));
 const nav=create('nav','yh-tool-nav');nav.setAttribute('aria-label','Tool navigation');const back=create('a','','← Free Tools');back.href=hub;nav.append(back);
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

function polish(){
 const legal=document.querySelector('meta[name="yh-tool-legal"]')?.content||'/yh-ui/legal.html';
 const replacements={
  bentopdf:[[/\bYorpHives PDF Lab\b/g,'PDF Studio'],[/\bBento\s?PDF\b/gi,'PDF Studio']],
  vert:[[/\bVERT supports(?:\.{3}|…)?/gi,'Supported formats'],[/^VERT$/i,'File Converter']],
  toolkit:[[/^Offline Office Toolkit$/i,'Data & Text Studio'],[/^NeonSig$/i,'File Inspector']],
  invoice:[[/Invoice PDF Solo/gi,'Invoice & Quotation Maker']],
  czqr:[[/czQR\s*[—-]\s*QR Generator & Reader/gi,'QR & Barcode Studio'],[/^czQR$/i,'QR & Barcode Studio']],
  unzipify:[[/^Unzipify$/i,'Archive Manager']],
  checksum:[[/^File Integrity Checker$/i,'Checksum Tool']],
  certificate:[[/^Certificate Generator$/i,'Certificate Maker']],
  omnitools:[[/^OmniTools$/i,'Utility Studio']],
  'it-tools':[[/^IT[- ]Tools$/i,'Developer Studio']],
  'doc-scanner':[[/^doc-scanner$/i,'Document Scanner']],
  cloakimg:[[/^CloakIMG$/i,'Image Editor']],
  squoosh:[[/^Squoosh$/i,'Advanced Image Compressor']]
 };
 // Presentation text only: never traverse file previews, output, editable fields or dialogs.
 for(const el of document.querySelectorAll('h1,h2,h3,header a,header span,header strong,nav a,nav button')){
  if(el.closest('[data-yh-shell],footer,[role="dialog"],[contenteditable],canvas,svg'))continue;
  for(const n of el.childNodes){if(n.nodeType!==3)continue;let next=n.textContent;for(const [pattern,label] of replacements[app]||[])next=next.replace(pattern,label);if(next!==n.textContent)n.textContent=next;}
 }
 if(app==='bentopdf'){
  for(const id of ['footer-logo','footer-brand','footer-copyright','app-version']){
   const e=document.getElementById(id);if(e)e.hidden=true;
  }
  const version=document.getElementById('app-version');if(version?.parentElement)version.parentElement.hidden=true;
 }
 if(app==='vert'){
  for(const f of document.querySelectorAll('footer:not(.yh-legal-footer)'))if(f.querySelector('a[href*="github.com/VERT-sh/VERT"]')||/\bVERT\b/.test(f.textContent))f.hidden=true;
  for(const h of document.querySelectorAll('h2'))if(/^VERT supports(?:\.{3}|…)?$/i.test(h.textContent.trim()))h.textContent='Supported formats';
 }
 if(app==='unzipify'){
  const img=document.querySelector('img[data-fetch="logo"]');if(img)img.hidden=true;
  for(const link of document.querySelectorAll('.btnPrivacy a[href*="github.com/Dinoosauro/Unzipify"],.btnPrivacy a[href*="github.com/dinoosauro/Unzipify"]')){
   const row=link.closest('.btnPrivacy');if(row)row.hidden=true;
  }
 }
 if(app==='invoice'){
  for(const f of document.querySelectorAll('footer:not(.yh-legal-footer)'))if(f.querySelector('a[href*="aamirtechs"]'))f.hidden=true;
 }

 // Exact, audit-observed presentation strings. Never modify user-entered text,
 // output content, document previews, or license pages.
 const copy={
  bentopdf:[
   [/^YorpHives PDF Lab$/,'PDF Studio'],
   [/^YorpHives evaluation • Based on BentoPDF$/,'Preview workspace'],
   [/^XFA \(XML Forms Architecture\) is a legacy format that's only supported by certain PDF viewers like BentoPDF and Firefox\./,'XFA (XML Forms Architecture) is a legacy format supported by some PDF viewers, including this form filler and Firefox.'],
   [/use Firefox or BentoPDF/,'use Firefox or this form filler']
  ],
  squoosh:[
   [/^Smaller images mean faster load times\. Squoosh can reduce file size and maintain high quality\.$/,'Smaller images mean faster load times. Reduce file size while balancing image quality.'],
   [/^Worried about privacy\? Images never leave your device since Squoosh does all the work locally\.$/,'Image processing runs locally in your browser.'],
   [/^Squoosh$/,'Advanced Image Compressor']
  ],
  toolkit:[[/^NeonSig$/,'File Inspector'],[/^NeonSig — 100% client-side\. No uploads, no tracking\.$/,'File inspection runs locally. No uploads, no tracking.']],
  omnitools:[[/^OmniTools$/,'Utility Studio'],[/^Boost your productivity with OmniTools, the ultimate toolkit for getting things done quickly! Access thousands of user-friendly utilities for editing images, text, lists, and data, all directly from your browser\.$/,'Browse utilities for images, text, lists and data, directly in your browser.']],
  'it-tools':[[/^IT-Tools$/,'Developer Studio'],[/^IT-Tools GitHub repository$/,'Original source repository'],[/^IT Tools X account$/,'Original project social account']],
  cloakimg:[[/^CloakIMG v$/,'Image Editor · v'],[/^CloakIMG$/,'Image Editor']],
  vert:[[/^Why VERT\?$/,'About this converter'],[/^If you would like to contact the VERT team, please use the email found on the "Resources" card\.$/,'Original project contact information is available under Legal & credits.'],[/^We'd like to thank these people for their major contributions to VERT\.$/,'Credits to the contributors of the original software.'],[/^Clear all site data including settings and cached files, resetting VERT to its default state and reloading the page\.$/,'Clear all site data, including settings and cached files, and reload with default settings.'],[/^Select your preferred language for the VERT interface\.$/,'Select your preferred interface language.']]
 };
 const rules=copy[app]||[];
 if(rules.length){
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const edits=[];let n;
  while(n=walker.nextNode()){
   const el=n.parentElement;
   if(!el||el.closest('[data-yh-shell],.yh-legal-footer,script,style,textarea,input,[contenteditable],canvas,svg,pre,code,[role="dialog"]'))continue;
   const raw=n.textContent.trim();let next=raw;
   for(const [pattern,label] of rules)next=next.replace(pattern,label);
   if(next!==raw)edits.push([n,n.textContent.replace(raw,next)]);
  }
  for(const [node,value] of edits)node.textContent=value;
 }
 if(app==='bentopdf'){
  for(const img of document.querySelectorAll('img[alt="YorpHives PDF Lab Logo"]')){
   if(img.closest('header,nav,footer')||img.id==='nav-logo'||img.id==='footer-logo')img.hidden=true;
  }
 }
 if(app==='it-tools'){
  for(const a of document.querySelectorAll('a[href]')){
   const label=(a.innerText||a.getAttribute('aria-label')||a.getAttribute('title')||'').trim();
   if(/^(IT-Tools GitHub repository|IT Tools X account|Original source repository|Original project social account)$/.test(label))a.hidden=true;
  }
 }
 if(app==='vert'&&location.pathname.replace(/\/$/,'')==='/about'){
  for(const a of document.querySelectorAll('a[href="https://github.com/VERT-sh/VERT"],a[href^="https://discord.gg/"]'))a.hidden=true;
 }

 if(app==='squoosh'){
  // The pinned upstream renders its wordmark as an embedded image, including after hydration.
  for(const img of document.querySelectorAll('h1 img._logo_vzxu7_36[alt="Squoosh"]')){
   img.hidden=true;
   const heading=img.closest('h1');
   if(heading&&!heading.querySelector('.yh-compressor-title'))heading.append(create('span','yh-compressor-title','Advanced Image Compressor'));
  }
 }

 // Keep a single compact legal entry. Upstream copyright and original review
 // pages remain available from it; retain application language/settings controls.
 for(const a of document.querySelectorAll('aside > a[href="/review.html"]'))if(/^(Preview|Review)\s*·\s*source/i.test(a.textContent.trim()))a.parentElement.hidden=true;
 if(!document.querySelector('.yh-legal-footer')){
  const f=create('footer','yh-legal-footer');f.setAttribute('aria-label','Legal information');
  const back=create('a','','Free Tools');back.href=hub;
  const link=create('a','','Legal & credits');link.href=legal;
  f.append(back,link);
  if(app==='vert'){const p=create('a','','Privacy');p.href='/privacy';f.append(p);}
  document.body.append(f);
 }
}
polish();setTimeout(polish,700);setTimeout(polish,2000);
// Catch asynchronous framework navigation and translations without modifying application data.
let scheduled=false;
new MutationObserver(()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;polish();});}).observe(document.body,{childList:true,subtree:true,characterData:true});

})();
