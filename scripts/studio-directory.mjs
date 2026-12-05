// Preview-only task navigation. One primary implementation per operation; preserve public routes.
import {readFile,writeFile,access} from 'node:fs/promises';
import {resolve} from 'node:path';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hub='/freemium-preview/replacements.html';
const sources='/freemium-preview/review-status.html';
const css='/freemium-preview/studios.css';
const js='/freemium-preview/studios.mjs';
const originalPreferred=new Set(['pdf-to-images','pdf-metadata-cleaner','image-metadata-cleaner','passport-photo-maker','image-privacy-redactor']);
const safePath=/^\/freemium-preview\/[a-z0-9-]+\.html$/;
const allowedHost=/^review-[a-z0-9-]+\.yorphives-freemium-review\.pages\.dev$/;
function requireAnchor(content,anchor,replacement){
 if(!content.includes(anchor))throw Error('Missing studio integration anchor: '+anchor);
 return content.replace(anchor,replacement);
}
async function checkLink(url,dest){
 if(safePath.test(url))return access(resolve(dest,url.slice(1))).then(()=>true,()=>false);
 try{
  const u=new URL(url);
  if(u.protocol!=='https:'||!allowedHost.test(u.hostname)||u.username||u.password)return false;
  if(process.env.CF_PAGES!=='1')return false;
  const r=await fetch(u,{redirect:'follow',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'YorpHives-Preview-Check/1'}});
  if(!r.ok||new URL(r.url).origin!==u.origin||!(r.headers.get('content-type')||'').includes('text/html'))return false;
  const content=await r.text();
  return content.length>500&&!/Nothing is here yet|<title>\s*403 Forbidden\s*<\/title>/i.test(content);
 }catch{return false;}
}
export async function addStudioDirectory(root,dest,rows){
 await writeFile(resolve(dest,'freemium-preview/studios.css'),await readFile(resolve(root,'freemium-preview/studios.css')));
 await writeFile(resolve(dest,'freemium-preview/studios.mjs'),await readFile(resolve(root,'freemium-preview/studios.mjs')));
 const config=JSON.parse(await readFile(resolve(root,'freemium-preview/studios.json'),'utf8'));
 const bySlug=new Map(rows.map(r=>[r.slug,r]));
 const operations=config.groups.flatMap(g=>g.cards.flatMap(c=>c.operations));
 const allCards=config.groups.flatMap(g=>g.cards);
 if(operations.length!==rows.length||new Set(operations).size!==operations.length||operations.some(x=>!bySlug.has(x))||new Set(allCards.map(c=>c.id)).size!==allCards.length)throw Error('Studio operation coverage is not one-to-one');
 const urls=[...new Set(rows.filter(r=>r.replacement&&!originalPreferred.has(r.slug)).map(r=>r.replacement.url).concat('https://review-vert.yorphives-freemium-review.pages.dev/','https://review-squoosh.yorphives-freemium-review.pages.dev/','/freemium-preview/image-compress.html'))];
 const reachable=new Map();
 for(let i=0;i<urls.length;i+=6)await Promise.all(urls.slice(i,i+6).map(async u=>reachable.set(u,await checkLink(u,dest))));
 function selected(slug){
  const r=bySlug.get(slug);
  const use=r.replacement&&!originalPreferred.has(slug)&&reachable.get(r.replacement.url);
  return {slug,label:r.title,href:use?r.replacement.url:r.original,original:r.original,engine:use?r.replacement.name:'Existing YorpHives tool',copied:!!use};
 }
 const groups=config.groups.map(g=>({...g,cards:g.cards.map(c=>({...c,actions:c.operations.map(selected)}))}));
 // Compression is a distinct operation within the shared card; no additional duplicate card.
 const compression=groups.find(g=>g.id==='images').cards.find(c=>c.id==='compress-resize');
 const compressionHref=reachable.get('/freemium-preview/image-compress.html')?'/freemium-preview/image-compress.html':bySlug.get('image-resizer').original;
 compression.actions.unshift({slug:'compress-image',label:'Compress image',href:compressionHref,engine:compressionHref.startsWith('/freemium-preview/')?'24Picture':'Existing YorpHives tool',copied:compressionHref.startsWith('/freemium-preview/')});
 if(reachable.get('https://review-squoosh.yorphives-freemium-review.pages.dev/'))compression.actions.push({slug:'advanced-compression',label:'Advanced compression',href:'https://review-squoosh.yorphives-freemium-review.pages.dev/',engine:'Squoosh',copied:true});
 const converter={id:'universal-converter',title:'Universal file converter',description:'Convert supported images, audio and documents between formats.',actions:reachable.get('https://review-vert.yorphives-freemium-review.pages.dev/')?[{slug:'universal-converter',label:'Open file converter',href:'https://review-vert.yorphives-freemium-review.pages.dev/',engine:'VERT',copied:true}]:[]};
 const count=groups.flatMap(g=>g.cards).length;
 const copied=operations.map(selected).filter(x=>x.copied).length;
 const icon=(g)=>'<span class="ys-icon" aria-hidden="true">'+esc(g.icon)+'</span>';
 function card(c,g){
  const byUrl=new Map();
  for(const a of c.actions){const existing=byUrl.get(a.href);if(existing){existing.labels.push(a.label);existing.slugs.push(a.slug);}else byUrl.set(a.href,{...a,labels:[a.label],slugs:[a.slug]});}
  const actions=[...byUrl.values()];
  const search=[g.title,c.title,c.description,...c.actions.flatMap(a=>[a.label,a.slug.replaceAll('-',' ')])].join(' ');
  const head=icon(g)+'<div class="ys-card-copy"><h3>'+esc(c.title)+'</h3><p>'+esc(c.description)+'</p></div>';
  if(actions.length===1)return '<article class="ys-card" id="ys-'+esc(c.id)+'" data-ys-card data-search="'+esc(search)+'"><a class="ys-card-main" href="'+esc(actions[0].href)+'" data-ys-action data-search="'+esc(actions[0].labels.join(' ')+' '+search)+'">'+head+'<span class="ys-arrow" aria-hidden="true">↗</span></a></article>';
  return '<article class="ys-card" id="ys-'+esc(c.id)+'" data-ys-card data-search="'+esc(search)+'"><details data-ys-details><summary class="ys-card-main">'+head+'<span class="ys-arrow" aria-hidden="true">⌄</span></summary><div class="ys-actions">'+actions.map(a=>'<a href="'+esc(a.href)+'" data-ys-action data-search="'+esc(a.labels.join(' ')+' '+a.slugs.join(' ').replaceAll('-',' '))+'"><span>'+esc(a.labels.join(' · '))+'</span><span aria-hidden="true">↗</span></a>').join('')+'</div></details></article>';
 }
 const sections=groups.map(g=>'<section class="ys-group" data-ys-group="'+esc(g.id)+'" aria-labelledby="ys-group-'+esc(g.id)+'"><header class="ys-group-header"><div><p class="ys-kicker">'+esc(g.icon)+' / WORKSPACE</p><h2 id="ys-group-'+esc(g.id)+'">'+esc(g.title)+'</h2><p>'+esc(g.description)+'</p></div><span class="ys-count">'+g.cards.length+' tools</span></header><div class="ys-grid">'+g.cards.map(c=>card(c,g)).join('')+'</div></section>').join('');
 const filters='<div class="ys-filters" role="group" aria-label="Filter tools"><button type="button" data-ys-filter="all" aria-pressed="true">All tools</button>'+groups.map(g=>'<button type="button" data-ys-filter="'+esc(g.id)+'" aria-pressed="false">'+esc(g.title.replace(' Studio',''))+'</button>').join('')+'<button type="button" data-ys-filter="converter" aria-pressed="false">File converter</button><button type="button" data-ys-filter="saved" aria-pressed="false">♡ Saved</button></div>';
 const converterSection='<section class="ys-universal" data-ys-group="converter" aria-labelledby="ys-universal-title"><div class="ys-universal-copy"><p class="ys-kicker">UNIVERSAL / FILE CONVERSION</p><h2 id="ys-universal-title">One converter.<br><em>Many formats.</em></h2><p>'+esc(converter.description)+'</p></div>'+(converter.actions.length?'<a class="ys-primary" data-ys-card data-search="universal file converter convert audio video documents" href="'+esc(converter.actions[0].href)+'">Open file converter <span aria-hidden="true">↗</span></a>':'<p>Converter preview unavailable. Use the format-specific tools above.</p>')+'</section>';
 const markup='<div class="yh-studios" data-yh-studios><section class="ys-intro"><div><p class="ys-kicker"><span class="ys-dot"></span> YORPHIVES FREE TOOLS</p><h2>Find a tool.<br><em>Finish the task.</em></h2><p>PDFs, images, data and everyday work. Choose what you need to do, not which software to use.</p></div><div class="ys-intro-count"><strong>'+count+'</strong><span>TASK-BASED TOOLS</span><small>7 workspaces · 63 existing operations retained</small></div></section><section class="ys-search" role="search" aria-label="Search Free Tools"><label for="ys-search">What do you need to do?</label><div class="ys-input"><span aria-hidden="true">⌕</span><input id="ys-search" type="search" placeholder="Try rotate PDF, compress image, Excel to CSV…" autocomplete="off"><button type="button" data-ys-clear hidden>Clear</button></div>'+filters+'<p data-ys-status role="status" aria-live="polite">Browse '+count+' task cards and the file converter.</p></section><div class="ys-empty" data-ys-empty hidden><strong>No matching tools.</strong><p>Try a simpler search or choose another workspace.</p></div>'+sections+converterSection+'<aside class="ys-review"><p><strong>Preview environment.</strong> Use synthetic or non-sensitive files. Processing and download equivalence is still being verified.</p><a href="/freemium-preview/sources.html">Legal &amp; credits</a></aside></div>';
 const injectAssets=h=>requireAnchor(requireAnchor(h,'</head>','<link rel="stylesheet" href="'+css+'">\n</head>'),'</body>','<script type="module" src="'+js+'"></script>\n</body>');
 const read=p=>readFile(resolve(dest,p),'utf8');
 const write=(p,s)=>writeFile(resolve(dest,p),s);
 // Preserve the technical review for testers, not in the user-facing card grid.
 await write('freemium-preview/review-status.html',await read('freemium-preview/replacements.html'));
 await write('freemium-preview/application-review.html',await read('freemium-preview/index.html'));
 // A dedicated legal page, not a second application directory. Original notices,
 // source links and evaluation evidence remain available without occupying tool workspaces.
 const legalApps=[['PDF Studio','bentopdf'],['File Converter','vert'],['Advanced Image Compressor','squoosh'],['Data & Text Studio','toolkit'],['Invoice & Quotation Maker','extra-invoice'],['QR & Barcode Studio','extra-czqr'],['Checksum Tool','extra-checksum'],['Data Cleaner','extra-data-cleaner'],['Archive Manager','extra-unzipify'],['Certificate Maker','extra-certificate'],['Batch File Renamer','extra-renamer'],['Utility Studio','extra-omnitools'],['Developer Studio','extra-it-tools'],['Document Scanner','extra-doc-scanner'],['Image Editor','extra-cloakimg']];
 const legalLinks=legalApps.map(([label,app])=>'<li><a href="https://review-'+app+'.yorphives-freemium-review.pages.dev/yh-ui/legal.html">'+esc(label)+'</a></li>').join('');
 await write('freemium-preview/sources.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Legal &amp; credits | YorpHives</title><link rel="icon" href="/tools/brand-icon.webp"><link rel="stylesheet" href="/freemium-preview/legal-directory.css"></head><body><header><a href="/tools/"><img src="/tools/brand-icon.webp" alt="" width="36" height="36"><strong>yorpHives</strong></a><a href="/tools/">← Free Tools</a></header><main><h1>Legal &amp; credits</h1><p>This preview combines YorpHives interface adaptations with third-party software. Original copyright notices and applicable license terms remain in effect. The respective source information is provided below. No exclusive ownership of third-party code is claimed.</p><h2>Software notices and source information</h2><ul><li><a href="/freemium-preview/credits.html">Image Studio</a></li>'+legalLinks+'</ul><h2>Preview information</h2><p>Use non-sensitive test files. Functional and license compliance review is not complete.</p><p><a href="/freemium-preview/review-status.html">Technical test status</a> · <a href="/freemium-preview/application-review.html">Application review records</a></p></main></body></html>');
 await write('freemium-preview/legal-directory.css','*{box-sizing:border-box}body{margin:0;background:#f5f4ed;color:#17241d;font:16px/1.6 system-ui,sans-serif}header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px clamp(14px,4vw,48px);background:#fffefa;border-bottom:1px solid #cad8c3}header a{display:flex;align-items:center;gap:10px;color:#17241d;text-decoration:none}header a:last-child{background:#d8f36a;padding:10px 16px;border-radius:999px;font-size:14px;font-weight:700}header img{border-radius:9px}main{width:min(800px,calc(100% - 28px));margin:28px auto;padding:clamp(18px,4vw,36px);background:#fffefa;border:1px solid #cad8c3;border-radius:16px}h1{font-size:clamp(28px,5vw,40px);letter-spacing:-.04em}h2{font-size:20px}a{color:#285d37;text-underline-offset:3px}ul{padding-left:22px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 18px}a:focus-visible{outline:3px solid #327b4f;outline-offset:3px}@media(max-width:560px){ul{grid-template-columns:1fr}}');

 // Keep existing directory markup hidden for the existing JS and crawlability regression gates.
 // The visible UI is the single task-based directory. Legacy routes are unchanged.
 let directory=await read('tools/index.html');
 directory=requireAnchor(directory,'<main id="main" class="directory-main">','<main id="main" class="directory-main">'+markup+'<div hidden data-legacy-directory>');
 directory=requireAnchor(directory,'</main>','</div></main>');
 directory=injectAssets(directory);
 await write('tools/index.html',directory);
 // Use identical brand header/footer and task markup for the standalone preview.
 // Fix the legacy relative assets in this alias (absolute hrefs for navigation and directory runtime).
 const standalone=directory.replace('<link rel="icon" href="brand-icon.webp"','<link rel="icon" href="/tools/brand-icon.webp"').replaceAll('src="brand-icon.webp"','src="/tools/brand-icon.webp"').replace('href="directory-next.css"','href="/tools/directory-next.css"').replace('src="directory-search.mjs"','src="/tools/directory-search.mjs"').replaceAll('href="../#','href="/#').replaceAll('href="../catalog.json"','href="/catalog.json"').replaceAll('href="../tools/','href="/tools/').replace('href="./" aria-current="page"','href="/tools/" aria-current="page"').replace('<title>Free tools A–Z | YorpHives</title>','<title>Free Tools | YorpHives</title>');
 await write('freemium-preview/replacements.html',standalone);
 await write('freemium-preview/index.html',standalone);
 for(const p of ['index.html','release-candidate/index.html']){
  let home=await read(p);
  const start='<div class="page-hero page-hero-cream"><div class="shell tools-page-hero">';
  const content='<div class="shell page-content tool-library-content">';
  const pulse='<section class="home-section shell pulse-section" id="yh-pulse"';
  const end='</div>\n '+pulse;
  // Keep old controls available to the site's established catalogue runtime, but out of visible navigation.
  home=requireAnchor(home,start,'<div hidden data-legacy-hero>'+start);
  home=requireAnchor(home,content,'</div>'+content+markup+'<div hidden data-legacy-tools>');
  home=requireAnchor(home,end,'</div></div>\n '+pulse);
  home=injectAssets(home);
  await write(p,home);
 }
 for(const p of ['studio.js','release-candidate/studio.js']){
  const s=await read(p);
  await write(p,s.replace("()=>$('tool-search')?.focus()","()=>($('ys-search')||$('tool-search'))?.focus()"));
 }
 await write('freemium-preview/studio-manifest.json',JSON.stringify({schema:1,previewOnly:true,cardCount:count,operationCount:operations.length,copiedOperations:copied,groups,converter},null,2)+'\n');
 console.log('STUDIO DIRECTORY READY:',count,'task cards;',operations.length,'unique operations;',copied,'reachable copied primary links; universal converter:',converter.actions.length>0);
}
