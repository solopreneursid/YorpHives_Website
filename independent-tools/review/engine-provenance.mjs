import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const removed=[
 {name:'General PDF editing',detail:'Merge, split, reorder, forms, metadata and signing were removed from this preview. Creating a new PDF does not edit an existing PDF.'},
 {name:'Unfinished PDF and image operations',detail:'PDF-to-image and PDF-to-text conversion, OCR, redaction, comparison, HEIC conversion and background removal are not offered.'}
];
const firstParty=[
 {name:'Shopify Payout Auditor',href:'/commercial/shopify-payout-auditor/',detail:'Exact-decimal CSV matching with reviewable references and exceptions. No bank connection.'},
 {name:'Google Shopping Feed Change Auditor',href:'/commercial/feed-change-auditor/',detail:'Original comparison and selected documented product-data checks. No upload or approval prediction.'},
 {name:'Chargeback Evidence Pack',href:'/commercial/chargeback-evidence-pack/',detail:'Original checklist and local bundle writer; no processor connection or submission.'},
 {name:'Shipping Bill Auditor',href:'/commercial/shipping-bill-auditor/',detail:'Original comparison of supplied invoice and rate-sheet rows without live carrier prices.'},
 {name:'Stock Reorder Planner',href:'/commercial/stock-reorder-planner/',detail:'Original stock and budget calculations based on supplied demand, stock and supplier assumptions.'},
 {name:'Flooring Plan-to-Quote',href:'/commercial/flooring-plan-to-quote/',detail:'Original scale, room area and material estimate calculations.'},
 {name:'Compress PDF',href:'/engine-studio/pdf-compress/',detail:'Original PDF index and object rewrite. Compresses raw page streams without changing their contents and optionally recompresses supported RGB JPEGs. No page flattening or bundled PDF library.'},
 {name:'Batch Image Fit',href:'/engine-studio/batch-image-fit/',detail:'Original quality scoring and per-file target search, with measured sizes and a ZIP report. Images use standard browser codecs.'},
 {name:'CSV Reconcile',href:'/engine-studio/csv-reconcile/',detail:'Original record matching and difference reports. Ambiguous keys are excluded from automatic pairing.'},
 {name:'WAV Audio Studio',href:'/engine-studio/wav-audio/',detail:'Original PCM processing, waveform, trim, resampling, overlap and level adjustment.'},
 {name:'ZIP creation and archive conversion',href:'/tools/file-workflows/',detail:'Original ZIP records and CRC validation. Standard browser streams implement compression.'},
 {name:'Word and Excel exports',href:'/tools/text-docx/',detail:'Original Office Open XML writers for text documents and text-cell spreadsheets.'},
 {name:'QR code generator',href:'/tools/qr-code-generator/',detail:'Original QR Model 2 encoding, masking and error correction.'},
 {name:'QR image reader',href:'/tools/qr-code-scanner/',detail:'Original reader for clear, full QR images. Supports numeric, alphanumeric and text segments; level M versions 1–26, L/Q/H versions 1–6. No distorted-photo or camera mode.'},
 {name:'Barcode generator',href:'/tools/barcode-generator/',detail:'Original Code 128, Code 39 and EAN-13 encoding.'},
 {name:'Business and Office PDF export',href:'/tools/invoice-generator/',detail:'Original text and vector PDF writer. Office exports include text or cell values, not the original layout.'},
 {name:'Document Scanner',href:'/engine-studio/document-scan/',detail:'Original page outline, perspective correction and PNG or PDF output. No OCR.'},
 {name:'Image Fit',href:'/engine-studio/image-fit/',detail:'Original size and quality search; uses browser image codecs.'},
 {name:'Photo to PDF',href:'/engine-studio/photo-pdf/',detail:'Original writer for image-only pages.'},
 {name:'CSV Cleanroom',href:'/engine-studio/data-clean/',detail:'Original parser, cleanup, profiling and safe CSV export.'},
 {name:'Image resizing',href:'/tools/image-convert/',detail:'Original linear-light resize and crop; browser codecs remain in use.'}
];
export async function writeEngineProvenance(out,revision){
 const registry={schema:1,revision,scope:'private Free Tools preview only; excludes the live website',firstPartyOnly:true,browserApisAllowed:true,processingServicesUsed:[],firstParty,removed,bundledPackages:[]};
 const dir=join(out,'engine-sources');await mkdir(dir);
 await writeFile(join(out,'engine-provenance.json'),JSON.stringify(registry,null,2)+'\n');
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const list=firstParty.map(e=>'<li><a href="'+esc(e.href)+'">'+esc(e.name)+'</a> · '+esc(e.detail)+'</li>').join('');
 const gone=removed.map(e=>'<li><strong>'+esc(e.name)+'</strong> · '+esc(e.detail)+'</li>').join('');
 await writeFile(join(dir,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Engine sources | YorpHives</title><link rel="stylesheet" href="/engine-studio/studio.css"></head><body><main class="es-wrap"><section class="es-top"><p class="es-kicker">Free Tools · Private preview</p><h1>How the tools run</h1><p>This preview ships YorpHives processing code and uses standard browser features. No third-party processing libraries are bundled and no external service processes files.</p></section><section class="es-panel"><h2>Original workflows</h2><ul>'+list+'</ul><h2>Not offered in this preview</h2><ul>'+gone+'</ul><p><a href="/tools/">Back to tools</a> · <a href="/engine-provenance.json">Technical inventory</a></p></section></main></body></html>');
 return registry;
}
