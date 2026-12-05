// Preview-only replacement entry points. Preserve legacy implementations and their URLs.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {availableCandidates} from './replacement-candidates.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export async function addReplacementDirectory(root,dest){
 const config=JSON.parse(await readFile(resolve(root,'freemium-preview/replacements.json'),'utf8'));
 const catalog=JSON.parse(await readFile(resolve(root,'catalog.json'),'utf8')).items.filter(x=>x.type==='tool'&&x.directoryHidden!==true);
 const known=new Set(catalog.map(x=>x.url.split('/')[1]));
 const candidates=JSON.parse(await readFile(resolve(root,'freemium-preview/replacement-candidates.json'),'utf8'));
 const availability=await availableCandidates(candidates);
 // Preserve original routes. Reachable candidate pages are additional review links,
 // not a claim of equivalent functionality or a production approval.
 for(const c of availability.filter(x=>x.available)){
  for(const [slug,path] of Object.entries(c.routes)){
   if(known.has(slug)&&c.routesReady[path]&&!(config.replacements[slug]?.name==='24Picture')){
    config.replacements[slug]={name:c.name,url:new URL(path,c.origin).href};
    config.notes[slug]='Hosted preview verified; compare output with the original before replacing permanently.';
   }
  }
 }
 const extraCards=availability.map(c=>'<article class="lab-card"><strong>'+esc(c.name)+'</strong><p>'+(c.available?'<a href="'+esc(c.origin)+'/">Open application →</a>':'Source acquired · preview not available yet')+'</p><small>'+esc(c.reason)+'</small><p><a href="https://github.com/'+esc(c.source.repository)+'/tree/'+esc(c.source.sha)+'">Pinned source</a></p></article>').join('');
 await writeFile(resolve(dest,'freemium-preview/replacement-availability.json'),JSON.stringify(availability.map(c=>({id:c.id,available:c.available,reason:c.reason})),null,2));

 if(Object.keys(config.replacements).some(k=>!known.has(k)))throw Error('Unknown replacement slug');
 const rows=catalog.map(item=>{
  const slug=item.url.split('/')[1],replacement=config.replacements[slug],title=item.title||item.name;
  if(!title)throw Error('Missing tool name: '+slug);
  const original='/'+item.url;
  return {slug,title,category:item.category,original,replacement};
 });
 const cards=rows.map(r=>'<article class="lab-card"><strong>'+esc(r.title)+'</strong><small>'+esc(r.category)+'</small><p>'+(r.replacement?'<a href="'+esc(r.replacement.url)+'">Open copied tool →</a><br><small>'+esc(r.replacement.name)+'</small><br><a href="'+esc(r.original)+'">Original implementation</a>':'<a href="'+esc(r.original)+'">Open existing tool →</a><br><small>Replacement not qualified</small>')+'</p>'+(config.notes[r.slug]?'<small>'+esc(config.notes[r.slug])+'</small>':'')+'</article>').join('');
 const count=rows.filter(x=>x.replacement).length;
 const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>YorpHives replacement tools preview</title><link rel="stylesheet" href="/freemium-preview/preview.css"></head><body><nav class="lab-nav"><a href="/#tools">← Free Tools</a><a href="/freemium-preview/">All cloned suites</a></nav><header class="lab-heading"><h1>Free Tools — replacement preview</h1><p>'+count+' copied tool entry points · '+(rows.length-count)+' existing tools retained · '+rows.length+' total. Preview only. Test with non-sensitive files.</p></header><main class="lab-grid">'+cards+'</main><header class="lab-heading"><h2>Additional cloned applications</h2><p>Links are enabled only when the pinned preview is reachable. The original tools remain available.</p></header><main class="lab-grid">'+extraCards+'</main></body></html>';
 await writeFile(resolve(dest,'freemium-preview/replacements.html'),page);
 // Original tool paths are deliberately not redirected before acceptance. Add a primary replacement entry.
 for(const row of rows.filter(x=>x.replacement)){
  const path=resolve(dest,row.original.slice(1),'index.html');
  const content=await readFile(path,'utf8');
  const banner='<aside style="margin:16px auto;padding:16px;max-width:900px;border:1px solid #bbd7cc;background:#edf7f1;color:#17382b;border-radius:10px" aria-label="Replacement preview"><strong>Copied tool preview: '+esc(row.replacement.name)+'</strong> <a style="color:#125f45;text-decoration:underline" href="'+esc(row.replacement.url)+'">Open replacement →</a><p style="margin:5px 0">The original tool below is retained for comparison.</p></aside>';
  if(!/<body\b[^>]*>/i.test(content))throw Error('Missing body: '+row.slug);
  await writeFile(path,content.replace(/<body\b[^>]*>/i,m=>m+banner));
 }
 for(const p of ['index.html','release-candidate/index.html','tools/index.html','freemium-preview/index.html']){
  const path=resolve(dest,p),content=await readFile(path,'utf8');
  const link='<div class="directory-callout" style="padding:12px;margin:12px auto;max-width:960px"><a href="/freemium-preview/replacements.html"><strong>Open the new 63-tool replacement directory →</strong></a></div>';
  const anchor=p==='freemium-preview/index.html'?'</nav>':p==='tools/index.html'?'<section class="directory-finder"':'<div class="tool-category-row">';
  if(!content.includes(anchor))throw Error('Missing replacement directory anchor: '+p);
  await writeFile(path,content.replace(anchor,p==='freemium-preview/index.html'?anchor+link:link+anchor));
 }
 const {addStudioDirectory}=await import('./studio-directory.mjs');
 await addStudioDirectory(root,dest,rows);
 console.log('PREVIEW REPLACEMENTS:',count,'copied entry points;',rows.length-count,'existing retained');
}
