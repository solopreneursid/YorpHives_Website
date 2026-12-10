// Prepare a production-target artifact. No I/O to Cloudflare or auto-promotion.
import assert from 'node:assert/strict';
import {cp,lstat,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {brandProfile} from '../../review/live-brand.mjs';
const args=process.argv.slice(2);
assert.equal(args.length,4,'Use LIVE_VERIFIED_DIST SCOPED_CANDIDATE NEW_OUTPUT TOOLKIT_SOURCE_SHA');
const [live,staged,out]=args.slice(0,3).map(x=>resolve(x));
const sourceSha=args[3],scope='/tools/workbench/',scopeDir='tools/workbench';
const rootManifest='.well-known/yorphives-release.json';
const bundleManifest='tools/workbench-release.json';
const classic='tools/classic/index.html';
const mutable=new Set(['tools/index.html','_headers']);
const disabled=new Set(['offline-sw.js','offline-client.mjs','install-app.mjs','app.webmanifest']);
const sha=b=>createHash('sha256').update(b).digest('hex');
const safe=p=>p.split('/').every(s=>s&&s!=='.'&&s!=='..'&&/^[A-Za-z0-9_.-]+$/.test(s));
assert.match(sourceSha,/^[a-f0-9]{40}$/);
for(const a of [live,staged,out])for(const b of [live,staged,out])if(a!==b)assert.ok(!a.startsWith(b+'/'),'Overlapping roots');
assert.equal(new Set([live,staged,out]).size,3);
const read=(p)=>readFile(p,'utf8');
const fingerprint=entries=>sha(Object.entries(entries).sort(([a],[b])=>a.localeCompare(b)).map(([a,b])=>a+':'+b+'\n').join(''));
async function files(root,sub=''){
 const list=[];
 for(const e of await readdir(join(root,sub),{withFileTypes:true})){
  const p=sub?sub+'/'+e.name:e.name;
  assert.ok(safe(p),'Invalid path: '+p);
  if(e.isDirectory())list.push(...await files(root,p));
  else if(e.isFile())list.push(p);
  else throw Error('Unexpected special entry: '+p);
 }
 return list;
}
function countMatch(text,pattern){return [...text.matchAll(pattern)].length;}
function swap(html,find,replacement){
 assert.ok(typeof find==='string'?html.includes(find):find.test(html),'Release copy did not match: '+find);
 return html.replace(find,replacement);
}
// Back up only trusted, exactly reproduced production files.
const before=JSON.parse(await read(join(live,rootManifest)));
assert.equal(before.schemaVersion,1);
assert.equal(before.target,'production');
assert.equal(before.sourceSha,brandProfile.sourceSha);
assert.equal(before.assetFingerprint,brandProfile.assetFingerprint);
assert.equal(fingerprint(before.assets),before.assetFingerprint);
const oldPaths=await files(live);
assert.deepEqual(oldPaths.sort(),[...Object.keys(before.assets),rootManifest].sort(),'Legacy asset inventory changed');
for(const [path,hash] of Object.entries(before.assets)){
 assert.ok(safe(path));
 assert.equal(sha(await readFile(join(live,path))),hash,'Legacy hash changed: '+path);
 assert.ok(!path.startsWith(scopeDir+'/')&&path!==classic&&path!==bundleManifest,'Asset namespace collision');
}
const stagedRoot=join(staged,scopeDir);
const review=JSON.parse(await read(join(stagedRoot,'release-manifest.json')));
assert.equal(review.namespace,scope);
assert.equal(review.revision,sourceSha);
assert.equal(review.brandSource,before.sourceSha);
assert.equal(review.productionApproved,false);
assert.equal(review.noUpload,true);
assert.deepEqual(review.runtimeDependencies,[]);
assert.equal(review.routes.length,85);
const stagedFiles=await files(stagedRoot);
assert.deepEqual(stagedFiles.sort(),[...review.files.map(f=>f.path),'release-manifest.json'].sort(),'Scoped artifact inventory changed');
for(const entry of review.files){
 assert.ok(safe(entry.path));
 assert.equal(sha(await readFile(join(stagedRoot,entry.path))),entry.sha256,'Scoped artifact digest changed: '+entry.path);
}
await assert.rejects(lstat(out),{code:'ENOENT'});
await cp(live,out,{recursive:true,errorOnExist:true,force:false});

function publicHtml(html,path){
 html=swap(html,'<span class="yhb-preview">Private preview</span>','');
 // Replace only the shared chrome links. Runtime/local navigation remains scoped.
 const escScope=scope.replaceAll('/','\\/');
 html=html.replace(new RegExp('href="'+escScope+'tools/"(?= aria-current="page">Free tools|>Free tools<)','g'),'href="/tools/"');
 html=html.replaceAll(scope+'tools/?category=business','/tools/?category=business');
 html=html.replace(/<link\b[^>]*\brel="manifest"[^>]*>/gi,'')
  .replace(/<script\b[^>]*\bsrc="[^"]*\/(?:offline-client|install-app)\.mjs"[^>]*><\/script>/gi,'')
  .replace(/(<title>[^<]+) Preview<\/title>/gi,'$1</title>');
 html=html.replaceAll('Free Tools · Private preview','YorpHives Free Tools')
  .replaceAll('This preview has no file upload service or account requirement.','There is no file upload service or account requirement.')
  .replaceAll('This is a preview; use test copies.','Always keep a copy of your original files.')
  .replaceAll('Preview only; use non-sensitive test files.','Your originals stay on your device.')
  .replaceAll('All available review tools','Free Tools A–Z')
  .replaceAll('This preview contains','These tools contain')
  .replaceAll('This preview ships','These tools use')
  .replaceAll('The preview tools','These tools')
  .replaceAll('in this preview','in Free Tools')
  .replaceAll('from this preview','from Free Tools');
 if(path==='tools/settings/index.html'){
  html=swap(html,/<section><h2>Offline and saved projects<\/h2>[\s\S]*?(?=<button id="yp-delete-projects")/,
   '<section><h2>Saved projects</h2><p>PDF and photo workspaces only store project files on this device when you choose Save. Offline installation is not offered in this release.</p>');
 }
 assert.doesNotMatch(html,/Private preview|<title>[^<]*\bPreview<\/title>|(?:offline-client|install-app)\.mjs|rel="manifest"/i,path);
 assert.equal(countMatch(html,/<footer\b/gi),1,path);
 return html;
}
const newFiles=[];
for(const file of stagedFiles){
 if(disabled.has(file)||file==='release-manifest.json'||file==='robots.txt')continue;
 const to=join(out,scopeDir,file);
 await mkdir(dirname(to),{recursive:true});
 const from=join(stagedRoot,file);
 if(file.endsWith('.html'))await writeFile(to,publicHtml(await read(from),file));
 else await cp(from,to);
 newFiles.push(scopeDir+'/'+file);
}
const baseDirectory=await read(join(out,scopeDir,'tools','index.html'));
const classicSource=await read(join(live,'tools','index.html'));
// The old directory contains relative references resolved from /tools/. Resolve
// those references before storing it at a different URL, without changing tools.
const classicHtml=classicSource.replace(/\b(href|src|action)="([^"]+)"/gi,(x,attr,value)=>{
 if(/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(value))return x;
 const url=new URL(value,'https://yorphives.com/tools/');
 return attr+'="'+url.pathname+url.search+url.hash+'"';
}).replace(/<meta\s+name="robots"[^>]*>/ig,'').replace('</head>','<meta name="robots" content="noindex,follow"></head>');
assert.ok(classicHtml.includes('/tools/directory-next.css')&&classicHtml.includes('/catalog.json'));
await mkdir(dirname(join(out,classic)),{recursive:true});
await writeFile(join(out,classic),classicHtml);
newFiles.push(classic);

const canonical='https://yorphives.com/tools/';
assert.match(baseDirectory,/<meta name="robots" content="noindex,nofollow">/);
const canonicalPage=baseDirectory
 .replace(/<meta\s+name="robots"[^>]*>/ig,'')
 .replace(/<link\b[^>]*\brel="canonical"[^>]*>/ig,'')
 .replace('</head>','<link rel="canonical" href="'+canonical+'"></head>')
 .replace('<ul class="ft-signal">','<p class="ft-classic"><a href="/tools/classic/">Browse the original A–Z tool list</a></p><ul class="ft-signal">');
assert.ok(canonicalPage.includes('href="/tools/classic/"'));
assert.doesNotMatch(canonicalPage,/noindex|Private preview/i);
await writeFile(join(out,'tools','index.html'),canonicalPage);
const scopedCss=join(out,scopeDir,'gallery.css');
await writeFile(scopedCss,await read(scopedCss)+'\n.yh-brand .ft-hero-copy .ft-classic{margin-top:.8rem}.yh-brand .ft-classic a{color:#c8fbef;text-underline-offset:.22em}\n');
const headers=await read(join(live,'_headers'));
await writeFile(join(out,'_headers'),headers.trimEnd()+
 '\n\n# Added Free Tools UI only; existing redirects, APIs, security and caching rules are unchanged.\n'+
 '/tools/\n  Cache-Control: no-cache, max-age=0, must-revalidate\n'+
 '/tools/workbench/*\n  X-Robots-Tag: noindex, follow\n  Referrer-Policy: no-referrer\n  Cache-Control: no-cache, max-age=0, must-revalidate\n'+
 '/tools/classic/\n  X-Robots-Tag: noindex, follow\n');
const bundle={schemaVersion:1,sourceSha,baselineSha:before.sourceSha,baselineFingerprint:before.assetFingerprint,
 publicEntry:'/tools/',classicEntry:'/tools/classic/',namespace:scope,existingToolUrlsPreserved:0,
 workbenchPages:0,offlineInstall:false,remoteProcessing:false,adsOrPaymentsActivated:false};
const names=(await files(out)).filter(x=>x!==rootManifest);
const dist={};
for(const path of names.sort()){
 const b=await readFile(join(out,path));
 assert.ok(b.length<=25*1024*1024,'Asset over Cloudflare limit: '+path);
 const hash=sha(b);
 if(Object.hasOwn(before.assets,path)){
  if(!mutable.has(path))assert.equal(hash,before.assets[path],'Protected legacy asset changed: '+path);
  if(/^tools\/[a-z0-9-]+\/index\.html$/.test(path))bundle.existingToolUrlsPreserved++;
 }else{
  assert.ok(newFiles.includes(path),'Unexpected new asset: '+path);
  if(path.startsWith(scopeDir+'/')&&path.endsWith('.html'))bundle.workbenchPages++;
 }
 dist[path]=hash;
}
assert.equal(bundle.existingToolUrlsPreserved,143);
assert.equal(bundle.workbenchPages,85);
assert.equal(names.length,Object.keys(before.assets).length+newFiles.length);
await writeFile(join(out,bundleManifest),JSON.stringify(bundle,null,2)+'\n');
dist[bundleManifest]=sha(await readFile(join(out,bundleManifest)));
const candidate={schemaVersion:1,site:'YorpHives',target:'production',sourceSha,
 baselineSourceSha:before.sourceSha,baselineAssetFingerprint:before.assetFingerprint,
 assetFingerprint:fingerprint(dist),assets:dist};
await writeFile(join(out,rootManifest),JSON.stringify(candidate,null,2)+'\n');
console.log('PRODUCTION CANDIDATE — not published',JSON.stringify({...bundle,assets:Object.keys(dist).length,assetFingerprint:candidate.assetFingerprint}));
