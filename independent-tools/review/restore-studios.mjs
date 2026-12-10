// Adapted from original YorpHives scripts/studio-directory.mjs, pinned 2680e59fa93e70fb22c8633413a9970ee258bb87.
// Preserve original task cards, operation mapping and review clearance. The directory shell is independent.
import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {catalog} from './catalog.mjs';
import {productivityHead} from './productivity-markup.mjs';
import {workbenchShell} from './workbench-markup.mjs';
import {mapped,additions,qualificationOnly} from './studio-engine-map.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function restoreStudioDirectory(root,out,{internalRoutes=null,showEngineStudio=false,businessTools=[]}={}){
 const base=join(root,'original-ui'),config=JSON.parse(await readFile(join(base,'freemium-preview/studios.json'),'utf8'));
 const byId=new Map(catalog.map(t=>[t[0],t]));
 const cards=config.groups.flatMap(g=>g.cards);
 if(cards.length!==34||config.groups.length!==7||new Set(cards.map(c=>c.id)).size!==34)throw Error('Original studio baseline changed');
 const used=new Set(),routes=[];
 const retired=[];
 const descriptions={
  'compress-pdf':['Compress PDF','Make supported PDFs smaller without flattening text.'],
  'convert-pdf':['Create a PDF','Make a PDF from photos or export text from Word and Excel.'],
  'scan-ocr':['Document Scanner','Straighten a photographed page and save it as PNG or PDF.'],
  'image-converter':['Image converter','Convert JPEG, PNG, WebP, or supported SVG. Batch options are available.']
 };
 for(const g of config.groups)for(const c of g.cards){
  const actions=[],seen=new Set();
  for(const op of c.operations){
   const target=mapped[op];
   if(!target||!byId.has(target)){
    if(!target&&!qualificationOnly[op])throw Error('Missing migration implementation: '+op);
    if(!target&&internalRoutes){const r=internalRoutes[op];if(!r)throw Error('Missing internal route: '+op);actions.push({original:op,id:op,label:r.title,available:true,qualification:true,href:'/qualification/'+op+'.html',engine:qualificationOnly[op]});}
    else retired.push(op);
    continue;
   }
   if(seen.has(target))continue;seen.add(target);used.add(target);
   const t=byId.get(target);actions.push({id:target,label:t[1],available:true,href:'/tools/'+target+'/'});
  }
  for(const target of additions[c.id]||[]){
   if(seen.has(target)||!byId.has(target))continue;
   seen.add(target);used.add(target);const t=byId.get(target);actions.push({id:target,label:t[1],available:true,href:'/tools/'+target+'/'});
  }
  if(showEngineStudio&&c.id==='compress-pdf'&&!internalRoutes)actions.push({id:'pdf-compress',label:'Compress PDF',available:true,href:'/engine-studio/pdf-compress/'});
  if(showEngineStudio&&c.id==='scan-ocr'&&!internalRoutes)actions.push({id:'document-scan',label:'Open Document Scanner',available:true,href:'/engine-studio/document-scan/'});
  if(!internalRoutes&&descriptions[c.id])[c.title,c.description]=descriptions[c.id];
  c.actions=actions;if(actions.length)routes.push({card:c.id,operations:actions.map(a=>a.id),actions});
 }
 if(used.size!==catalog.length||catalog.some(t=>!used.has(t[0])))throw Error('Independent catalog has unmapped tools');
 for(const g of config.groups)g.cards=g.cards.filter(c=>c.actions.length);
 config.groups=config.groups.filter(g=>g.cards.length);
 const business=config.groups.find(g=>g.id==='business');
 if(businessTools.length){
  if(!business||new Set(businessTools.map(t=>t.id)).size!==businessTools.length)throw Error('Invalid business catalog');
  business.description='Create business documents, check payouts and invoices, and plan stock or project costs.';
  for(const t of businessTools){
   const actions=[{id:t.id,label:t.title,available:true,href:t.path}];
   if(byId.has(t.id)||!/^\/commercial\/[a-z0-9-]+\/$/.test(t.path))throw Error('Invalid Business tool route');
   business.cards.push({id:t.id,title:t.title,description:t.description,eyebrow:t.category,keywords:t.keywords,actions});
   routes.push({card:t.id,operations:[t.id],actions});
   byId.set(t.id,[t.id,t.title]);
  }
 }
 const icon=g=>'<span class="ys-icon" aria-hidden="true">'+esc(g.icon)+'</span>';
 function card(c,g){
  const search=[g.title,c.title,c.description,c.eyebrow,c.keywords,...c.actions.map(a=>a.label)].join(' ');
  const avail=c.actions;
  const head=icon(g)+'<div class="ys-card-copy">'+(c.eyebrow?'<small class="ys-tool-kind">'+esc(c.eyebrow)+'</small>':'')+'<h3>'+esc(c.title)+'</h3><p>'+esc(c.description)+'</p></div>';
  const start='<article class="ys-card" id="ys-'+esc(c.id)+'" data-ys-card data-search="'+esc(search)+'">';
  const active=a=>'<a href="'+esc(a.href)+'" data-ys-action data-engine="'+esc(a.id)+'" data-search="'+esc(a.label)+'"><span>'+esc(a.label)+'</span><span aria-hidden="true">↗</span></a>';
  if(c.actions.length===1&&avail.length===1)return start+'<a class="ys-card-main" href="'+esc(avail[0].href)+'" data-ys-action data-engine="'+esc(avail[0].id)+'" data-search="'+esc(search)+'">'+head+'<span class="ys-arrow" aria-hidden="true">↗</span></a>'+ (byId.has(avail[0].id)?'<button type="button" class="ft-pin" data-ft-pin="'+esc(avail[0].id)+'" aria-label="Save '+esc(avail[0].label)+'" aria-pressed="false">☆</button>':'')+'</article>';
  const id='ys-dialog-'+c.id;
  return start+'<button type="button" class="ys-card-main ys-dialog-trigger" data-ys-open="'+esc(id)+'" aria-haspopup="dialog" aria-controls="'+esc(id)+'">'+head+'<span class="ys-arrow" aria-hidden="true">↗</span></button><dialog class="ys-picker" id="'+esc(id)+'" aria-labelledby="'+esc(id)+'-title"><div class="ys-picker-head"><div>'+icon(g)+'<h3 id="'+esc(id)+'-title">'+esc(c.title)+'</h3></div><button type="button" class="ys-picker-close" data-ys-close aria-label="Close tool options">×</button></div><p class="ys-picker-description">'+esc(c.description)+'</p><div class="ys-actions">'+c.actions.map(active).join('')+'</div></dialog></article>';
 }
 const sections=config.groups.map(g=>'<section class="ys-group" data-ys-group="'+esc(g.id)+'" aria-labelledby="ys-group-'+esc(g.id)+'"><header class="ys-group-header"><div><p class="ys-kicker">'+esc(g.icon)+' / WORKSPACE</p><h2 id="ys-group-'+esc(g.id)+'">'+esc(g.title)+'</h2><p>'+esc(g.description)+'</p></div><span class="ys-count">'+g.cards.length+(g.cards.length===1?' task':' tasks')+'</span></header><div class="ys-grid">'+g.cards.map(c=>card(c,g)).join('')+'</div></section>').join('');
 const shell=workbenchShell({groups:config.groups,toolCount:catalog.length+businessTools.length+(internalRoutes?Object.keys(internalRoutes).length:0),sections,internalRoutes,showEngineStudio,productivityHead,escape:esc,toolTitle:id=>byId.get(id)?.[1]});
 await mkdir(join(out,'freemium-preview'),{recursive:true});await mkdir(join(out,'tools'),{recursive:true});
 for(const p of ['studios.css','studios.mjs'])await cp(join(base,'freemium-preview',p),join(out,'freemium-preview',p));
 for(const p of ['directory-next.css','brand-icon.webp','save-tool.mjs'])await cp(join(base,'tools',p),join(out,'tools',p));
 await cp(join(root,'studio-picker.mjs'),join(out,'freemium-preview/studios.mjs'));
 await cp(join(root,'studio-picker.css'),join(out,'studio-picker.css'));
 await cp(join(root,'workbench.css'),join(out,'workbench.css'));
 await writeFile(join(out,'studio-availability.css'),'.ys-unavailable{display:flex;justify-content:space-between;gap:8px;padding:10px 11px;min-height:44px;border-radius:8px;background:#f5f4ed;color:#657264;font-size:12px;text-transform:capitalize}.ys-unavailable small{white-space:nowrap;font-size:10px;color:#59664f}.ys-card-copy h3{margin:0}.ys-universal{margin-bottom:16px}.ys-universal-actions{display:grid;gap:12px;align-content:center;justify-items:start;min-width:0}.ys-universal-launch{display:inline-flex;gap:14px;align-items:center;background:#e4f4b6;color:#173728!important;font-weight:800;border-radius:10px;padding:13px 20px;text-decoration:none;min-height:46px}.ys-universal-launch:hover{background:#f2fbd8}.ys-universal-actions p{font-size:13px;color:#c5d8ca;margin:0;overflow-wrap:anywhere}');
 for(const path of ['index.html','tools/index.html','freemium-preview/replacements.html'])await writeFile(join(out,path),shell);
 // Old Business directory bookmarks still open the same directory, pre-filtered.
 if(businessTools.length)await writeFile(join(out,'commercial','index.html'),shell.replace('<body class="ft-page"','<body data-ft-default="business" class="ft-page"').replace('Free Tools | YorpHives Preview','Business Tools | YorpHives Preview'));

 await writeFile(join(out,'studio-manifest.json'),JSON.stringify({sourceRevision:'2680e59fa93e70fb22c8633413a9970ee258bb87',cardCount:routes.length,groupCount:config.groups.length,retiredOperationCount:new Set(retired).size,internalQualification:Boolean(internalRoutes),availableEngines:[...used,...businessTools.map(t=>t.id),...(internalRoutes?Object.keys(internalRoutes):[])].sort(),routes},null,2));
 console.log('VERIFIED-ONLY STUDIO DIRECTORY',routes.length,config.groups.length,used.size);
 return {cardCount:routes.length};
}
