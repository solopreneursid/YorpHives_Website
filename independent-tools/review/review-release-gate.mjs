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
 assert.deepEqual(manifest.runtimeDependencies,[]);assert.equal(manifest.noUpload,true);
 assert.equal(policy.mode,'review');for(const key of ['checkoutEnabled','adsEnabled','indexingEnabled'])assert.equal(policy[key],false);assert.equal(policy.premium.available,false);
 assert.equal((await json('sponsor-policy.json')).enabled,false);assert.equal((await json('sponsor-policy.json')).placements.length,0);const pwa=await json('app.webmanifest');assert.equal(pwa.start_url,'/tools/');assert.equal(pwa.scope,'/');assert.equal(seo.indexingApproved,false);assert.equal(seo.canonicalOriginApproved,false);
 for(const t of localizedCatalog.filter(t=>!t.newStudio&&!t.everyday)){assert.ok(localizedTitles[t.id]?.hi&&localizedTitles[t.id]?.es,'Missing localized tool title: '+t.id);assert.ok(localizedDescriptions[t.id]?.hi&&localizedDescriptions[t.id]?.es,'Missing localized description: '+t.id);}
 const everyday=localizedCatalog.filter(t=>t.everyday);assert.equal(everyday.length,5);for(const t of everyday)assert.ok(seo.candidates.some(c=>c.path===t.path&&c.title===t.title));
 const provenance=await json('engine-provenance.json');
 assert.equal(provenance.firstPartyOnly,true);
 assert.deepEqual(provenance.processingServicesUsed,[]);assert.deepEqual(provenance.bundledPackages,[]);
 assert.equal(manifest.revision,provenance.revision);
 const files=await walk(root),exists=new Set(files),studio=await json('studio-manifest.json');
 assert.equal(studio.cardCount,manifest.studioCardCount);
 assert.equal(manifest.commercialToolCount,6);
 for(const id of ['shopify-payout-auditor','feed-change-auditor','chargeback-evidence-pack','shipping-bill-auditor','stock-reorder-planner','flooring-plan-to-quote']){
  assert.ok(exists.has('commercial/'+id+'/index.html')&&exists.has('commercial/'+id+'.mjs'),id);
  assert.match(await readFile(join(root,'commercial',id,'index.html'),'utf8'),/noindex,nofollow/);
 }
 assert.equal(studio.cardCount,studio.routes.length);
 assert.ok(studio.cardCount>0&&studio.cardCount<34);
 assert.ok(!files.some(p=>/^(vendor|notices\/upstream|upstream)\/|^assets\/.*\.m?js$|\.(?:wasm|onnx)$/i.test(p)),'No vendored or advanced runtime may ship.');
 for(const f of ['zip-write.mjs','word-write.mjs','barcode-write.mjs','qr-read.mjs','pdf-output.mjs','engine-studio/reconcile.mjs','engine-studio/audio-studio.mjs','engine-studio/pdf-syntax.mjs','engine-studio/pdf-compress.mjs'])assert.ok(exists.has(f),f);
 const retired=/^tools\/(?:pdf-(?:merge|select|rotate|optimize|number|watermark|metadata|remove-pages|page-counter|flatten|visual-signature|form-filler|workspace|redaction|compare)|ai-background-remover|image-ocr|heic-to-jpg)\//;
 assert.ok(!files.some(p=>retired.test(p)),'An excluded route is still emitted.');
 assert.ok(!exists.has('legacy-tools.html'));
 for(const {actions} of studio.routes) {
  assert.ok(actions.length);
  for(const a of actions)assert.ok(a.available&&exists.has(a.href.slice(1)+'index.html'),a.href);
 }
 for(const p of files.filter(x=>x.endsWith('.html'))){
  const html=await readFile(join(root,p),'utf8');assert.match(html,/data-yh-site-brand/,p);
  const workspace=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  assert.ok(workspace,p);
  assert.doesNotMatch(workspace[1],/<footer\b/i,p+' contains a redundant workspace footer');
  assert.equal([...html.matchAll(/<footer\b/gi)].length,1,p+' must retain one site footer');
assert.match(html,/data-yh-site-footer/,p);assert.doesNotMatch(html,/In qualification|Some options pending|OCR pending|Browse other existing search-visible tools/);
  for(const match of html.matchAll(/href="\/((?:tools|engine-studio|commercial)\/[^"]+)"/g)){
   const f=match[1].split(/[?#]/)[0];assert.ok(exists.has(f)||exists.has(f+'index.html'),'Missing visible link '+p+' -> '+f);
  }
 }
 for(const p of files.filter(x=>x.endsWith('.mjs'))){
  const source=await readFile(join(root,p),'utf8');
  for(const match of source.matchAll(/(?:from\s*|import\s*\(\s*|^\s*import\s*)['"]([./][^'"\n]+)['"]/gm)){
   const path=match[1];
   if(!path.endsWith('.mjs'))continue;
   const dest=path.startsWith('/')?path.slice(1):relative(root,resolve(root,p,'..',path));
   assert.ok(exists.has(dest),'Missing runtime import '+p+' -> '+path);
  }
 }
assert.ok(!files.some(p=>/^(internal-pdf-thumbnails|internal-audio-edit|internal-audio-ui|sevenzip-local|sevenzip-worker|sevenzip-ui|sevenzip-reader|sevenzip-extract-worker|sevenzip-extract-ui)\.mjs$/.test(p)),'Internal engines must not be hosted');const known=new Set(manifest.files.map(f=>f.path));assert.equal(known.size,manifest.files.length);
 assert.deepEqual(files.filter(p=>p!=='release-manifest.json').sort(),[...known].sort());
 for(const f of manifest.files){assert.ok(!f.path.split('/').includes('..')&&!f.path.startsWith('/'));assert.ok(!f.path.split('/').some(x=>['node_modules','.git','.wrangler'].includes(x)),'Pages-excluded asset path: '+f.path);assert.ok(!/^(qualification\/|media-assets\/|full-engine-local-dist\/)|\.wasm$/i.test(f.path),'Restricted asset in review: '+f.path);const b=await readFile(join(root,f.path));assert.ok(b.length<=25*1024*1024);assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
 assert.match(await readFile(join(root,'robots.txt'),'utf8'),/Disallow: \//);const headers=await readFile(join(root,'_headers'),'utf8');assert.match(headers,/X-Robots-Tag: noindex/);assert.match(headers,/default-src 'none'/);
 assert.equal(files.includes('offline-runtime.js'),false);assert.equal(files.includes('sitemap.xml'),false);assert.ok(seo.candidates.length>=45);
 for(const p of seo.candidates){assert.equal(p.indexingApproved,false);assert.match(p.path,/^\/tools\/[a-z0-9-]+\/$/);assert.ok((await stat(join(root,p.path.slice(1),'index.html'))).isFile());}
 for(const p of seo.conversionPages||[]){assert.equal(p.indexingApproved,false);assert.match(p.path,/^\/tools\/converter\/[a-z]+-to-[a-z]+\/$/);const body=await readFile(join(root,p.path.slice(1),'index.html'),'utf8');assert.match(body,/noindex,nofollow/);assert.ok(body.includes('data-pair-from="'+p.from+'"')&&body.includes('data-pair-to="'+p.to+'"'));}
 for(const notice of manifest.notices){assert.ok(notice.notices.length,'Missing package notices: '+notice.package);for(const p of notice.notices){assert.ok(known.has(p));assert.ok(p.startsWith('notices/packages/')&&p.endsWith('.txt'),'Unsafe package notice URL: '+p);assert.ok((await stat(join(root,p))).size>0);}}
 console.log('REVIEW RELEASE GATE PASSED',JSON.stringify({files:files.length,candidates:seo.candidates.length,commercialActivation:false,advancedBinaryDistribution:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(!process.argv[2])throw Error('Review artifact directory required');await verifyReview(process.argv[2]);}
