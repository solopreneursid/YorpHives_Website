// Exact-source distribution evidence report. This does not grant legal approval.
import {readFile,readdir,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url)),src=resolve(root,'../upstream/distribution-evidence'),out=join(root,'evidence','distribution-source-review');
await mkdir(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=b=>createHash('sha1').update('blob '+b.length+String.fromCharCode(0)).update(b).digest('hex');
const records=[];
for(const file of ['qpdf-sources.json','ocr-sources-part1.json','ocr-heic-sources.json','additional-sources.json']){
 const data=JSON.parse(await readFile(join(src,file),'utf8'));
 for(const r of data.records)for(const f of r.files){
  const path=join(r.component,f.path),b=await readFile(join(src,path));
  if(git(b)!==f.gitBlobSha)throw Error('Source notice bytes differ from pinned Git blob: '+path);
  const dest=join(out,path);await mkdir(dirname(dest),{recursive:true});await copyFile(join(src,path),dest);
  records.push({component:r.component,repository:r.repository,revision:r.revision,path,gitBlobSha:f.gitBlobSha,sha256:sha(b),bytes:b.length});
 }
}
for(const p of ['libtiff/COPYRIGHT','libtiff/PROVENANCE.md']){
 const b=await readFile(join(src,p));const dest=join(out,p);await mkdir(dirname(dest),{recursive:true});await copyFile(join(src,p),dest);records.push({component:'libtiff',repository:'https://gitlab.com/libtiff/libtiff',revision:'b51bb157123264e26d34c09cc673d213aea61fc7',path:p,sha256:sha(b),bytes:b.length});
}
const manifest=JSON.parse(await readFile(join(root,'../qualification-dist/qualification-manifest.json'),'utf8'));
const binary=JSON.parse(await readFile(join(root,'evidence/binary-license-evidence.json'),'utf8'));
const scannerDir=process.env.OPENCV_SOURCE_DIR;if(!scannerDir)throw Error('Missing scanner build evidence');
const link=JSON.parse(await readFile(join(scannerDir,'link-evidence/index.json'),'utf8'));
const linkedRecords=[];
for(const path of link){const b=await readFile(join(scannerDir,'link-evidence',path));linkedRecords.push({path,sha256:sha(b)});}
async function walk(dir){const files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())files.push(...await walk(p));else if(e.isFile())files.push(p);}return files;}
const scannerNotices=[];for(const p of await walk(join(scannerDir,'component-notices'))){const b=await readFile(p);const rel=relative(join(scannerDir,'component-notices'),p),dest=join(out,'scanner-notices',rel);await mkdir(dirname(dest),{recursive:true});await copyFile(p,dest);scannerNotices.push({path:rel,sha256:sha(b)});}
const engineStatus=[
 {engine:'PDF.js',routes:['pdf-to-images','pdf-to-text','pdf-redaction','pdf-compare'],open:['Reconcile actual compiled WASM/font asset list against source recipes','Liberation font corresponding-source obligations; retain exact source or qualify a replacement without fidelity regression']},
 {engine:'QPDF',routes:['pdf-compressor'],open:['Reconcile exact shipped binary with pinned recipe, linked JPEG/zlib/crypto and Emscripten runtime notices','PDF.js fidelity-check dependency clearance']},
 {engine:'OpenCV',routes:['document-scanner'],open:['Review actual link records and retained component notices, including flann, geometry, zlib and compiler runtime']},
 {engine:'Tesseract',routes:['image-ocr','scanned-pdf-to-searchable-pdf'],open:['Reconcile compiled core and submodule notices with exact WASM variants','PDF.js dependency for searchable PDF']},
 {engine:'heic-to/libheif',routes:['heic-to-jpg'],open:['Provide complete corresponding source and rebuild/relink mechanism for exact CSP package; review applicable LGPL and codec patent obligations']},
 {engine:'ONNX Runtime and models',routes:['ai-background-remover'],open:['Obtain exact release source and third-party notices for ONNX Runtime Web 1.31.1; registry lacks gitHead','Confirm exact model redistribution and conversion provenance']},
 {engine:'FFmpeg WASM',routes:['internal audio/video converter'],open:['Exact configured codec and compiler license closure','Corresponding source and applicable GPL/LGPL redistribution obligations','Codec patent review and Cloudflare asset-size compliance; internal only']},
 {engine:'LibreOffice native',routes:['layout-preserving Office conversion'],open:['Native runtime isolation, dependency notices, security and cost approval; not hosted']},
 {engine:'jSquash',routes:[],open:['Resolve codec and embedded component version/source/notice closure; advanced codec variants not hosted']}
];
const report={releaseApproved:false,revision:process.env.GITHUB_SHA||'local',reviewedSourceFiles:records,scannerLinkedRecords:linkedRecords,scannerNotices,binaryAssets:binary.assets.map(a=>({path:a.path,sha256:a.sha256,bytes:a.bytes,component:a.package})),engineStatus,scope:'Engineering evidence, not legal approval. No new public binary distribution.'};
await writeFile(join(out,'phase-one-review.json'),JSON.stringify(report,null,2));
console.log('PHASE ONE SOURCE EVIDENCE',JSON.stringify({records:records.length,scannerLinkRecords:linkedRecords.length,scannerNotices:scannerNotices.length,assets:report.binaryAssets.length,releaseApproved:false}));
