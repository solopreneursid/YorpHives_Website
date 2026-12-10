// First-party visual identity. This module changes presentation only; the form
// controls, route IDs, worker modules and downloadable outputs stay intact.
import {catalog} from './catalog.mjs';
import {studios} from './engine-studio/specs.mjs';
const tones={
 pdf:['coral','PDF','PDF tools'],image:['mint','IMG','Image tools'],data:['blue','CSV','Data tools'],
 file:['amber','ZIP','File tools'],business:['pink','DOC','Business tools'],text:['iris','Aa','Text & developer'],
 codes:['blue','QR','QR & barcode']
};
const bySlug=new Map(catalog.map(t=>[t[0],t]));
const icons={coral:'M8 3h7l5 5v13H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm6 0v6h6M9 13h7m-7 4h5',mint:'M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Zm1 10 5-5 3 3 2-2 5 4M15 8h.01',blue:'M4 5h16v14H4zM4 10h16M4 14h16M11 5v14',amber:'M3 7h18v4H3zM5 11v9h14v-9M10 15h4M5 7l2-3h10l2 3',pink:'M4 8h16v12H4zM8 8V4h8v4m-5 5h2m-9-2c4 3 12 3 16 0',iris:'M9 7 4 12l5 5m6-10 5 5-5 5m-2-13-2 16'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function galleryIcon(tone='iris'){
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="'+icons[tone]+'"/></svg>';
}
function toneFor(key){
 const k=String(key).toLowerCase();
 if(/pdf|document|scan/.test(k))return tones.pdf;
 if(/image|photo/.test(k))return tones.image;
 if(/csv|data|spreadsheet/.test(k))return tones.data;
 if(/business|payout|feed|flooring|shipping|quote|stock|evidence|invoice|certificate|proposal/.test(k))return tones.business;
 if(/file|zip|archive|media/.test(k))return tones.file;
 if(/qr|barcode/.test(k))return tones.codes;
 return tones.text;
}
const tile=(tone,size='')=>'<span class="ga-symbol '+size+'" data-tone="'+tone+'" aria-hidden="true">'+galleryIcon(tone)+'</span>';
export const galleryArt=()=>'<div class="ga-hero-art" aria-hidden="true"><span class="ga-orbit"></span><span class="ga-star ga-star-one">✦</span><span class="ga-star ga-star-two">✧</span>'+tile('mint','ga-piece ga-piece-a')+tile('coral','ga-piece ga-piece-b')+tile('blue','ga-piece ga-piece-c')+'</div>';
const features=[
 ['coral','pdf-compress','Shrink the file, keep the text.'],
 ['mint','batch-image-fit','Resize a whole batch to fit a limit.'],
 ['blue','csv-reconcile','See what changed between two exports.']
];
export const featuredStudioIds=new Set(features.map(x=>x[1]));
export const featuredMarkup='<div class="ga-feature-grid" aria-label="Featured studios">'+features.map(([tone,id,desc])=>{
 const s=studios.find(t=>t.id===id);
 if(!s)throw Error('Unknown featured studio: '+id);
 return '<a class="ga-feature-card" data-tone="'+tone+'" href="'+esc(s.path)+'">'+tile(tone)+'<span><strong>'+esc(s.title)+'</strong><small>'+esc(desc)+'</small></span><i aria-hidden="true">↗</i></a>';
}).join('')+'</div>';
function step(title,num){
 return '<div class="ga-step"><span aria-hidden="true">'+num+'</span><strong>'+title+'</strong></div>';
}
export function galleryPage(html,path){
 const slug=path.split('/')[1],t=path.startsWith('tools/')?bySlug.get(slug):null,studio=studios.find(s=>path==='engine-studio/'+s.id+'/index.html');
 const dir=/class="[^"]*\bft-page\b/.test(html);
 const isGrowth=html.includes('id="growth-form"'),isConverter=html.includes('id="uc-form"'),isPhoto=slug==='photo-workspace',isFiles=slug==='file-workflows';
 const isCommercial=/^commercial\/[a-z0-9-]+\/index\.html$/.test(path);
 const [tone,,label]=t?toneFor(t[2]):studio?toneFor(studio.category):isCommercial?tones.business:toneFor(path);
 html=html.replace('<body','<body data-gallery="'+(dir?'directory':t?'operation':studio?'studio':isCommercial?'report':isGrowth||isConverter||isPhoto||isFiles?'utility':'reference')+'" data-tone="'+tone+'"');
 if(t&&html.includes('id="workspace"')){
  const name=esc(t[1]),summary=esc(t[5]);
  const noFile=['invoice-generator','quotation-generator','certificate-generator','business-proposal-generator','qr-code-generator','barcode-generator'].includes(t[4]);
  const batch=slug==='batch-find-replace';
  html=html.replace(/<main([^>]*)><header>[\s\S]*?<\/header>/,'<main$1><section class="ga-tool-hero" aria-labelledby="ga-title"><div><p class="ga-kicker">'+label+'</p><h1 id="ga-title">'+name+'</h1><p>'+summary+'</p><span class="ga-chip">●&nbsp; On-device processing</span></div>'+tile(tone,'ga-tool-medal')+'</section>');
  html=html.replace('<h2 id="tool-title">','<h2 id="tool-title" class="ga-sr">').replace('<p id="tool-description">','<p id="tool-description" class="ga-sr">');
  html=html.replace('<button type="button" id="back">','<button type="button" id="back" hidden>')
   .replace(/<footer><a href="\/plans\.html">[\s\S]*?<\/footer>/,'<footer class="ga-tool-credits"><a href="/notices.html">Legal &amp; credits</a></footer>');

  html=html.replace('<label id="file-label">Choose file','<label id="file-label"><span class="ga-upload-heading">'+tile(tone)+'<span><strong>Add files</strong><small>Drop files here or browse your device</small></span></span>');
  html=html.replace('<form id="tool-form">','<form id="tool-form">'+(noFile?'':step('Bring in your files','01')))
   .replace('<div id="fields" class="grid"></div>','<div class="ga-options">'+step(noFile?'Fill in the details':batch?'Set the text to replace':'Set your options',noFile?'01':'02')+'<div id="fields" class="grid"></div></div>');
  html=html.replace('<button type="submit" id="run">Process</button>','<button type="submit" id="run">'+(batch?'Replace text across files':t[0]==='image-smart'?'Check quality and compress':name)+'</button>');
  if(batch)html=html.replace('<p id="limits"></p>','<p id="limits"></p><p class="ga-context-hint">Leave “Replace with” empty to remove the matched text. Save the result without overwriting your originals.</p>');
 }
 const toolHero=(inside,category)=>'<section class="ga-tool-hero"><div><p class="ga-kicker">'+category+'</p>'+inside+'<span class="ga-chip">●&nbsp; On-device processing</span></div>'+tile(tone,'ga-tool-medal')+'</section>';
 if(isConverter||isFiles)html=html.replace(/(<main\b[^>]*>)<header\b[^>]*>([\s\S]*?)<\/header>/,(_,start,inside)=>start+toolHero(inside.replace(/<p class="brand">[^<]*<\/p>/,'').replace(/<a class="uc-back"[^>]*>[^<]*<\/a>/,''),isConverter?'Convert files':'File tools'));
 if(isPhoto||isGrowth)html=html.replace(/(<main\b[^>]*>)(?:<p><a[^>]*>[\s\S]*?<\/p>)?(<h1>[\s\S]*?<\/h1><p>[\s\S]*?<\/p>)/,(_,start,inside)=>start+toolHero(inside,isPhoto?'Image tools':'Everyday utility'));
 if(studio||isCommercial){
  html=html.replace(/(<section class="es-top\b[^>]*>)([\s\S]*?)(<\/section>)/,(_,start,inside,end)=>start+'<div class="ga-studio-copy">'+inside+'</div>'+tile(tone,'ga-tool-medal')+end);
 }
 return html;
}
