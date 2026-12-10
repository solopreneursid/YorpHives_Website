import {cp,readFile,writeFile,mkdir,readdir,stat,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalog} from './catalog.mjs';
import {planPolicy} from './plans.mjs';
import {launchMetadata} from './launch-metadata.mjs';
import {productivityHead} from './productivity-markup.mjs';
import {conversionPages} from './conversion-pages.mjs';
import {verifyReview} from './review-release-gate.mjs';
import {buildOffline} from './offline-build.mjs';
import {buildPwa} from './pwa-build.mjs';
import {validateSponsorPolicy} from './sponsor-policy.mjs';
import {addGrowth} from './growth-build.mjs';
import {restoreStudioDirectory} from './restore-studios.mjs';
import {addEngineStudio} from './engine-studio/build.mjs';
import {studios} from './engine-studio/specs.mjs';
import {buildCommercial,specList as commercial} from './commercial/build.mjs';
import {writeEngineProvenance} from './engine-provenance.mjs';
import {barcodePattern} from './barcode-write.mjs';
import {applyLiveBrand,brandProfile} from './live-brand.mjs';
const root=dirname(fileURLToPath(import.meta.url)),src=resolve(root,'..'),out=resolve(src,'review-dist');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const name of ['core.mjs','image.mjs','native-media.mjs','safe-zip.mjs','smart-compress.mjs','quality-metrics.mjs','resampler.mjs'])await cp(join(src,name),join(out,name));
for(const name of ['index.html','owned-workspace-ui.mjs','photo-workspace.mjs','office-pdf.mjs','pdf-output.mjs','qr-read.mjs','preview.mjs','style.css','catalog.mjs','review-paths.mjs','preview-worker.mjs','release-ops.mjs','xlsx-writer.mjs','json-table.mjs','plans.html','plans.mjs','studio-ops.mjs','batch-file-core.mjs','zip-write.mjs','word-write.mjs','csv-clean-core.mjs','office-reader.mjs','pdf-money.mjs','business-proposal.mjs','business-templates.mjs','business-engine.mjs','text-extra.mjs','zip-extract.mjs','spreadsheet-engine.mjs','image-transform.mjs','qr-engine.mjs','replacement-engine.mjs','code-scanner.mjs','barcode-write.mjs','svg-raster.mjs','universal-core.mjs','universal-worker.mjs','universal-ui.mjs','universal.css','archive-convert.mjs','universal-extension.mjs','conversion-presets.mjs','file-workflows.mjs','pcm-wav.mjs','audio-dsp.mjs','pcm-worker.mjs','archive-batch.mjs','productivity-core.mjs','productivity.mjs','productivity.css','file-handoff.mjs','edit-history.mjs','icc-inspect.mjs','png-profile.mjs','photo-adjust.mjs','workspace-studio.css','local-projects.mjs','project-settings.mjs','offline-client.mjs','language.mjs','interface-strings.mjs','sponsors.html','sponsor-proposal.mjs','install-app.mjs','tool-languages.mjs','usage-metrics.mjs','usage-settings.mjs'])await cp(join(root,name),join(out,name));
// There are no registry or vendored runtime dependencies in this build.
const packageInfo=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
if(Object.keys(packageInfo.dependencies||{}).length||Object.keys(packageInfo.optionalDependencies||{}).length)throw Error('Runtime dependencies are not allowed.');
for(const [value,format] of [['590123412345','EAN13'],['YORPHIVES','CODE39'],['Review123','CODE128']]){
 const {bits}=barcodePattern(value,format);
 if(!/^[01]+$/.test(bits)||(format==='EAN13'&&bits.length!==95))throw Error('Barcode build self-test failed: '+format);
}
console.log('Original barcode encoder: three formats verified');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Generate usable, direct-addressable tool pages without indexing a review host.
if(planPolicy.mode!=='review'||planPolicy.checkoutEnabled||planPolicy.adsEnabled||planPolicy.indexingEnabled)throw Error('Unsafe preview commercial policy.');
const template=await readFile(join(out,'index.html'),'utf8');
const metadata={...launchMetadata(),candidates:[...launchMetadata().candidates],conversionPages};
for(const [slug,name,category,kind,operation,description] of catalog){
 if(!/^[a-z0-9-]+$/.test(slug))throw Error('Invalid tool route');
 const d=join(out,'tools',slug);await mkdir(d,{recursive:true});
 const title=escape(name+' | YorpHives Free Tools Preview');
 const copy=template.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>').replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(description)+'">').replace('<h1>Free tools, built for your files.</h1>','<h1>'+escape(name)+'</h1><p>'+escape(description)+'</p><p><a href="/">All tools</a> · '+escape(category)+'</p>');
 const related=metadata.candidates.find(x=>x.slug===slug).related.map(path=>{const t=metadata.candidates.find(x=>x.path===path);return '<li><a href="'+escape(path)+'"><span>'+escape(t.title)+'</span><span aria-hidden="true">↗</span></a></li>';}).join('');
 await writeFile(join(d,'index.html'),copy.replace('</head>',productivityHead+'</head>').replace('<footer>','<section class="ga-link-section" aria-label="Related tools"><p class="ga-kicker">KEEP GOING</p><h2>Related tools</h2><ul class="ga-link-grid">'+related+'</ul></section><footer>'));
}
const directory='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tool directory | YorpHives</title><link rel="stylesheet" href="/style.css"></head><body><main><h1>All available review tools</h1><p><a href="/">Interactive directory</a></p><ul>'+[...catalog.map(t=>({path:'/tools/'+t[0]+'/',title:t[1],description:t[5]})),...studios,...commercial].sort((a,b)=>a.title.localeCompare(b.title,'en')).map(t=>'<li><a href="'+escape(t.path)+'">'+escape(t.title)+'</a> — '+escape(t.description)+'</li>').join('')+'</ul></main></body></html>';
await writeFile(join(out,'directory.html'),directory);
await writeFile(join(out,'index.html'),template.replace('<footer>','<footer><a href="/directory.html">All tool pages</a> · '));
await writeFile(join(out,'robots.txt'),'User-agent: *\nDisallow: /\n');
await writeFile(join(out,'commercial-policy.json'),JSON.stringify(planPolicy,null,2));

await writeFile(join(out,'notices.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Credits | YorpHives</title><link rel="stylesheet" href="/style.css"><main><h1>Code and credits</h1><p>No bundled third-party processing libraries in this preview. Standard browser features and fonts work as part of your browser and document reader.</p><p><a href="/engine-sources/">Engine inventory</a> · <a href="/tools/">All tools</a></p></main>');
await writeFile(join(out,'_headers'),"/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; manifest-src 'self'; connect-src 'self'; img-src 'self' blob:; media-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Cache-Control: no-store\n");
await mkdir(join(out,'tools','converter'),{recursive:true});
const converterTemplate=(await readFile(join(root,'universal.html'),'utf8')).replace('</head>',productivityHead+'</head>');
const pairLinks='<section class="uc-panel"><h2>Image conversion shortcuts</h2><ul>'+conversionPages.map(p=>'<li><a href="'+escape(p.path)+'">'+escape(p.title)+'</a></li>').join('')+'</ul></section>';
await writeFile(join(out,'tools','converter','index.html'),converterTemplate.replace('<footer>',pairLinks+'<footer>'));
for(const p of conversionPages){
 const d=join(out,p.path.slice(1));await mkdir(d,{recursive:true});
 const page=converterTemplate.replace('<title>File Converter | YorpHives</title>','<title>'+escape(p.title)+' | YorpHives Preview</title>').replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(p.detail)+'">').replace('<main class="uc-main">','<main class="uc-main" data-pair-from="'+p.from+'" data-pair-to="'+p.to+'">').replace('<h1>Convert files.</h1>','<h1>'+escape(p.title)+'</h1><p>'+escape(p.detail)+'</p>').replace('<footer>',pairLinks+'<footer>');
 await writeFile(join(d,'index.html'),page);
}
await mkdir(join(out,'tools','file-workflows'),{recursive:true});
await writeFile(join(out,'tools','file-workflows','index.html'),(await readFile(join(root,'file-workflows.html'),'utf8')).replace('</head>',productivityHead+'</head>'));
await mkdir(join(out,'tools','settings'),{recursive:true});await cp(join(root,'productivity-settings.html'),join(out,'tools','settings','index.html'));
for(const [kind,title,slug] of [['photo','Photo workspace','photo-workspace']]){const d=join(out,'tools',slug);await mkdir(d,{recursive:true});const page=(await readFile(join(root,'workspace-studio.html'),'utf8')).replaceAll('STUDIO_TITLE',title).replace('/workspace-studio.mjs','/photo-workspace.mjs').replace('data-kind="KIND"','data-kind="'+kind+'"').replace('</head>',productivityHead+'</head>');await writeFile(join(d,'index.html'),page);}
await addEngineStudio(root,out);
await buildCommercial(root,out);
await writeEngineProvenance(out,process.env.GITHUB_SHA||'local');
const studio=await restoreStudioDirectory(root,out,{showEngineStudio:true,businessTools:commercial});
await addGrowth(root,out,metadata);
await writeFile(join(out,'launch-metadata.json'),JSON.stringify(metadata,null,2));
await writeFile(join(out,'sponsor-policy.json'),JSON.stringify(validateSponsorPolicy(),null,2));await applyLiveBrand(root,out);await buildPwa(out);await buildOffline(out);
async function walk(d){let result=[];for(const e of await readdir(d,{withFileTypes:true})){const p=join(d,e.name);if(e.isDirectory())result.push(...await walk(p));else if(e.isFile())result.push(p);}return result;}
const files=[];for(const p of await walk(out)){const b=await readFile(p);if(b.length>25*1024*1024)throw Error('Oversized preview file');files.push({path:relative(out,p),bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});}
const manifest={scope:'first-party-only private preview; not a production release',revision:process.env.GITHUB_SHA||'local',runtimeDependencies:[],notices:[],files,excluded:['advanced WASM codecs','QPDF WASM','OCR','OpenCV','ONNX','FFmpeg','LibreOffice','Ajv runtime','ExcelJS'],noUpload:true,toolCount:catalog.length,commercialToolCount:commercial.length,brandSource:brandProfile.sourceSha,universalConverter:{path:'/tools/converter/',sharesExistingEngines:true,previewOnly:true},studioCardCount:studio.cardCount,commercialPolicy:planPolicy};
await writeFile(join(out,'release-manifest.json'),JSON.stringify(manifest,null,2));
await verifyReview(out);
console.log('OWNED PREVIEW BUILD READY',files.length);
