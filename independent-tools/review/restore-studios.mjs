// Adapted from original YorpHives scripts/studio-directory.mjs, pinned 2680e59fa93e70fb22c8633413a9970ee258bb87.
// Preserve original card headings, group order, layout, palette and search. Only route/availability changes.
import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {catalog} from './catalog.mjs';
import {productivityHead,dashboardMarkup} from './productivity-markup.mjs';
import {mapped,additions,qualificationOnly} from './studio-engine-map.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function restoreStudioDirectory(root,out,{internalRoutes=null}={}){
 const base=join(root,'original-ui'),config=JSON.parse(await readFile(join(base,'freemium-preview/studios.json'),'utf8'));
 const byId=new Map(catalog.map(t=>[t[0],t]));
 const cards=config.groups.flatMap(g=>g.cards);
 if(cards.length!==34||config.groups.length!==7||new Set(cards.map(c=>c.id)).size!==34)throw Error('Original studio baseline changed');
 const used=new Set(),routes=[];
 for(const g of config.groups)for(const c of g.cards){
  const actions=[],seen=new Set();
  for(const op of c.operations){
   const target=mapped[op];
   if(!target){if(!qualificationOnly[op])throw Error('Missing migration implementation: '+op);if(internalRoutes){const r=internalRoutes[op];if(!r)throw Error('Missing internal route: '+op);actions.push({original:op,id:op,label:r.title,available:true,qualification:true,href:'/qualification/'+op+'.html',engine:qualificationOnly[op]});}else actions.push({original:op,label:op.replaceAll('-',' '),available:false,engine:qualificationOnly[op],reason:'Internal qualification only; distribution clearance pending'});continue;}
   if(!byId.has(target))throw Error('Mapped engine unavailable: '+target);
   if(seen.has(target))continue;seen.add(target);used.add(target);
   const t=byId.get(target);actions.push({id:target,label:t[1],available:true,href:'/tools/'+target+'/'});
  }
  for(const target of additions[c.id]||[]){
   if(seen.has(target))continue;if(!byId.has(target))throw Error('Additional engine unavailable: '+target);
   seen.add(target);used.add(target);const t=byId.get(target);actions.push({id:target,label:t[1],available:true,href:'/tools/'+target+'/'});
  }
  c.actions=actions;routes.push({card:c.id,operations:c.operations,actions});
 }
 if(used.size!==catalog.length||catalog.some(t=>!used.has(t[0])))throw Error('Independent catalog has unmapped tools');
 const icon=g=>'<span class="ys-icon" aria-hidden="true">'+esc(g.icon)+'</span>';
 function card(c,g){
  const search=[g.title,c.title,c.description,...c.actions.map(a=>a.label)].join(' ');
  const head=icon(g)+'<div class="ys-card-copy"><h3>'+esc(c.title)+'</h3><p>'+esc(c.description)+'</p></div>';
  const avail=c.actions.filter(a=>a.available);
  const start='<article class="ys-card" id="ys-'+esc(c.id)+'" data-ys-card data-search="'+esc(search)+'">';
  const active=a=>'<a href="'+esc(a.href)+'" data-ys-action data-engine="'+esc(a.id)+'" data-search="'+esc(a.label)+'"><span>'+esc(a.label)+'</span><span aria-hidden="true">↗</span></a>';
  if(c.actions.length===1&&avail.length===1)return start+'<a class="ys-card-main" href="'+esc(avail[0].href)+'" data-ys-action data-engine="'+esc(avail[0].id)+'" data-search="'+esc(search)+'">'+head+'<span class="ys-arrow" aria-hidden="true">↗</span></a></article>';
  const id='ys-dialog-'+c.id;
  return start+'<button type="button" class="ys-card-main ys-dialog-trigger" data-ys-open="'+esc(id)+'" aria-haspopup="dialog" aria-controls="'+esc(id)+'">'+head+'<span class="ys-arrow" aria-hidden="true">↗</span></button><dialog class="ys-picker" id="'+esc(id)+'" aria-labelledby="'+esc(id)+'-title"><div class="ys-picker-head"><div>'+icon(g)+'<h3 id="'+esc(id)+'-title">'+esc(c.title)+'</h3></div><button type="button" class="ys-picker-close" data-ys-close aria-label="Close tool options">×</button></div><p class="ys-picker-description">'+esc(c.description)+'</p><div class="ys-actions">'+c.actions.map(a=>a.available?active(a):'<span class="ys-unavailable"><span>'+esc(a.label)+'</span><small>Not yet available</small></span>').join('')+'</div></dialog></article>';
 }
 const sections=config.groups.map(g=>'<section class="ys-group" data-ys-group="'+esc(g.id)+'" aria-labelledby="ys-group-'+esc(g.id)+'"><header class="ys-group-header"><div><p class="ys-kicker">'+esc(g.icon)+' / WORKSPACE</p><h2 id="ys-group-'+esc(g.id)+'">'+esc(g.title)+'</h2><p>'+esc(g.description)+'</p></div><span class="ys-count">'+g.cards.length+' tools</span></header><div class="ys-grid">'+g.cards.map(c=>card(c,g)).join('')+'</div></section>').join('');
 const filters='<div class="ys-filters" role="group" aria-label="Filter tools"><button type="button" data-ys-filter="all" aria-pressed="true">All tools</button>'+config.groups.map(g=>'<button type="button" data-ys-filter="'+esc(g.id)+'" aria-pressed="false">'+esc(g.title.replace(' Studio',''))+'</button>').join('')+'<button type="button" data-ys-filter="saved" aria-pressed="false">♡ Saved</button></div>';
 const markup='<div class="yh-studios" data-yh-studios><section class="ys-intro"><div><p class="ys-kicker"><span class="ys-dot"></span> YORPHIVES FREE TOOLS</p><h2>Find a tool.<br><em>Finish the task.</em></h2><p>PDFs, images, data and everyday work. Choose what you need to do, not which software to use.</p></div><div class="ys-intro-count"><strong>34</strong><span>TASK-BASED TOOLS</span><small>7 workspaces · '+(catalog.length+(internalRoutes?Object.keys(internalRoutes).length:0))+' available processing tools in preview</small></div></section>'+dashboardMarkup+'<section class="ys-search" role="search" aria-label="Search Free Tools"><label for="ys-search">What do you need to do?</label><div class="ys-input"><span aria-hidden="true">⌕</span><input id="ys-search" type="search" placeholder="Try rotate PDF, compress image, Excel to CSV…" autocomplete="off"><button type="button" data-ys-clear hidden>Clear</button></div>'+filters+'<p data-ys-status role="status" aria-live="polite">Browse 34 task cards.</p></section><div class="ys-empty" data-ys-empty hidden><strong>No matching tools.</strong><p>Try a simpler search or choose another workspace.</p></div>'+sections+'<section class="ys-universal"><div class="ys-universal-copy"><p class="ys-kicker">UNIVERSAL / FILE CONVERSION</p><h2>One converter.<br><em>Many formats.</em></h2><p>Convert supported images, spreadsheets and documents in one place. Choose compatible formats and download individually or as a batch.</p></div><div class="ys-universal-actions"><a class="ys-universal-launch" href="/tools/converter/">Open file converter <span aria-hidden="true">↗</span></a><p>JPEG · PNG · WebP · CSV · JSON · XLSX · DOCX · PDF output</p><p><a href="/tools/file-workflows/">Presets, archives and file utilities</a></p></div></section><aside class="ys-review"><p><strong>Preview environment.</strong> Use synthetic or non-sensitive files. '+(internalRoutes?'Full-engine local qualification build. Advanced routes are for internal testing only; distribution is not approved.':'Unavailable operations are undergoing engine security and distribution checks.')+'</p><a href="/notices.html">Legal &amp; credits</a><a href="/plans.html">Free &amp; Premium</a><a href="/release-manifest.json">Release evidence</a></aside></div>';
 // Retain the original directory shell, but remove live-site interactions and the old hidden directory runtime.
 let shell=await readFile(join(base,'tools/index.html'),'utf8');
 shell=shell.replace('<title>Free tools A–Z | YorpHives</title>','<title>Free Tools | YorpHives Preview</title><meta name="robots" content="noindex,nofollow">')
 .replace('href="brand-icon.webp"','href="/tools/brand-icon.webp"').replaceAll('src="brand-icon.webp"','src="/tools/brand-icon.webp"')
 .replace('href="directory-next.css"','href="/tools/directory-next.css"')
 .replace(/<link rel="stylesheet" href="\/interaction.css">\s*/,'').replace(/<script type="module" src="\/interaction.mjs"><\/script>\s*/,'')
 .replace(/<link rel="alternate"[^>]+>\s*/,'').replace(/<script type="module" src="(?:directory-search.mjs|\/insights-client.mjs)"><\/script>\s*/g,'')
 .replaceAll('href="../#','href="https://yorphives.com/#').replace('href="./" aria-current="page"','href="/tools/" aria-current="page"')
 .replaceAll('href="https://yorphives.com/#tools"','href="/tools/"')
 .replace(/<button type="button" id="anonymous-analytics-toggle"[^>]*>.*?<\/button>/,'<a href="/notices.html">Legal &amp; credits</a>')
 .replace('</head>','<link rel="stylesheet" href="/freemium-preview/studios.css"><link rel="stylesheet" href="/studio-availability.css"><link rel="stylesheet" href="/studio-picker.css">'+productivityHead+'</head>')
 .replace(/<main id="main" class="directory-main">[\s\S]*?<\/main>/,'<main id="main" class="directory-main">'+markup+'</main>')
 .replace('</body>','<script type="module" src="/freemium-preview/studios.mjs"></script></body>');
 if(!shell.includes(markup)||shell.includes('insights-client.mjs'))throw Error('Original directory shell adaptation failed');
 await mkdir(join(out,'freemium-preview'),{recursive:true});await mkdir(join(out,'tools'),{recursive:true});
 for(const p of ['studios.css','studios.mjs'])await cp(join(base,'freemium-preview',p),join(out,'freemium-preview',p));
 for(const p of ['directory-next.css','brand-icon.webp','save-tool.mjs'])await cp(join(base,'tools',p),join(out,'tools',p));
 await cp(join(root,'studio-picker.mjs'),join(out,'freemium-preview/studios.mjs'));
 await cp(join(root,'studio-picker.css'),join(out,'studio-picker.css'));
 await writeFile(join(out,'studio-availability.css'),'.ys-unavailable{display:flex;justify-content:space-between;gap:8px;padding:10px 11px;min-height:44px;border-radius:8px;background:#f5f4ed;color:#657264;font-size:12px;text-transform:capitalize}.ys-unavailable small{white-space:nowrap;font-size:10px;color:#59664f}.ys-card-copy h3{margin:0}.ys-universal{margin-bottom:16px}.ys-universal-actions{display:grid;gap:12px;align-content:center;justify-items:start;min-width:0}.ys-universal-launch{display:inline-flex;gap:14px;align-items:center;background:#e4f4b6;color:#173728!important;font-weight:800;border-radius:10px;padding:13px 20px;text-decoration:none;min-height:46px}.ys-universal-launch:hover{background:#f2fbd8}.ys-universal-actions p{font-size:13px;color:#c5d8ca;margin:0;overflow-wrap:anywhere}');
 for(const path of ['index.html','tools/index.html','freemium-preview/replacements.html'])await writeFile(join(out,path),shell);
 await writeFile(join(out,'studio-manifest.json'),JSON.stringify({sourceRevision:'2680e59fa93e70fb22c8633413a9970ee258bb87',cardCount:cards.length,groupCount:config.groups.length,originalOperationCount:cards.reduce((n,c)=>n+c.operations.length,0),qualificationOnly,internalQualification:Boolean(internalRoutes),availableEngines:[...used,...(internalRoutes?Object.keys(internalRoutes):[])].sort(),routes},null,2));
 console.log('RESTORED STUDIO DIRECTORY',cards.length,config.groups.length,used.size);
}
