import {localizedTitles,localizedDescriptions} from './tool-languages.mjs';
import {tools as localizedCatalog} from './productivity-core.mjs';
// Verify the actual review artifact. Fail closed on unintended commercial or advanced asset exposure.
import {readFile,readdir,stat} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
async function walk(root,dir=root){const result=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())result.push(...await walk(root,p));else if(e.isFile())result.push(relative(root,p).replaceAll('\\','/'));else throw Error('Nonregular artifact entry');}return result;}
export async function verifyReview(dir){
 const root=resolve(dir),json=async name=>JSON.parse(await readFile(join(root,name),'utf8'));
 const manifest=await json('release-manifest.json'),policy=await json('commercial-policy.json'),seo=await json('launch-metadata.json');
 assert.equal(manifest.npmAudit.total,0);assert.equal(manifest.noUpload,true);assert.equal(manifest.studioCardCount,34);
 assert.equal(policy.mode,'review');for(const key of ['checkoutEnabled','adsEnabled','indexingEnabled'])assert.equal(policy[key],false);assert.equal(policy.premium.available,false);
 assert.equal((await json('sponsor-policy.json')).enabled,false);assert.equal((await json('sponsor-policy.json')).placements.length,0);const pwa=await json('app.webmanifest');assert.equal(pwa.start_url,'/tools/');assert.equal(pwa.scope,'/');assert.equal(seo.indexingApproved,false);assert.equal(seo.canonicalOriginApproved,false);
 for(const t of localizedCatalog){assert.ok(localizedTitles[t.id]?.hi&&localizedTitles[t.id]?.es,'Missing localized tool title: '+t.id);assert.ok(localizedDescriptions[t.id]?.hi&&localizedDescriptions[t.id]?.es,'Missing localized description: '+t.id);}
 const provenance=await json('engine-provenance.json');
 assert.equal(provenance.firstPartyOnly,false,'A mixed preview must not claim full first-party status.');
 assert.ok(provenance.blockers.length>0&&provenance.firstParty.some(t=>t.name==='Document Scanner'));
 assert.ok(['pdf-lib','jsqr'].every(name=>provenance.bundledPackages.includes(name)),'Remaining engine provenance must be explicit.');
 const files=await walk(root);
 assert.deepEqual(files.filter(p=>p.startsWith('vendor/')&&p.endsWith('.mjs')).sort(),['vendor/pdf-lib.mjs'],'Unlisted vendored code must not ship.');
 assert.deepEqual(files.filter(p=>/^assets\/[^/]+\.mjs$/.test(p)).sort(),['assets/jsqr.mjs'],'Unlisted compiled runtime must not ship.');
 assert.ok(!files.includes('vendor/licenses/qrcode-LICENSE.txt'),'The retired QR encoder is not part of this release.');

 assert.ok(!files.some(p=>p==='data-adapted.mjs'||p==='assets/pica-resize.mjs'||/^(?:notices\/)?upstream\/(?:omni-tools|cyberchef|pica|squoosh|jsbarcode)\//.test(p)),'Removed third-party implementation leaked into the preview.');
 assert.ok(!['papaparse','fflate','docx','buffer','jsbarcode','qrcode-generator'].some(name=>provenance.bundledPackages.includes(name)),'Retired package still listed in preview.');
 assert.ok(!files.some(p=>/^assets\/(?:data|office|jsbarcode)\.mjs(?:\.|$)/.test(p)),'Retired Office or ZIP runtime bundle shipped.');
 assert.ok(files.includes('zip-write.mjs')&&files.includes('word-write.mjs')&&files.includes('barcode-write.mjs'),'Original format engines are missing.');
assert.ok(!files.some(p=>/^(internal-pdf-thumbnails|internal-audio-edit|internal-audio-ui|sevenzip-local|sevenzip-worker|sevenzip-ui|sevenzip-reader|sevenzip-extract-worker|sevenzip-extract-ui)\.mjs$/.test(p)),'Internal engines must not be hosted');const known=new Set(manifest.files.map(f=>f.path));assert.equal(known.size,manifest.files.length);
 assert.deepEqual(files.filter(p=>p!=='release-manifest.json').sort(),[...known].sort());
 for(const f of manifest.files){assert.ok(!f.path.split('/').includes('..')&&!f.path.startsWith('/'));assert.ok(!f.path.split('/').some(x=>['node_modules','.git','.wrangler'].includes(x)),'Pages-excluded asset path: '+f.path);assert.ok(!/^(qualification\/|media-assets\/|full-engine-local-dist\/)|\.wasm$/i.test(f.path),'Restricted asset in review: '+f.path);const b=await readFile(join(root,f.path));assert.ok(b.length<=25*1024*1024);assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
 assert.match(await readFile(join(root,'robots.txt'),'utf8'),/Disallow: \//);const headers=await readFile(join(root,'_headers'),'utf8');assert.match(headers,/X-Robots-Tag: noindex/);assert.match(headers,/default-src 'none'/);
 assert.equal(files.includes('offline-runtime.js'),false);assert.equal(files.includes('sitemap.xml'),false);assert.ok(seo.candidates.length>=59);
 for(const p of seo.candidates){assert.equal(p.indexingApproved,false);assert.match(p.path,/^\/tools\/[a-z0-9-]+\/$/);assert.ok((await stat(join(root,p.path.slice(1),'index.html'))).isFile());}
 for(const p of seo.conversionPages||[]){assert.equal(p.indexingApproved,false);assert.match(p.path,/^\/tools\/converter\/[a-z]+-to-[a-z]+\/$/);const body=await readFile(join(root,p.path.slice(1),'index.html'),'utf8');assert.match(body,/noindex,nofollow/);assert.ok(body.includes('data-pair-from="'+p.from+'"')&&body.includes('data-pair-to="'+p.to+'"'));}
 for(const notice of manifest.notices){assert.ok(notice.notices.length,'Missing package notices: '+notice.package);for(const p of notice.notices){assert.ok(known.has(p));assert.ok(p.startsWith('notices/packages/')&&p.endsWith('.txt'),'Unsafe package notice URL: '+p);assert.ok((await stat(join(root,p))).size>0);}}
 console.log('REVIEW RELEASE GATE PASSED',JSON.stringify({files:files.length,candidates:seo.candidates.length,commercialActivation:false,advancedBinaryDistribution:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(!process.argv[2])throw Error('Review artifact directory required');await verifyReview(process.argv[2]);}
