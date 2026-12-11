import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const origin='https://yorphives.com';
const [expectedPath,baselinePath,expectedHomePath]=process.argv.slice(2);
const [m,b,html]=await Promise.all([expectedPath,baselinePath,expectedHomePath].map(p=>readFile(p))).then(([x,y,z])=>[JSON.parse(x),JSON.parse(y),z]);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const differences=Object.keys(m.assets).filter(p=>b.assets[p]!==m.assets[p]).sort();
assert.deepEqual(differences,['index.html','showcase-classic-v3.css','showcase-classic-v3.mjs','studio-tools-nav-v3.mjs']);
for(const f of Object.keys(b.assets))assert.ok(m.assets[f],f);
async function fetchLive(path){
 const r=await fetch(origin+path,{signal:AbortSignal.timeout(18000),headers:{'user-agent':'YorpHives-Release-Verification/1.0','cache-control':'no-cache'}});
 assert.equal(r.status,200,path);return {bytes:Buffer.from(await r.arrayBuffer()),headers:r.headers};
}
const [release,home,...rest]=await Promise.all([
 fetchLive('/.well-known/yorphives-release.json'),fetchLive('/'),
 ...['showcase.css','showcase-classic-v3.mjs','studio-tools-nav-v3.mjs','ads.txt','catalog.json','sitemap.xml','tools/','hqventures/','api/monitoring/health','showcase-classic-v3.css'].map(f=>fetchLive('/'+f))
]);
assert.deepEqual(JSON.parse(release.bytes),m);
assert.equal(hash(home.bytes),hash(html),'Home transformation drift');
assert.match(home.bytes.toString(),/name="google-adsense-account"/);
assert.match(home.bytes.toString(),/id="showcase-pause"/);
assert.doesNotMatch(home.bytes.toString(),/data-pick-shuffle/);
assert.match(home.bytes.toString(),/id="taxpulse-public-pilot"/);
assert.match(home.bytes.toString(),/id="globalgov-public-pilot"/);
for(const [i,f] of ['showcase.css','showcase-classic-v3.mjs','studio-tools-nav-v3.mjs','ads.txt','catalog.json','sitemap.xml','tools/index.html','hqventures/index.html'].entries()){
 assert.equal(hash(rest[i].bytes),m.assets[f],f);
}
assert.match(rest[0].headers.get('content-type'),/^text\/css/);
assert.equal(hash(rest[9].bytes),m.assets['showcase-classic-v3.css']);
assert.match(rest[9].headers.get('content-type'),/^text\/css/);
for (const resource of rest.slice(1,3)) assert.match(resource.headers.get('content-type'),/^application\/javascript/);
assert.equal(JSON.parse(rest[8].bytes).ok,true);
console.log(JSON.stringify({assetFingerprint:m.assetFingerprint,originHomepage:m.assets['index.html'],transformedHomepage:hash(home.bytes),showcaseOnly:true,toolsAndVenturesUnchanged:true,health:true}));
