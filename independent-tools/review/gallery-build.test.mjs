import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const [base,namespace]=process.argv.slice(2);
assert.ok(base&&namespace,'Use FLAT_DIST NAMESPACED_DIST');
const read=(root,p)=>readFile(join(root,p),'utf8');
const flat=JSON.parse(await read(base,'release-manifest.json'));
const scoped=JSON.parse(await read(namespace,'release-manifest.json'));
assert.equal(scoped.namespace,'/free-tools-next/');
for(const [root,prefix,manifest] of [[base,'',flat],[namespace,'/free-tools-next',scoped]]){
 const routes=manifest.files.filter(f=>f.path.endsWith('.html'));
 assert.equal(routes.length,85);
 const galleryCss=await read(root,'gallery.css');
 assert.match(galleryCss,/\.yh-brand main\.es-wrap\{padding-block-end:clamp\(2rem,4vw,3.5rem\)/);
 assert.match(galleryCss,/input\[type=file\]:focus-visible\)\{\s*outline:3px/);
 assert.match(await read(root,'productivity.css'),/\.yp-settings pre\{white-space:pre-wrap;overflow-wrap:anywhere\}/);
 assert.match(await read(root,'engine-studio/workbench-tools.css'),/\.aw-grid\{[^}]*align-items:start/);
 for(const f of routes){
  const h=await read(root,f.path);
  assert.match(h,/data-gallery="(?:directory|operation|studio|report|utility|reference)"/,f.path);
  assert.ok(h.includes('href="'+prefix+'/gallery.css"'),f.path);
  assert.match(h,/<meta name="theme-color" content="#081b29">/i,f.path);
  assert.match(h,/<meta name="robots" content="noindex,nofollow">/i,f.path);
  const workspace=h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  assert.ok(workspace,f.path);
  assert.match(h,/<main\b[^>]*\btabindex="-1"/i,f.path);
  assert.doesNotMatch(workspace[1],/<footer\b/i,f.path);
  assert.equal([...h.matchAll(/<footer\b/gi)].length,1,f.path);
  assert.match(h,/<\/main>[\s\S]*?<footer class="yhb-footer" data-yh-site-footer>/i,f.path);

 }
 for(const alias of ['index.html','tools/index.html','freemium-preview/replacements.html','commercial/index.html']){
  const page=await read(root,alias);
  assert.doesNotMatch(page,/ft-review-footer|Use non-sensitive test files\. Only working tools are shown\.|>Release evidence</,alias);
  assert.match(page,/aria-label="Everyday tools"[\s\S]*?class="ga-link-grid"/,alias);
  assert.match(page,/<footer class="yhb-footer" data-yh-site-footer>/,alias);
  assert.doesNotMatch(page,/class="[^"]*com-directory|Make the numbers add up/);
  const business=page.match(/<section class="ys-group" data-ys-group="business"[\s\S]*?<\/section>/)?.[0];
  assert.ok(business,alias+' is missing the combined Business category');
  assert.equal(business.match(/data-ys-card/g)?.length,9,alias+' should show three document cards and six business report cards');
  const destinations=[...business.matchAll(/data-engine="([a-z0-9-]+)"/g)].map(x=>x[1]);
  for(const id of ['invoice-generator','quotation-generator','certificate-generator','business-proposal-generator','shopify-payout-auditor','feed-change-auditor','chargeback-evidence-pack','shipping-bill-auditor','stock-reorder-planner','flooring-plan-to-quote']){
   assert.equal(destinations.filter(x=>x===id).length,1,alias+' incorrect placement for '+id);
  }
  if(alias.startsWith('commercial/'))assert.match(page,/data-ft-default="business"/);

 }
 const dir=await read(root,'index.html');
 assert.match(dir,/<meta name="theme-color" content="#081b29">/i);
 assert.match(dir,/data-tone="mint"/);
 assert.equal(JSON.parse(await read(root,'live-brand-profile.json')).theme,'harbor-v1');
 assert.equal(JSON.parse(await read(root,'app.webmanifest')).theme_color,'#081b29');

 assert.equal(dir.match(/class="ga-feature-card"/g)?.length,3);
 const studios=dir.match(/id="engine-studio"[\s\S]*?<\/section>/)?.[0];
 assert.ok(studios);
 const studioLinks=[...studios.matchAll(/href="([^"]*\/engine-studio\/[a-z-]+\/)"/g)].map(m=>m[1]);
 assert.equal(studioLinks.length,8);assert.equal(new Set(studioLinks).size,8);
 assert.match(dir,/Find a tool<\/label><span aria-hidden="true"><kbd>Ctrl<\/kbd>/);
 const wav=await read(root,'engine-studio/wav-audio/index.html');
 assert.match(wav,/id="run"[^>]*>Render audio<\/button>/);
 assert.match(wav,/id="download"/);
 const credits=await read(root,'notices.html');
 assert.match(credits,/>Engine inventory<\/a>/);
 assert.match(await read(root,'tools/settings/index.html'),/>Legal and credits<\/a>/);
 const utility=await read(root,'tools/reverse-sales-tax-calculator/index.html');
 assert.match(utility,/id="growth-output" hidden/);assert.match(utility,/Calculate pre-tax amount/);
 assert.match(await read(root,'tools/converter/index.html'),/id="uc-image-presets" hidden/);
 const commercial=await read(root,'commercial/flooring-plan-to-quote/index.html');
 assert.match(commercial,/aria-label="Breadcrumb"[\s\S]*?category=business#ys-group-business">Business Studio/);
 assert.doesNotMatch(commercial,/class="com-skip"/);

 assert.equal(dir.match(/class="ga-symbol ga-piece/g)?.length,3);
 assert.match(dir,/aria-label="Everyday tools"[\s\S]*?class="ga-link-grid"/);
 const batch=await read(root,'tools/batch-find-replace/index.html');
 assert.match(batch,/Bring in your files[\s\S]*?id="files"[\s\S]*?Set the text to replace[\s\S]*?id="fields"[\s\S]*?id="run">Replace text across files/);
 assert.match(batch,/id="back" hidden/);assert.doesNotMatch(batch,/>Release evidence</);
 for(const id of ['workspace','files','run','fields','download','status'])assert.equal(batch.match(new RegExp('id="'+id+'"','g'))?.length,1,id);
 for(const route of ['engine-studio/pdf-compress','commercial/flooring-plan-to-quote','tools/converter','tools/photo-workspace','tools/business-days-calculator']){
  const h=await read(root,route+'/index.html');
  assert.match(h,/ga-tool-medal/,route);
 }
}
console.log('Gallery build verified on 85 flat and scoped pages, including directory, batch text, PDFs, conversion, photos, everyday utility and business workspaces.');
