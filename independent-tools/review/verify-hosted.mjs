// Read-only hosted acceptance. No tokens, uploads, deployment changes or paid services.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const base=new URL(process.argv[2]||'https://review-independent-tools.yorphives-freemium-review.pages.dev/');
const revision=process.argv[3];
if(base.protocol!=='https:'||!(/^(?:[0-9a-f]{8}|review-independent-tools)\.yorphives-freemium-review\.pages\.dev$/.test(base.hostname))||base.port||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Only the isolated review project is allowed.');
if(!/^[0-9a-f]{40}$/.test(revision||''))throw Error('Expected full Git commit SHA is required.');
async function get(path){
 const u=new URL(path,base);
 if(u.origin!==base.origin)throw Error('Unexpected asset origin');
 const r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{'cache-control':'no-cache'}});
 if(!r.ok)throw Error('Hosted HTTP '+r.status+' for '+u.pathname+'; no authentication or redirect bypass attempted');
 return r;
}
const manifest=await (await get('release-manifest.json')).json();
assert.equal(manifest.revision,revision);assert.equal(manifest.npmAudit.total,0);assert.equal(manifest.noUpload,true);assert.equal(manifest.studioCardCount,34);
assert.equal(manifest.commercialPolicy?.mode,'review');assert.equal(manifest.commercialPolicy?.checkoutEnabled,false);assert.equal(manifest.commercialPolicy?.adsEnabled,false);
assert.ok(Array.isArray(manifest.files)&&manifest.files.length<=500);
let verified=0;
for(const f of manifest.files){
 // Cloudflare consumes _headers rather than serving it as a public file.
 if(f.path==='_headers')continue;
 assert.ok(/^[a-zA-Z0-9@._/-]+$/.test(f.path)&&!f.path.split('/').includes('..')&&!f.path.startsWith('/'));
 assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>=0&&f.bytes<=25*1024*1024);
 // Pages redirects /index.html to directory route. Verify equivalent canonical content instead.
 const target=f.path==='index.html'?'':f.path.endsWith('/index.html')?f.path.slice(0,-10):f.path;
 const r=await get(target),bytes=Buffer.from(await r.arrayBuffer());
 assert.equal(bytes.length,f.bytes,'size mismatch: '+f.path);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256,'hash mismatch: '+f.path);
 verified++;
}
const root=await get('');assert.match(root.headers.get('x-robots-tag')||'',/noindex/i);assert.match(root.headers.get('content-security-policy')||'',/default-src 'none'/);
const result=spawnSync(process.execPath,[join(dirname(fileURLToPath(import.meta.url)),'review.test.cjs')],{env:{...process.env,REVIEW_URL:base.href,EXPECTED_REVISION:revision},stdio:'inherit',timeout:600000});
if(result.error||result.status!==0)throw Error('Hosted browser acceptance failed');
console.log(JSON.stringify({host:base.host,revision,verifiedAssets:verified,hostedBrowserAcceptance:true}));
