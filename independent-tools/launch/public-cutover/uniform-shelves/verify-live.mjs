import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const origin='https://yorphives.com';
const [expectedPath,baselinePath]=process.argv.slice(2);
const [m,b]=await Promise.all([expectedPath,baselinePath].map(async p=>JSON.parse(await readFile(p,'utf8'))));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pages=Object.keys(m.assets).filter(path=>path==='tools/index.html'||/^tools\/[a-z0-9-]+\/index\.html$/.test(path)||(path.startsWith('tools/workbench/')&&path.endsWith('.html')));
const differences=Object.keys(m.assets).filter(p=>b.assets[p]!==m.assets[p]);
assert.deepEqual(differences.sort(),[...pages,'tools/yh-tool-shelves-v4.css','tools/yh-tool-shelves-v4.mjs','tools/yh-tool-shelves-v4-directory.mjs'].sort());
for(const path of Object.keys(b.assets))assert.ok(m.assets[path],path);
async function get(path){
 const r=await fetch(origin+path,{signal:AbortSignal.timeout(20000),headers:{'user-agent':'YorpHives-Release-Verification/1.0','cache-control':'no-cache'}});
 assert.equal(r.status,200,path);
 return {headers:r.headers,bytes:Buffer.from(await r.arrayBuffer())};
}
assert.equal(pages.length,230);
const live=JSON.parse((await get('/.well-known/yorphives-release.json')).bytes);
assert.deepEqual(live,m);
const queue=Object.keys(m.assets).filter(p=>differences.includes(p));
let cursor=0;
await Promise.all(Array.from({length:12},async()=>{
 for(let n;(n=cursor++)<queue.length;){
  const path=queue[n],url='/'+path.replace(/\/index\.html$/,'/');
  const {bytes,headers}=await get(url);
  assert.equal(hash(bytes),m.assets[path],path+' drift');
  assert.match(headers.get('content-security-policy')??'',/connect-src 'self'/,path);
  if(path.startsWith('tools/workbench/')||path==='tools/classic/index.html')assert.match(headers.get('x-robots-tag')??'',/noindex/,path);
  if(path.endsWith('.html'))assert.match(bytes.toString(),/data-yh-site-brand/);
 }
}));
const home=await get('/');
assert.equal(hash(home.bytes),'0bc0ea705910882d8a452d7e0ddd8fddb3d4d378781aa1428a5d834a0a6c285e','Unrelated homepage changed');
const health=JSON.parse((await get('/api/monitoring/health')).bytes);
assert.equal(health.ok,true);
for(const path of ['/ads.txt','/catalog.json','/sitemap.xml'])assert.equal(hash((await get(path)).bytes),b.assets[path.slice(1)],path);
console.log(JSON.stringify({pages:pages.length,sharedAssets:queue.length-pages.length,homepageUnchanged:true,health:health.ok,fingerprint:m.assetFingerprint}));
