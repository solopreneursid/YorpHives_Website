// Read-only HTTP acceptance for the exact staged build, or the live build after founder promotion.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [origin,manifestPath,legacyPath]=process.argv.slice(2);
if(!origin||!manifestPath||!legacyPath)throw Error('Use ORIGIN APPROVED_MANIFEST BASELINE_MANIFEST');
const base=new URL(origin);
assert.ok(base.origin===origin&&(!base.username&&!base.password));
assert.ok(base.hostname==='yorphives.com'||base.hostname==='127.0.0.1','Unexpected host');
const [expected,legacy]=await Promise.all([manifestPath,legacyPath].map(async path=>JSON.parse(await readFile(path,'utf8'))));
const get=(path,options={})=>fetch(new URL(path,base),{signal:AbortSignal.timeout(15000),...options});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const identity=await get('/.well-known/yorphives-release.json');
assert.ok(identity.ok,'Release identity unavailable');
const seen=await identity.json();
assert.equal(seen.sourceSha,expected.sourceSha);
assert.equal(seen.assetFingerprint,expected.assetFingerprint);
const route=(name)=>'/'+(name==='index.html'?'':name.replace(/\/index\.html$/,'/'));
let legacyCount=0,workbenchCount=0;
const required=['/tools/','/tools/classic/','/tools/workbench/tools/settings/','/tools/workbench/gallery.css'];
const measured=new Map();
const homepage=await get('/');
assert.ok(homepage.ok,'Homepage failed');
const homepageText=await homepage.text();
// Separate homepage-worker transformations mean the apex HTML is not the
// stored baseline byte stream; the actual navigation and assets are validated.
assert.match(homepageText,/YorpHives/);
const names=Object.keys(expected.assets).filter(p=>p.endsWith('.html')&&(/^tools\/[a-z0-9-]+\/index\.html$/.test(p)||p.startsWith('tools/workbench/')));
let cursor=0;
await Promise.all(Array.from({length:8},async()=>{
 for(let i;(i=cursor++)<names.length;){
  const p=names[i],path=route(p),r=await get(path);
  assert.equal(r.status,200,path);
  const b=Buffer.from(await r.arrayBuffer());
  assert.equal(sha(b),expected.assets[p],path+' artifact mismatch');
  if(p.startsWith('tools/workbench/')){
   workbenchCount++;
   assert.match(r.headers.get('x-robots-tag')||'',/noindex/i,path);
   assert.match(b.toString(),/data-yh-site-brand/);
   assert.doesNotMatch(b.toString(),/Private preview/i);
  }else if(!p.includes('/classic/')){
   legacyCount++;
   assert.equal(expected.assets[p],legacy.assets[p],path+' replaced a legacy tool');
  }
  if(required.includes(path))measured.set(path,r.headers);
 }
}));
assert.equal(legacyCount,143);
assert.equal(workbenchCount,85);
for(const path of required){
 if(!measured.has(path)){
  const r=await get(path);assert.equal(r.status,200,path);
  const p=path.endsWith('/')?path.slice(1)+'index.html':path.slice(1);
  const b=Buffer.from(await r.arrayBuffer());assert.equal(sha(b),expected.assets[p],path);
  if(path==='/tools/'){
   assert.match(b.toString(),/rel="canonical" href="https:\/\/yorphives\.com\/tools\//);
   assert.doesNotMatch(b.toString(),/noindex|private preview/i);
   assert.doesNotMatch(r.headers.get('x-robots-tag')||'',/noindex/i);
   assert.match(r.headers.get('content-security-policy')||'',/connect-src 'self'/);
  }
 }
}
for(const p of ['/tools/workbench/offline-sw.js','/tools/workbench/app.webmanifest'])assert.equal((await get(p)).status,404,p);
const shortcut=await get('/free-tools/',{redirect:'manual'});
assert.equal(shortcut.status,302);
assert.equal(new URL(shortcut.headers.get('location'),base).pathname,'/tools/');
console.log(JSON.stringify({origin,legacyCount,workbenchCount,canonicalTools:true,classicTools:true,legacyRedirect:true,offlineWorkerAbsent:true,assetFingerprint:expected.assetFingerprint}));
