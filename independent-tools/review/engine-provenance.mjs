import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const removed=['OmniTools JSON adaptation','CyberChef JSON/URL adaptations','Papa Parse CSV format detection','Pica image resampling','Squoosh crop geometry','fflate ZIP packaging','docx Word export and its bundled dependencies','JsBarcode linear barcode generation','vendor QR Code Generator'];
const blockers=[
 {name:'General PDF editing',code:'pdf-lib',detail:'Existing page editing, merging and forms still use a bundled library. The new scanner and photo writer do not replace those capabilities.'},
 {name:'QR reading',code:'jsQR',detail:'The QR reader still uses a bundled decoder. Linear barcode generation and QR generation are different tools.'},
 {name:'OCR and advanced media',code:'Not promoted from qualification',detail:'Do not count restricted or incomplete tools as shipped. The Document Scanner straightens photo pages but does not read their text.'}
];
const firstParty=[
 {name:'ZIP creation and archive conversion',href:'/tools/file-workflows/',detail:'Original ZIP record and CRC validation code; compression and decompression use standard browser streams.'},
 {name:'Word and Excel exports',href:'/tools/text-docx/',detail:'Original Office Open XML writers for text documents and text-cell spreadsheets. No Office runtime bundle.'},
 {name:'QR Code generator',href:'/tools/qr-code-generator/',detail:'Original QR Model 2 encoding, masking and Reed–Solomon parity. The separate QR reader is still third-party.'},
 {name:'Barcode generator',href:'/tools/barcode-generator/',detail:'Original standard Code 128, Code 39 and EAN-13 encoding and PNG rendering.'},
 {name:'Document Scanner',href:'/engine-studio/document-scan/',detail:'Page outline estimate, editable corners, perspective correction and PNG or PDF output.'},
 {name:'Image Fit',href:'/engine-studio/image-fit/',detail:'Quality search within a file-size target; relies on browser picture codecs.'},
 {name:'Photo to PDF',href:'/engine-studio/photo-pdf/',detail:'First-party PDF writer for image-only pages.'},
 {name:'CSV Cleanroom',href:'/engine-studio/data-clean/',detail:'Original parser, cleanup, column profiling and safe CSV export.'},
 {name:'JSON to CSV, JSON Formatter, URL Decoder',href:'/tools/json-format/',detail:'Original implementations replace the previous adopted code.'},
 {name:'Image resizing',href:'/tools/image-convert/',detail:'Original linear-light resizing and crop calculations; browser codecs remain in use.'}
];
export async function writeEngineProvenance(out,notices,revision){
 const registry={schema:1,revision,scope:'private Free Tools review build; excludes other YorpHives deployments',firstPartyOnly:false,browserApisAllowed:true,processingServicesUsed:[],firstParty,removed,blockers,bundledPackages:[...new Set(['pdf-lib','jsqr',...notices.map(x=>x.package.replace(/^node_modules\//,''))])].sort()};
 const dir=join(out,'engine-sources');await mkdir(dir);
 await writeFile(join(out,'engine-provenance.json'),JSON.stringify(registry,null,2)+'\n');
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const own=firstParty.map(e=>'<li><a href="'+esc(e.href)+'">'+esc(e.name)+'</a> · '+esc(e.detail)+'</li>').join('');
 const open=blockers.map(e=>'<li><strong>'+esc(e.name)+'</strong> · '+esc(e.detail)+'</li>').join('');
 await writeFile(join(dir,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Engine sources | YorpHives Free Tools</title><link rel="stylesheet" href="/engine-studio/studio.css"></head><body><main class="es-wrap"><section class="es-top"><p class="es-kicker">Free Tools · Private preview</p><h1>Where the code comes from</h1><p>Only verified replacements are counted. The entire toolkit is not first-party yet.</p></section><section class="es-panel"><h2>Original workflows</h2><ul>'+own+'</ul><h2>Removed from this build</h2><ul>'+removed.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul><h2>Still to replace or finish</h2><ul>'+open+'</ul><p><a href="/tools/">Back to tools</a> · <a href="/notices.html">Third-party notices</a> · <a href="/engine-provenance.json">Technical inventory</a></p></section></main></body></html>');
 return registry;
}
