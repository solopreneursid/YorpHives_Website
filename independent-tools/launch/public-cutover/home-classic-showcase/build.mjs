import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [basePath,originalPath,outPath,transformedPath]=process.argv.slice(2);
const [base,original,out]=[basePath,originalPath,outPath].map(x=>path.resolve(x));
const mf='.well-known/yorphives-release.json';
const sha=v=>createHash('sha256').update(v).digest('hex');
const fingerprint=assets=>sha(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)).map(([f,h])=>f+':'+h+'\n').join(''));
const read=(dir,f)=>fs.readFileSync(path.join(dir,f),'utf8');
const prior=JSON.parse(read(base,mf)),was=JSON.parse(read(original,mf));
assert.equal(prior.assetFingerprint,'38179937b6a34ab8c60ec00b6729a994c14b23e0eb108cb19d0a97f9ba4611d6');
assert.equal(was.assetFingerprint,'118d308135f14a8f772a72379759a0973821a708801f271ffd10da52c2b4963b');
assert.equal(fingerprint(prior.assets),prior.assetFingerprint);
assert.equal(fingerprint(was.assets),was.assetFingerprint);
for(const [f,h] of Object.entries(prior.assets))assert.equal(sha(fs.readFileSync(path.join(base,f))),h,f);
for(const f of ['index.html','showcase.mjs','showcase.css'])assert.equal(sha(read(original,f)),was.assets[f],f);
assert.equal(prior.assets['showcase.css'],was.assets['showcase.css'],'original stylesheet drift');
assert.equal(prior.assets['surfaces.css'],was.assets['surfaces.css'],'original background drift');
assert.equal(prior.assets['studio.css'],was.assets['studio.css'],'original layout drift');
const transformed=fs.readFileSync(transformedPath,'utf8');
assert.equal(sha(transformed),'0a4db3fcaf3b46805da53dab778af7b5779faa0305d5a0ed385455f73794c3f8');
assert.ok(!fs.existsSync(out));fs.cpSync(base,out,{recursive:true});
const assets={...prior.assets};
const write=(f,s)=>{fs.writeFileSync(path.join(out,f),s);assets[f]=sha(s);};
const swap=(html,pattern,replacement)=>{
 assert.equal(html.split(pattern).length,2,String(pattern));return html.replace(pattern,()=>replacement);
};
const originalSection=read(original,'index.html').match(/<section class="home-section featured-section" aria-labelledby="featured-title">[\s\S]*?<\/section>/)?.[0];
assert.ok(originalSection);
const section=originalSection.replace('class="home-section featured-section"','class="home-section featured-section" id="live-showcase"')
 .replace('approved HQventures products','public HQventures apps').replace('published tools and approved ventures','published tools and public HQventures apps');
const patch=html=>swap(swap(swap(html,
 /<section class="home-section featured-section" id="live-showcase" aria-labelledby="featured-title">[\s\S]*?<\/section>/,section),
 '<link rel="stylesheet" href="/showcase-shelf-v2.css">','<link rel="stylesheet" href="showcase.css">\n<link rel="stylesheet" href="/showcase-classic-v3.css">'),
 'src="/studio-tools-nav-v2.mjs"','src="/studio-tools-nav-v3.mjs"');
write('index.html',patch(read(base,'index.html')));
write('showcase-classic-v3.css',fs.readFileSync(new URL('./showcase-classic-v3.css',import.meta.url),'utf8'));
const nav=read(base,'studio-tools-nav-v2.mjs');
write('studio-tools-nav-v3.mjs',swap(swap(nav,
 "import {createLiveShowcase} from './showcase-shelf-v2.mjs';","import {createRotatingShowcase} from './showcase-classic-v3.mjs';"),
 "const showcase=createLiveShowcase(document.getElementById('live-showcase'));",
 "const showcase=createRotatingShowcase(document.getElementById('featured-tools-grid'),document.getElementById('showcase-pause'));"));
let originalCode=read(original,'showcase.mjs');
const nodeOffset=originalCode.indexOf('const node=(tag');
assert.ok(nodeOffset>0);
const go=originalCode.slice(nodeOffset);
let engine=`/* Original homepage card grid and flips, connected to current public sources. */
import {toolItems,listedPilots,launchedApps,selectPicks,summarize} from './showcase-shelf-v2.mjs';
const ROTATE_INTERVAL_MS=2700;
const FLIP_DURATION_MS=680;
const SHOWCASE_SIZE=6;
const canonical=href=>new URL(href,'https://yorphives.com/').href.replace(/\\/$/,'');
export function eligibleShowcaseItems(workbench,published,doc){
 const seen=new Set();
 return [...launchedApps(published),...listedPilots(doc),...toolItems(workbench)].filter(item=>{
  const key=canonical(item.href);
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).map(item=>({...item,url:item.href,name:item.title,description:summarize(item.description),
  category:item.label,showcaseKind:item.kind==='app'?'venture':'tool'}));
}
export function selectShowcaseItems(pool,size=SHOWCASE_SIZE,rng=Math.random){
 return selectPicks(pool,{size,rng});
}
export function chooseShowcaseReplacement(pool,visible,slot,rng=Math.random,preferredUrls=[]){
 const current=visible[slot];
 if(!current)return null;
 const active=new Set(visible.map(item=>item.url));
 const valid=pool.filter(item=>item.showcaseKind===current.showcaseKind&&!active.has(item.url));
 if(!valid.length)return null;
 const preferred=valid.filter(item=>preferredUrls.includes(item.url));
 const choices=preferred.length?preferred:valid;
 return choices[Math.min(choices.length-1,Math.max(0,Math.floor(rng()*choices.length)||0))];
}
`+go;
engine=swap(engine," link.href='/'+item.url;"," link.href=item.url;\n link.dataset.kind=item.kind;");
engine=swap(engine,"const type=item.showcaseKind==='venture'?'HQVENTURES · LAUNCHED':","const type=item.showcaseKind==='venture'?'HQVENTURES · '+item.label.toUpperCase():");
engine=swap(engine,"'Explore product →':'Open tool →'","'Open app →':'Open tool →'");
engine=swap(engine," let pendingNew=new Set(),destroyed=false,tabVisible=!document.hidden;"," let pendingNew=new Set(),destroyed=false,tabVisible=!document.hidden;\n let catalog=[],workbench=[],registryReady=false;");
engine=swap(engine," const timer=window.setInterval(rotateOne,Math.max(1200,interval));\n return {\n  update(items){\n   if(destroyed)return;\n   const next=eligibleShowcaseItems(items);",
 ` const timer=window.setInterval(rotateOne,Math.max(1200,interval));
 void import('/tools/workbench/productivity-core.mjs').then(({tools})=>{
  if(Array.isArray(tools))workbench=tools;
 }).catch(()=>{}).finally(()=>{registryReady=true;refresh();});
 function refresh(){
   if(destroyed||!registryReady)return;
   const next=eligibleShowcaseItems(workbench,catalog,document);`);
engine=swap(engine,'   if(!currentValid){paint(next);return}',
 `   const toolCount=next.filter(item=>item.kind==='tool').length;
   const appCount=next.length-toolCount;
   const targetApps=Math.min(appCount,Math.max(0,SHOWCASE_SIZE-Math.min(toolCount,SHOWCASE_SIZE-Math.min(2,appCount))));
   const currentApps=slots.filter(slot=>slot.item.kind==='app').length;
   if(!currentValid||currentApps!==targetApps||slots.length!==Math.min(SHOWCASE_SIZE,next.length)){paint(next);return}`);
engine=swap(engine,/   if\(next\.some\(item=>item\.showcaseKind==='venture'\)[\s\S]*?\n  },\n  destroy\(\)\{/,
 ` }
 return {
  update(items){catalog=Array.isArray(items)?items:[];refresh();},
  destroy(){`);
write('showcase-classic-v3.mjs',engine);
const next={...prior,assetFingerprint:fingerprint(assets),assets:Object.fromEntries(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)))};
fs.writeFileSync(path.join(out,mf),JSON.stringify(next,null,2)+'\n');
const expected=patch(transformed);
fs.writeFileSync(out+'-transformed.html',expected);
console.log(JSON.stringify({assetFingerprint:next.assetFingerprint,originHomepage:assets['index.html'],transformedHomepage:sha(expected),historicStyle:assets['showcase.css']}));
