const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const p=require('parse5');
const sha=b=>createHash('sha256').update(b).digest('hex');
const fp=a=>sha(Object.entries(a).sort(([x],[y])=>x.localeCompare(y)).map(([x,y])=>x+':'+y+'\n').join(''));
const [base,out]=process.argv.slice(2);
const mf='.well-known/yorphives-release.json';
const input=JSON.parse(fs.readFileSync(path.join(base,mf),'utf8'));
assert.equal(input.assetFingerprint,'4855a9a71361ba49ccb3d23b8ba6f9fd7e633a8499f3bd521449b46d569d2d91');
assert.equal(fp(input.assets),input.assetFingerprint);
for(const [file,hash] of Object.entries(input.assets))assert.equal(sha(fs.readFileSync(path.join(base,file))),hash,file);
assert.ok(!fs.existsSync(out),'output must be new');
fs.cpSync(base,out,{recursive:true});
const read=f=>fs.readFileSync(path.join(base,f),'utf8');
const write=(f,s)=>fs.writeFileSync(path.join(out,f),s);
const asset='tools/yh-tool-polish-v2';
const indexFile='tools/workbench/directory.html';
const parse=s=>p.parse(s,{sourceCodeLocationInfo:true});
const attr=(e,k)=>e?.attrs?.find(x=>x.name===k)?.value;
const tag=(e,t)=>e.tagName===t;
const klass=(e,c)=>attr(e,'class')?.split(/\s+/).includes(c);
const all=(n,test)=>[...(test(n)?[n]:[]),...(n.childNodes||[]).flatMap(c=>all(c,test))];
const find=(n,f)=>all(n,f)[0];
const byId=(n,id)=>find(n,e=>attr(e,'id')===id);
const txt=e=>e.nodeName==='#text'?e.value:(e.childNodes||[]).map(txt).join('');
const inner=e=>p.serialize(e);
const outer=e=>p.serializeOuter(e);
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fragment=s=>p.parseFragment(s);
function replace(e,s){assert.ok(e,'missing node');const parent=e.parentNode,i=parent.childNodes.indexOf(e);assert.ok(i>=0);const n=fragment(s).childNodes;for(const a of n)a.parentNode=parent;parent.childNodes.splice(i,1,...n);}
function content(e,s){assert.ok(e,'missing node');e.childNodes=fragment(s).childNodes;for(const a of e.childNodes)a.parentNode=e;}
const ptr=(sel,sym)=>'<span class="fp-icon" aria-hidden="true">'+sym+'</span>';
const original=all(parse(read(indexFile)),e=>tag(e,'li')).map(e=>find(e,x=>tag(x,'a'))).filter(a=>attr(a,'href')?.startsWith('/tools/workbench/'));
const links=new Map(original.map(e=>[attr(e,'href'),txt(e).trim()]));
const landingDoc=parse(read('tools/index.html'));
const everyday=find(landingDoc,e=>attr(e,'aria-label')==='Everyday tools');
for(const a of all(everyday,e=>tag(e,'a')))if(!links.has(attr(a,'href')))links.set(attr(a,'href'),txt(a).replace(/\s*↗\s*$/,'').trim());
const byLetter={};
for(const [href,label] of [...links].sort((a,b)=>a[1].localeCompare(b[1],'en',{sensitivity:'base'}))){
 assert.match(href,/^\/tools\/[a-z0-9/-]+\/$/);assert.ok(label);assert.ok(fs.existsSync(path.join(base,href,'index.html')),href);
 const letter=label[0].toUpperCase();assert.match(letter,/^[A-Z]$/);
 (byLetter[letter]??=[]).push([href,label]);
}
const letters=Object.keys(byLetter);
const alphaBody='<nav class="fp-alphabet" aria-label="Jump to a letter">'+letters.map(l=>'<a href="#tool-index-'+l+'" data-fp-letter>'+l+'</a>').join('')+'</nav><div class="fp-alpha-grid">'+letters.map(l=>'<section class="fp-letter-group" id="tool-index-'+l+'" aria-labelledby="tool-index-label-'+l+'"><h3 tabindex="-1" id="tool-index-label-'+l+'">'+l+'</h3><ul>'+byLetter[l].map(([href,label])=>'<li><a href="'+href+'">'+esc(label)+'</a></li>').join('')+'</ul></section>').join('')+'</div>';
const alphaIntro='<p class="fp-index-copy">Jump to a letter to find a tool by name.</p>';
const legacy='<a href="/tools/classic/">Browse the original tools directory <span aria-hidden="true">↗</span></a>';
const alpha='<section class="fp-index" id="tool-index" aria-label="All tools A–Z"><details class="fp-index-fold"><summary><span>'+ptr('','A–Z')+'<span><strong>All tools A–Z</strong><small>'+links.size+' tools by name</small></span></span></summary>'+alphaIntro+alphaBody+'</details><p class="fp-index-legacy">'+legacy+'</p></section>';
const addedIds=['shopify-payout-auditor','feed-change-auditor','chargeback-evidence-pack','shipping-bill-auditor','stock-reorder-planner','flooring-plan-to-quote'];
const notes=['Check fees, refunds, and payout deposits.','Compare what changed between two feed exports.','Turn your records into a reviewable evidence pack.','Reconcile expected charges against a shipping bill.','Plan how much to reorder and when.','Turn room measurements into a flooring estimate.'];
let addSource=addedIds.map((id,i)=>{
 const card=byId(landingDoc,'ys-'+id);assert.ok(card,id);
 const a=find(card,e=>tag(e,'a')),href=attr(a,'href'),title=txt(find(a,e=>tag(e,'h3')));
 return '<a href="'+href+'"><span><strong>'+esc(title)+'</strong><small>'+esc(notes[i])+'</small></span><span aria-hidden="true">↗</span></a>';
}).join('');
const recentlyAdded='<section class="ft-section fp-added" data-ft-home aria-labelledby="fp-added-title"><div class="ft-section-header"><div><h2 id="fp-added-title">Recently added</h2><p>New tools for shops and small businesses.</p></div></div><div class="fp-added-grid">'+addSource+'</div></section>';
const injected='<link rel="stylesheet" href="/'+asset+'.css">';
const moduleTag='<script type="module" src="/'+asset+'.mjs"></script>';
const pin=(id,label)=>'<button class="ft-pin" type="button" data-ft-pin="'+id+'" aria-label="Save '+esc(label)+'" aria-pressed="false">☆</button>';
function landing(s){
 const doc=parse(s),root=find(doc,e=>attr(e,'data-yh-studios')!==undefined),search=find(root,e=>klass(e,'ft-search'));
 if(find(root,e=>klass(e,'ft-classic')))content(find(root,e=>klass(e,'ft-classic')),'<a href="#ys-search">Find a tool <span aria-hidden="true">↓</span></a>');
 const searchInput=byId(search,'ys-search');assert.ok(searchInput);
 searchInput.attrs.find(a=>a.name==='placeholder').value='Search PDF, images, CSV…';
 const searchIcon=find(find(search,e=>klass(e,'ys-input')),e=>tag(e,'span'));
 if(searchIcon)content(searchIcon,'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.2"/><path d="m16 16 4 4"/></svg>');
 const favorite=find(search,e=>attr(e,'data-ys-filter')==='saved');assert.ok(favorite);
 const personal=find(root,e=>klass(e,'ft-personal'));assert.ok(personal);replace(personal,'');
 replace(favorite,'');
 replace(find(search,e=>klass(e,'ft-search-status')), '<div class="fp-search-meta"><p class="ft-search-status" data-ys-status role="status" aria-live="polite">Browse 31 task cards.</p></div>');
 content(search,inner(search)+'<div class="fp-personal" aria-label="Your tools"><details><summary>'+ptr('','☆')+'<strong>Favorites</strong><span class="fp-count" data-fp-count="yp-favorites" hidden></span></summary><div class="fp-personal-body"><div id="yp-favorites" class="yp-links"><p>Star a tool to keep it here.</p></div>'+outer(favorite).replace('>Favorites<','>Show only favorites<')+'</div></details><details><summary>'+ptr('','◷')+'<strong>Recently opened</strong><span class="fp-count" data-fp-count="yp-recent" hidden></span></summary><div class="fp-personal-body"><div id="yp-recent" class="yp-links"><p>History is off by default.</p></div><a class="ft-quiet" href="/tools/workbench/tools/settings/">Manage local history</a></div></details></div>');
 const homeSections=all(root,e=>tag(e,'section')&&attr(e,'data-ft-home')!==undefined);
 const hero=find(root,e=>klass(e,'ft-hero')),quick=find(root,e=>byId(e,'ft-quick-title')&&attr(e,'aria-labelledby')==='ft-quick-title'),featured=find(root,e=>attr(e,'id')==='engine-studio');
 const shortcuts=find(quick,e=>klass(e,'ft-shortcuts'));
 content(shortcuts,inner(shortcuts)+'<a class="ft-shortcut" href="/tools/workbench/engine-studio/document-scan/"><span class="ft-rail-symbol" aria-hidden="true">SCAN</span><span>Scan a document</span></a>');
 const grid=find(featured,e=>klass(e,'ga-feature-grid'));for(const a of all(grid,e=>tag(e,'a')&&klass(e,'ga-feature-card'))){
   const href=attr(a,'href'),id=href.split('/').filter(Boolean).at(-1),label=txt(find(a,e=>tag(e,'strong')));
   replace(a,'<div class="fp-feature-item">'+outer(a)+pin(id,label)+'</div>');
 }
 const directory=find(root,e=>klass(e,'ft-directory-head'));
 const hdr=find(directory,e=>tag(e,'a'));hdr.attrs.find(a=>a.name==='href').value='#tool-index';hdr.attrs.push({name:'data-fp-index-jump',value:''});
 content(hdr,'A–Z index <span aria-hidden="true">↓</span>');
 for(const card of all(root,e=>klass(e,'ys-card'))){
   const a=find(card,e=>tag(e,'a')&&klass(e,'ys-card-main'));
   if(!a||find(card,e=>attr(e,'data-ft-pin')!==undefined))continue;
   const id=attr(a,'data-engine');
   if(id&&['pdf-compress','document-scan'].includes(id))content(card,inner(card)+pin(id,txt(find(a,e=>tag(e,'h3')))));
 }
 const simple=homeSections.find(e=>attr(e,'aria-label')==='Everyday tools');assert.ok(simple);
 const result=find(root,e=>attr(e,'data-ft-search-results')!==undefined);
 replace(result,outer(result).replace('id="ft-search-results"','id="ft-search-results" tabindex="-1"')+outer(quick)+outer(featured)+recentlyAdded);
 replace(quick,'');replace(featured,'');
 replace(simple,outer(simple)+alpha);
 assert.ok(hero);
 return p.serialize(doc).replace('</head>',injected+moduleTag+'</head>').replace(/src="\/tools\/workbench\/freemium-preview\/studios\.mjs"/,'src="/tools/yh-tool-polish-directory-v2.mjs"');
}
function standalone(s){
 const doc=parse(s),main=find(doc,e=>tag(e,'main')),crumb=find(main,e=>klass(e,'yhb-breadcrumb'));
 content(main,outer(crumb)+'<section class="directory-hero"><p class="directory-kicker">Free Tools / Tool index</p><h1>All tools A–Z</h1><p>'+links.size+' current tools, organized by name.</p></section><section class="fp-index fp-index-standalone" id="tool-index" aria-label="Alphabetical tools">'+alphaIntro+alphaBody+'<p class="fp-index-legacy"><a href="/tools/">Back to Free Tools</a>'+legacy+'</p></section>');
 return p.serialize(doc).replace('</head>',injected+moduleTag+'</head>');
}
let htmlCount=0,landings=0;
for(const file of Object.keys(input.assets).filter(f=>/^tools\/.+\.html$/.test(f)&&read(f).includes('data-yh-site-tools='))){
 const s=read(file);let next;
 if(s.includes('data-yh-site-tools="directory"')&&s.includes('id="fp-added-title"')===false){
  next=landing(s);landings++;
 } else if(file===indexFile)next=standalone(s);
 else next=s.replace('</head>',injected+'</head>');
 assert.notEqual(s,next,file);
 write(file,next);htmlCount++;
}
assert.equal(htmlCount,230);assert.equal(landings,5);
for(const ext of ['css','mjs'])write(asset+'.'+ext,fs.readFileSync(path.join(__dirname,'polish.'+ext),'utf8'));
const orig=read('tools/workbench/freemium-preview/studios.mjs');
const variant=orig
 .replace("new URL('../engine-studio/'+s.id+'/',import.meta.url).pathname","s.path")
 .replace("filter==='saved'&&s.commerce&&saved.has(key(s.id))","filter==='saved'&&saved.has(key(s.id))")
 .replace("if(!t.newStudio||t.commerce)card.append(pin(t.id,t.title));","card.append(pin(t.id,t.title));")
 .replace("directory.replaceChildren('Pick a ',make('em','category.'));","directory.textContent='Browse by category';")
 .replace("status.textContent=total+' matching '+(total===1?'task card':'task cards')+(hits.length?' · '+hits.length+' direct '+(hits.length===1?'tool':'tools'):'');","status.textContent=!query.length&&filter==='all'?total+' tasks across '+groups.length+' categories':total+' matching '+(total===1?'task':'tasks')+(hits.length?' · '+hits.length+' direct '+(hits.length===1?'tool':'tools'):'');")
 .replace("const target=groups.find(g=>g.dataset.ysGroup===filter&&!g.hidden)||directory;","const target=groups.find(g=>g.dataset.ysGroup===filter&&!g.hidden)||directory;\n  if(filter==='saved'&&b.closest('.fp-personal')){b.closest('details').open=false;(title?.closest('section:not([hidden])')?title:input).focus({preventScroll:true});if(title?.closest('section:not([hidden])'))title.scrollIntoView({block:'start'});}");
 assert.notEqual(orig,variant);
write('tools/yh-tool-polish-directory-v2.mjs',variant);
const nextAssets={...input.assets};
for(const f of Object.keys(nextAssets))nextAssets[f]=sha(fs.readFileSync(path.join(out,f)));
for(const f of [asset+'.css',asset+'.mjs','tools/yh-tool-polish-directory-v2.mjs'])nextAssets[f]=sha(fs.readFileSync(path.join(out,f)));
const changed=Object.keys(nextAssets).filter(f=>nextAssets[f]!==input.assets[f]);
assert.equal(changed.length,233);
assert.ok(changed.every(f=>f.startsWith('tools/')&&(/\.html$/.test(f)||/^tools\/yh-tool-polish/.test(f))));
const manifest={...input,assets:Object.fromEntries(Object.entries(nextAssets).sort(([a],[b])=>a.localeCompare(b))),assetFingerprint:fp(nextAssets)};
write(mf,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({htmlCount,landings,indexLinks:links.size,fingerprint:manifest.assetFingerprint,changed}));
