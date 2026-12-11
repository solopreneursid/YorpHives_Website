import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const here=path.dirname(fileURLToPath(import.meta.url)),[baseArg,outArg,transformedPath]=process.argv.slice(2);
const base=path.resolve(baseArg),out=path.resolve(outArg),mf='.well-known/yorphives-release.json';
const read=f=>fs.readFileSync(path.join(base,f),'utf8');
const sha=v=>createHash('sha256').update(v).digest('hex');
const fp=assets=>sha(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)).map(([f,h])=>f+':'+h+'\n').join(''));
const prior=JSON.parse(read(mf));
assert.equal(prior.assetFingerprint,'118d308135f14a8f772a72379759a0973821a708801f271ffd10da52c2b4963b');
assert.equal(prior.assetFingerprint,fp(prior.assets));
for(const [f,h] of Object.entries(prior.assets))assert.equal(sha(fs.readFileSync(path.join(base,f))),h,f);
const origin=read('index.html');
assert.equal(sha(origin),'23ace1b827946436b65de69832ecf6d34be9e59312ec69d39b10c53233a07860');
const transformed=fs.readFileSync(transformedPath,'utf8');
assert.equal(sha(transformed),'0bc0ea705910882d8a452d7e0ddd8fddb3d4d378781aa1428a5d834a0a6c285e');
assert.ok(!fs.existsSync(out));fs.cpSync(base,out,{recursive:true});
const assets={...prior.assets};
const write=(f,s)=>{fs.writeFileSync(path.join(out,f),s);assets[f]=sha(s);};
for(const f of ['showcase-shelf-v2.mjs','showcase-shelf-v2.css'])write(f,fs.readFileSync(path.join(here,f),'utf8'));
const {tools}=await import(pathToFileURL(path.join(base,'tools/workbench/productivity-core.mjs')).href);
const {toolItems,summarize}=await import(pathToFileURL(path.join(out,'showcase-shelf-v2.mjs')).href);
const usable=toolItems(tools);
assert.equal(usable.length,69);
assert.equal(new Set(usable.map(t=>t.href)).size,usable.length);
for(const t of usable)assert.ok(prior.assets[t.href.slice(1)+'index.html'],'unpublished workspace '+t.href);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fallback=['pdf-compress','photo-workspace','csv-reconcile','shopify-payout-auditor','wav-audio','qr-code-generator'].map((id,i)=>{
 const t=usable.find(t=>t.href.endsWith('/'+id+'/'));
 assert.ok(t,id);
 return '<a class="home-pick" data-kind="tool" data-category="'+esc(t.label)+'" href="'+t.href+'"><span class="home-pick-top"><span class="home-pick-icon" aria-hidden="true">'+['PDF','IMG','CSV','Σ','WAV','QR'][i]+'</span><span class="home-pick-label">Free tool · '+esc(t.label)+'</span><span class="home-pick-arrow" aria-hidden="true">↗</span></span><h3>'+esc(t.title)+'</h3><p class="home-pick-description">'+esc(summarize(t.description))+'</p></a>';
}).join('');
const arrow=(which,d)=>'<button type="button" data-pick-'+which+' aria-label="'+(which==='prev'?'Previous pick':'Next pick')+'" aria-controls="featured-tools-grid" aria-disabled="'+(which==='prev')+'"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="'+d+'"/></svg></button>';
const section=`<section class="home-section featured-section" id="live-showcase" aria-labelledby="featured-title">
  <div class="shell">
   <div class="pick-heading">
    <div><p class="section-kicker">LIVE SHOWCASE</p><h2 id="featured-title">Discover what’s <em>live.</em></h2><p>Six picks from our Free Tools and public HQventures apps. Swipe to browse or shuffle for a fresh mix.</p></div>
    <div class="pick-controls" role="group" aria-label="Showcase controls"><button type="button" data-pick-shuffle><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M3 6h4l10 12h4m-4-4 4 4-4 4M3 18h4l3-4m4-4 3-4h4m-4-4 4 4-4 4"/></svg>Shuffle picks</button>${arrow('prev','m15 18-6-6 6-6')}${arrow('next','m9 6 6 6-6 6')}</div>
   </div>
   <div class="featured-tools-grid" id="featured-tools-grid" role="group" aria-label="Live showcase picks, horizontally scrollable" tabindex="0">${fallback}</div>
   <div class="pick-footer"><a class="text-link" href="/tools/">All free tools <svg aria-hidden="true"><use href="#i-arrow"/></svg></a><a class="text-link" href="/#ventures">All HQventures apps <svg aria-hidden="true"><use href="#i-arrow"/></svg></a></div>
   <p class="pick-status" data-pick-status role="status"></p>
  </div>
 </section>`;
const swap=(html,pattern,replacement)=>{assert.equal(html.split(pattern).length,2,String(pattern));return html.replace(pattern,replacement);};
const edit=html=>{
 let result=swap(html,/<section class="home-section featured-section" aria-labelledby="featured-title">[\s\S]*?<\/section>/,()=>section);
 result=swap(result,'href="showcase.css"','href="/showcase-shelf-v2.css"');
 return swap(result,'src="studio-tools-nav-v1.js"','src="/studio-tools-nav-v2.mjs"');
};
write('index.html',edit(origin));
const nav=read('studio-tools-nav-v1.js');
write('studio-tools-nav-v2.mjs',
 swap(swap(swap(nav,"import {createRotatingShowcase} from './showcase.mjs';","import {createLiveShowcase} from './showcase-shelf-v2.mjs';"),
 "const showcase=createRotatingShowcase(document.getElementById('featured-tools-grid'),document.getElementById('showcase-pause'));",
 "const showcase=createLiveShowcase(document.getElementById('live-showcase'));"),
 /^ \$\('featured-tools-grid'\)\.replaceChildren\(make\('p'.*\n/m,
 ''));
const next={...prior,assetFingerprint:fp(assets),assets:Object.fromEntries(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)))};
fs.writeFileSync(path.join(out,mf),JSON.stringify(next,null,2)+'\n');
const expected=edit(transformed);
fs.writeFileSync(out+'-transformed.html',expected);
console.log(JSON.stringify({workbenchItems:usable.length,assetFingerprint:next.assetFingerprint,origin:assets['index.html'],transformed:sha(expected)}));
