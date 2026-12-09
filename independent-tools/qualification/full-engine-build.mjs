// Build an isolated, local-only integration of the original frontend and all qualified engines.
// No deploy credentials, no changes to review-dist, no public publishing.
import {createHash} from 'node:crypto';
import {cp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {restoreStudioDirectory} from '../review/restore-studios.mjs';
import {qualificationOnly} from '../review/studio-engine-map.mjs';
import {advancedRoutes} from './advanced-routes.mjs';
const root=dirname(fileURLToPath(import.meta.url)),src=resolve(root,'..'),out=join(src,'full-engine-local-dist');
const review=join(src,'review-dist'),qualification=join(src,'qualification-dist');
const publicManifest=JSON.parse(await readFile(join(review,'release-manifest.json'),'utf8'));
const evidence=JSON.parse(await readFile(join(qualification,'qualification-manifest.json'),'utf8'));
if(evidence.releaseApproved!==false||publicManifest.toolCount!==59)throw Error('Unexpected build inputs');
if(JSON.stringify(Object.keys(advancedRoutes).sort())!==JSON.stringify(Object.keys(qualificationOnly).sort()))throw Error('Advanced migration coverage mismatch');
await rm(out,{recursive:true,force:true});await cp(review,out,{recursive:true});
await cp(qualification,join(out,'qualification'),{recursive:true});
if(evidence.sourceBuiltScanner?.dynamicExecution!==0)throw Error('Full integration requires source-built scanner.');
for(const [name,sha] of Object.entries(evidence.sourceBuiltScanner.files)){
 if(!/^(opencv\.js|[a-zA-Z0-9_.-]+\.wasm|LICENSE)$/.test(name))throw Error('Unexpected scanner file');
 const bytes=await readFile(join(out,'qualification/assets/opencv',name));
 if(createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('Integrated scanner asset mismatch: '+name);
}
const original=await readFile(join(qualification,'qualification.html'),'utf8');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const [slug,r] of Object.entries(advancedRoutes)){
 const pattern=new RegExp('<form id="'+r.form+'">[\\s\\S]*?<\\/form>');
 let form=original.match(pattern)?.[0];if(!form)throw Error('Missing form: '+r.form);
 if(r.operation){
  const selected=form.match(new RegExp('<option value="'+r.operation+'">[^<]*<\\/option>'));
  if(!selected)throw Error('Missing operation: '+slug);
  form=form.replace(/<select name="operation">[\s\S]*?<\/select>/,'<input type="hidden" name="operation" value="'+r.operation+'">');
 }
 if(r.form==='advanced-pdf')form=form.replace(/<label>(?:Open password|Owner password|Watermark text)<input[^>]*><\/label>/g,'');
 if(r.form==='pdf-export'&&slug!=='pdf-compare')form=form.replace(/<label>Second PDF for comparison<input[^>]*><\/label>/,'');
 if(r.form==='pdf-export'&&slug!=='pdf-redaction')form=form.replace(/<label>Redaction rectangles[^<]*<textarea[^>]*><\/textarea><\/label>/,'');
 if(slug==='pdf-compare')form=form.replace('name="second" type="file"','name="second" type="file" required');
 if(slug==='pdf-redaction')form=form.replace('name="areas" maxlength','name="areas" required maxlength');
 if(slug==='image-ocr')form=form.replace('name="file" type="file"','name="file" type="file" accept="image/png,image/jpeg,image/webp"');
 if(slug==='scanned-pdf-to-searchable-pdf'||r.form==='advanced-pdf')form=form.replace('name="file" type="file"','name="file" type="file" accept=".pdf,application/pdf"');
 const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+esc(r.title)+' | YorpHives</title><link rel="stylesheet" href="/style.css"><script type="module" src="./qualification.mjs"></script></head><body><main><p><a href="/tools/">← All tools</a></p><h1>'+esc(r.title)+'</h1><p>'+esc(r.description)+'</p><p><strong>Local qualification only.</strong> Synthetic files only. Not approved for hosted distribution.</p>'+form+'<footer><a href="/tools/">Return to studios</a> · <a href="./qualification-manifest.json">Engine evidence</a></footer></main></body></html>';
 await writeFile(join(out,'qualification',slug+'.html'),page);
}
await cp(join(root,'universal-local-extension.mjs'),join(out,'universal-extension.mjs'));
await cp(join(root,'universal-media.mjs'),join(out,'universal-media.mjs'));
const mediaRoot=process.env.MEDIA_SOURCE_DIR;
if(!mediaRoot)throw Error('MEDIA_SOURCE_DIR required for local media qualification');
await mkdir(join(out,'media-assets'),{recursive:true});
await cp(join(mediaRoot,'assets'),join(out,'media-assets'),{recursive:true});
const converterPage=join(out,'tools','converter','index.html');
const converterHtml=await readFile(converterPage,'utf8');
await writeFile(converterPage,converterHtml.replace('PDF inputs, HEIC, AVIF, audio, video and full Office conversion are not yet enabled here.','Local qualification adds HEIC to JPEG, JPEG/PNG/WebP to AVIF and static AVIF to JPEG/PNG/WebP, PDF to TXT and PDF to ZIP of PNG pages. These are not approved for hosted distribution. Local media conversion supports WAV, MP3, FLAC and AAC (ADTS), and MP4, MOV, WebM and MKV within the short-clip limits. Full Office conversion remains a separate native reference.'));
await restoreStudioDirectory(join(src,'review'),out,{internalRoutes:advancedRoutes});
await cp(join(root,'internal-pdf-thumbnails.mjs'),join(out,'internal-pdf-thumbnails.mjs'));
const pdfWorkspace=join(out,'tools','pdf-workspace','index.html');await writeFile(pdfWorkspace,(await readFile(pdfWorkspace,'utf8')).replace('data-kind="pdf"','data-kind="pdf" data-internal-thumbnails="true"'));
await cp(join(root,'internal-audio-edit.mjs'),join(out,'internal-audio-edit.mjs'));
await cp(join(root,'internal-audio-ui.mjs'),join(out,'internal-audio-ui.mjs'));
const audioPage=join(out,'tools','file-workflows','index.html');await writeFile(audioPage,(await readFile(audioPage,'utf8')).replace('</head>','<script type="module" src="/internal-audio-ui.mjs"></script></head>').replace('</main>',(await readFile(join(root,'internal-audio.html'),'utf8'))+'</main>'));
if(process.env.SEVENZIP_SOURCE_DIR){const source=resolve(process.env.SEVENZIP_SOURCE_DIR);await mkdir(join(out,'sevenzip-assets'),{recursive:true});for(const name of ['7zz.es6.js','7zz.wasm','License.txt'])await cp(join(source,name),join(out,'sevenzip-assets',name));for(const name of ['sevenzip-local.mjs','sevenzip-worker.mjs','sevenzip-ui.mjs'])await cp(join(root,name),join(out,name));await writeFile(audioPage,(await readFile(audioPage,'utf8')).replace('</head>','<script type="module" src="/sevenzip-ui.mjs"></script></head>').replace('</main>',(await readFile(join(root,'sevenzip-local.html'),'utf8'))+'</main>'));}
if(process.env.SEVENZIP_READER_DIR){const source=resolve(process.env.SEVENZIP_READER_DIR);await cp(source,join(out,'sevenzip-reader-assets'),{recursive:true});for(const name of ['sevenzip-reader.mjs','sevenzip-extract-worker.mjs','sevenzip-extract-ui.mjs'])await cp(join(root,name),join(out,name));await writeFile(audioPage,(await readFile(audioPage,'utf8')).replace('</head>','<script type="module" src="/sevenzip-extract-ui.mjs"></script></head>').replace('</main>',(await readFile(join(root,'sevenzip-extract.html'),'utf8'))+'</main>'));}
// Prevent confusion between this local build and the approved reduced review artifact.
await writeFile(join(out,'release-manifest.json'),JSON.stringify({scope:'LOCAL FULL ENGINE QUALIFICATION ONLY',releaseApproved:false,sourceReviewRevision:publicManifest.revision,toolCount:69,studioCardCount:34,originalOperationCount:63,qualificationOnly:Object.keys(advancedRoutes),noUpload:true},null,2));
await writeFile(join(out,'DO-NOT-DEPLOY.txt'),'Internal qualification build. Contains uncleared binary/model assets. Do not publish or upload this directory as a release artifact.\n');
console.log('LOCAL FULL ENGINE INTEGRATION READY',69,34,63);
