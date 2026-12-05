// Preview-only reuse of selected 24Picture workspaces. Original sources are preserved.
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {Script} from 'node:vm';
export async function addFreemiumPreview(root,dest){
 const src=resolve(root,'freemium-preview/upstream'),lab=resolve(dest,'freemium-preview'),prefix='/freemium-preview/';
 const read=p=>readFile(resolve(src,p),'utf8');
 const write=async(p,s)=>{const f=resolve(lab,p);await mkdir(dirname(f),{recursive:true});await writeFile(f,s);};
 const tools=[['image-compress','Image Compressor','Compress JPG, PNG and WebP.'],['resize-image','Image Resizer','Change image width and height.'],['batch-convert','Batch Image Converter','Convert multiple images to JPG, PNG or WebP.'],['crop-image','Image Cropper','Crop images with adjustable aspect ratios.'],['rotate-image','Rotate and Flip Image','Rotate or flip images.'],['add-watermark','Image Watermark','Apply text watermarks to images.'],['svg-to-png','SVG to PNG','Convert SVG graphics to PNG.']];
 const head=title=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+title+' | YorpHives preview</title><link rel="stylesheet" href="'+prefix+'main-new.css"><link rel="stylesheet" href="'+prefix+'tool-page.css"><link rel="stylesheet" href="'+prefix+'preview.css"></head><body>';
 const nav='<header class="yh-image-header"><a class="yh-image-brand" href="/tools/"><img src="/tools/brand-icon.webp" width="36" height="36" alt=""><span>yorpHives</span></a><nav aria-label="Tool navigation"><a href="/tools/">← Free Tools</a><a href="'+prefix+'credits.html">Source &amp; licenses</a></nav></header>';
 const foot='<footer class="lab-footer">Preview only — use non-sensitive test files. Based on 24Picture by Toolknit (MIT). <a href="'+prefix+'LICENSE.txt">License</a> · <a href="'+prefix+'credits.html">Source and notices</a></footer>';
 await mkdir(lab,{recursive:true});await write('LICENSE.txt',await read('LICENSE'));
 await cp(resolve(root,'freemium-preview/notices'),resolve(lab,'notices'),{recursive:true});
 for(const name of ['main-new.css','tool-page.css'])await write(name,await read('public/assets/css/'+name));
 for(const [from,to] of [['browser-image-compression/browser-image-compression.js','browser-image-compression.js'],['jszip/jszip.min.js','jszip.min.js']])await write(to,await read('public/assets/vendor/'+from));
 for(const name of ['tool-page.js','resize-tool.js']){
  const original=await read('public/assets/js/'+name);
  const lines=original.split('\n');
  // Exact pinned revision: remove cosmetic GSAP calls, not processing functions.
  const ranges=name==='tool-page.js'?[[423,428],[436,436],[785,788],[854,854],[878,878],[892,895],[905,908],[935,lines.length]]:[[320,320],[330,330],[340,340],[396,396],[401,401],[406,406],[495,lines.length]];
  let code=lines.filter((_,i)=>!ranges.some(([a,b])=>i+1>=a&&i+1<=b)).join('\n')+'\n'+(name==='resize-tool.js'?'  updateRatioState();\n  updateConvertState();\n':'')+'})();\n';
  if(/\bgsap\.|ScrollTrigger\./.test(code))throw Error('Unremoved animation: '+name);
  code=code.replace("libURL: '/assets/vendor/browser-image-compression/browser-image-compression.js'","libURL: '/freemium-preview/browser-image-compression.js'");
  code=code.replaceAll('class="btn-download-single"','class="btn-download-single" aria-label="Download file"').replaceAll('class="file-item-remove"','class="file-item-remove" aria-label="Remove file"');
  code=code.replace("batch: ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff', '.tif']","batch: ['.jpg', '.jpeg', '.png', '.webp']").replace("case 'batch': return ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff'];","case 'batch': return ['image/jpeg', 'image/png', 'image/webp'];");
  new Script(code,{filename:name});
  await write(name,'// Adapted for YorpHives preview: cosmetic animation removed, local asset URL.\n'+code);
 }
 for(const name of ['cropper.min.css','cropper.min.js'])await write(name,await read('public/assets/vendor/cropper/'+name));
 await write('rotate-tool.css',await read('public/assets/css/rotate-tool.css'));
 for(const name of ['crop-tool.js','rotate-tool.js','watermark-tool.js']){
  let code=await read('public/assets/js/'+name);
  if(name==='crop-tool.js'){
   const lines=code.split('\n');
   const ranges=[[141,141],[151,151],[219,219],[251,251],[266,266],[288,lines.length]];
   code=lines.filter((_,i)=>!ranges.some(([a,b])=>i+1>=a&&i+1<=b)).join('\n')+'\n})();\n';
   if(/\bgsap\.|ScrollTrigger\./.test(code))throw Error('Crop animation removal incomplete');
  }
  code=code.replaceAll('class="btn-download-single"','class="btn-download-single" aria-label="Download file"');
  new Script(code,{filename:name});
  await write(name,'// 24Picture original processing; preview-only cosmetic integration.\n'+code);
 }
 await write('preview.css',`body{font-family:system-ui,sans-serif;background:#f7f7f3;color:#182923;min-height:100vh}.lab-nav{display:flex;gap:20px;flex-wrap:wrap;padding:20px max(20px,calc((100vw - 1000px)/2));background:#fff;border-bottom:1px solid #d5ded8}.lab-nav a,.lab-footer a{color:#14664c;text-decoration:underline}.lab-heading{max-width:900px;margin:36px auto 18px;padding:0 20px}.lab-heading h1{font-size:clamp(30px,5vw,48px);line-height:1.1;margin:8px 0}.lab-heading p{max-width:680px}.lab-footer{padding:24px;max-width:900px;margin:32px auto;color:#42564d;background:none}.lab-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;max-width:900px;margin:auto;padding:20px}.lab-card{display:block;background:#fff;border:1px solid #cbd8cf;border-radius:14px;padding:22px;color:#183f31}.lab-card strong{font-size:21px;display:block;margin-bottom:9px}.lab-card p{margin-bottom:0}.upload-zone,.file-list,.download-zone{opacity:1!important;transform:none!important}.upload-icon:before{content:'↑';font-size:30px}.btn-download-single:after{content:'Download';font-size:12px}.file-item-remove:after{content:'×';font-size:20px}.btn-download-single,.file-item-remove{width:auto!important;padding:8px!important}.lab-badge{font-size:12px;font-weight:700;color:#14664c;letter-spacing:.08em}.tool-workspace{padding-top:10px!important}.yh-image-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px max(14px,calc((100vw - 1240px)/2));background:#fffefa;border-bottom:1px solid #cad8c3;color:#17241d;box-shadow:0 4px 0 -2px #c1d1bc}.yh-image-brand{display:flex;align-items:center;gap:10px;font-size:21px;font-weight:850;letter-spacing:-.06em;color:#17241d;text-decoration:none}.yh-image-brand img{width:36px;height:36px;border-radius:9px}.yh-image-header nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.yh-image-header nav a{font:730 12px/1.4 system-ui,sans-serif;display:inline-flex;align-items:center;padding:10px 14px;min-height:42px;border-radius:999px;border:1px solid #cad8c3;background:#eff4e8;color:#17241d;text-decoration:none}.yh-image-header nav a:first-child{background:#d8f36a;border-color:#d8f36a}body{background:#f5f4ed;color:#17241d}.lab-heading{margin-top:20px}.lab-heading h1{font-size:clamp(28px,4vw,42px);letter-spacing:-.045em}.upload-zone{border-color:#a5bca0!important;background:#fffefa!important}.upload-icon{background:#e2efd9!important;color:#327b4f!important}input[type=range]{accent-color:#327b4f}.lab-footer{border-top:1px solid #cad8c3}@media(max-width:520px){.yh-image-header{flex-wrap:wrap}.yh-image-header nav a{font-size:11px;padding:8px 10px}}`);
 for(const [slug,title,description] of tools){
  const original=await read('public/tools/'+slug+'.html');
  const match=original.match(/<main class="tool-workspace[^"]*">[\s\S]*?<\/main>/);
  if(!match)throw Error('Missing upstream workspace: '+slug);
  const workspace=match[0].replace('Supports JPG, PNG, WebP, GIF, BMP, TIFF • Max 10MB per file','Supports JPG, PNG, WebP • Max 10MB per file').replace('accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.tiff,.tif"','accept=".jpg,.jpeg,.png,.webp"');
  const dep=slug==='image-compress'?['browser-image-compression.js']:slug==='batch-convert'||slug==='svg-to-png'?['jszip.min.js']:slug==='crop-image'?['cropper.min.js']:['add-watermark','rotate-image'].includes(slug)?['jszip.min.js']:[];
  const entry=({'resize-image':'resize-tool.js','crop-image':'crop-tool.js','rotate-image':'rotate-tool.js','add-watermark':'watermark-tool.js'})[slug]||'tool-page.js';
  const scripts=[...dep,entry].map(file=>'<script src="'+prefix+file+'"></script>').join('');
  const extraCss=slug==='crop-image'?'<link rel="stylesheet" href="'+prefix+'cropper.min.css">':slug==='rotate-image'?'<link rel="stylesheet" href="'+prefix+'rotate-tool.css">':'';

  await write(slug+'.html',head(title).replace('</head>',extraCss+'</head>')+nav+'<div class="lab-heading"><span class="lab-badge">IMAGE STUDIO</span><h1>'+title+'</h1><p>'+description+'</p></div>'+workspace+foot+scripts+'</body></html>');
 }
 const applications=[["BentoPDF","PDF processing, editing and conversion","https://review-bentopdf.yorphives-freemium-review.pages.dev/review.html","AGPL-3.0"],["Squoosh","Advanced image compression and optimization","https://review-squoosh.yorphives-freemium-review.pages.dev/review.html","Apache-2.0"],["VERT","Browser-based file conversion","https://review-vert.yorphives-freemium-review.pages.dev/review.html","AGPL-3.0"]];
 const appCards=applications.map(([name,description,url,license])=>'<article class="lab-card"><a href="'+new URL('/',url).href+'"><strong>'+name+'</strong><p>'+description+'</p><span>Open tool →</span></a><p><small>Preview · <a href="'+url+'">Source and license ('+license+')</a></small></p></article>').join('');
 await write('index.html',head('Cloned tool previews')+nav+'<div class="lab-heading"><span class="lab-badge">YORPHIVES • EVALUATION</span><h1>Cloned tool previews</h1><p>Original upstream applications and image workspaces, reused with minimal integration. Review builds only; use synthetic files. Open a tool directly; source and license details are available separately.</p></div><main class="lab-grid">'+tools.map(([slug,title,description])=>'<a class="lab-card" href="'+prefix+slug+'.html"><strong>'+title+'</strong><p>'+description+'</p></a>').join('')+appCards+'</main>'+foot+'</body></html>');
 await write('credits.html',head('Credits')+nav+'<main class="lab-heading"><h1>Source and notices</h1><p>24Picture by Toolknit, MIT, revision 6e7122c5ba1aa23ee9fec8aa283b5cd91a9c3a02. <a href="https://github.com/ZihangDong/24picture/tree/6e7122c5ba1aa23ee9fec8aa283b5cd91a9c3a02">Original source</a>. <a href="https://github.com/solopreneursid/YorpHives_Website/tree/preview/borrowed-tool-integration-20261205/freemium-preview">Copied source and adaptation</a>.</p><p><a href="LICENSE.txt">24Picture MIT</a> · <a href="notices/browser-image-compression.txt">browser-image-compression</a> · <a href="notices/jszip.txt">JSZip</a> · <a href="notices/pako.txt">Pako</a> · <a href="notices/cropper.txt">Cropper.js</a>. Full bundled-dependency review remains necessary before general release.</p></main>'+foot+'</body></html>');
 const panel='<div class="directory-callout"><div><strong>Try cloned PDF, image and file tools (preview)</strong><p>BentoPDF, Squoosh, VERT and 24Picture review applications. Existing tools remain available.</p></div><a class="button button-primary" href="/freemium-preview/">Open cloned tool previews</a></div>';
 for(const path of ['index.html','release-candidate/index.html']){
  const filename=resolve(dest,path),html=await readFile(filename,'utf8'),anchor='<div class="tool-category-row">';
  if(!html.includes(anchor))throw Error('Missing Free Tools anchor');await writeFile(filename,html.replace(anchor,panel+anchor));
 }
 const dir=resolve(dest,'tools/index.html'),html=await readFile(dir,'utf8'),anchor='<section class="directory-finder"';
 if(!html.includes(anchor))throw Error('Missing directory anchor');
 await writeFile(dir,html.replace(anchor,'<div class="directory-bottom-card"><div><strong>Cloned application previews</strong><p>PDF, image and file conversion review builds.</p></div><a href="/freemium-preview/">Open cloned tool previews →</a></div>'+anchor));
 console.log('FREEMIUM PREVIEW: 7 copied upstream image workspaces integrated');
}
