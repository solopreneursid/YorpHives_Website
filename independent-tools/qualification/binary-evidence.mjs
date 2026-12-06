// Internal evidence generation. Package declarations are not binary distribution clearance.
import {readFile,readdir,stat,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {join,resolve,relative,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url)),dist=resolve(root,'../qualification-dist'),modules=join(root,'node_modules');
const manifest=JSON.parse(await readFile(join(dist,'qualification-manifest.json'),'utf8'));
const out=resolve(root,'evidence');await mkdir(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
async function walk(dir){const result=[];for(const item of await readdir(dir,{withFileTypes:true})){const p=join(dir,item.name);if(item.isSymbolicLink())continue;if(item.isDirectory())result.push(...await walk(p));else if(item.isFile())result.push(p);}return result;}
const rules=[
 ['assets/heic-to.mjs','heic-to',['libheif','HEVC codec configuration','LGPL source and relinking obligations']],
 ['assets/jpeg/','@jsquash/jpeg',['MozJPEG','libjpeg-turbo','Emscripten runtime']],
 ['assets/webp/','@jsquash/webp',['libwebp','Emscripten runtime']],
 ['assets/avif/','@jsquash/avif',['libavif','AV1 encoder/decoder configuration','Emscripten runtime']],
 ['assets/oxipng/','@jsquash/oxipng',['OxiPNG','Rust transitive crates','wasm-bindgen']],
 ['assets/qpdf.wasm','@neslinesli93/qpdf-wasm',['QPDF','compression and crypto backends','Emscripten runtime']],
 ['assets/pdfjs/','pdfjs-dist',['PDF.js','OpenJPEG','JBIG2','qcms','QuickJS if distributed','fonts and CMaps']],
 ['assets/ocr/core/','tesseract.js-core',['Tesseract','Leptonica','image codecs','Emscripten runtime']],
 ['assets/ocr/eng.traineddata.gz','tesseract-ocr/tessdata_fast',['official exact source model','local gzip packaging']],
 ['assets/opencv/','opencv-source-build',['OpenCV core/imgproc/js','Emscripten runtime','compiled third-party components']],
 ['assets/onnxruntime/','onnxruntime-web',['ONNX Runtime','MLAS and other compiled dependencies','third-party notices']],
 ['assets/models/','model',['original weights','exact conversion provenance','redistribution conditions']]
];
const packageEvidence=[];
for(const p of manifest.packages){
 const dir=join(modules,p.name),found=[];
 for(const path of await walk(dir)){
  const filename=path.split('/').at(-1);
  if(!/^(licen[sc]e|notice|copying|third.?party.?notices?|copyright)([._-]|$)/i.test(filename))continue;
  const b=await readFile(path);if(b.length>2*1024*1024)continue;
  const rel=relative(dir,path);const target=join(out,'notices',p.name,rel);await mkdir(dirname(target),{recursive:true});await copyFile(path,target);
  found.push({path:rel,sha256:hash(b),bytes:b.length});
 }
 const lock=manifest.lockPackages.find(x=>x.path==='node_modules/'+p.name);
 packageEvidence.push({name:p.name,version:p.version,declaredLicense:p.license,packageIntegrity:lock?.integrity??null,notices:found,missingNotice:found.length===0});
}
// Registry metadata tied to the exact tarball integrity, not latest-branch source.
const registryEvidence=[];
for(const p of manifest.packages.filter(p=>p.name==='onnxruntime-web'||p.name==='@tesseract.js-data/eng')){
 const entry={package:p.name,version:p.version,registryIntegrityVerified:false,sourceRevision:null,sourceNotices:[]};
 try{
  const response=await fetch('https://registry.npmjs.org/'+encodeURIComponent(p.name)+'/'+encodeURIComponent(p.version),{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Registry status '+response.status);
  const m=await response.json(),lock=manifest.lockPackages.find(x=>x.path==='node_modules/'+p.name);
  if(m.name!==p.name||m.version!==p.version||m.dist?.integrity!==lock?.integrity||!lock?.integrity)throw Error('Registry integrity metadata mismatch');
  entry.registryIntegrityVerified=true;
  entry.declaredLicense=m.license||null;entry.sourceRevision=/^[0-9a-f]{40}$/.test(m.gitHead||'')?m.gitHead:null;
  const upstream=p.name==='onnxruntime-web'?'microsoft/onnxruntime':'naptha/tessdata';
  const paths=p.name==='onnxruntime-web'?['LICENSE','ThirdPartyNotices.txt']:['LICENSE','README.md'];
  if(entry.sourceRevision)for(const path of paths){
   const url='https://raw.githubusercontent.com/'+upstream+'/'+entry.sourceRevision+'/'+path;
   const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)continue;
   const b=Buffer.from(await r.arrayBuffer());if(!b.length||b.length>2*1024*1024)continue;
   const dest=join(out,'source-notices',p.name,path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,b);
   entry.sourceNotices.push({path,url,sha256:hash(b),bytes:b.length});
  }
 }catch(e){entry.error=String(e?.message||e);}
 registryEvidence.push(entry);
}
await mkdir(join(out,'reference-source-notices','tesseract'),{recursive:true});
await copyFile(resolve(root,'../upstream/tesseract-data/README.naptha.md'),join(out,'reference-source-notices','tesseract','README.naptha.md'));
await copyFile(resolve(root,'../upstream/tesseract-data/LICENSE.tessdata-best.txt'),join(out,'reference-source-notices','tesseract','LICENSE.tessdata-best.txt'));
await copyFile(resolve(root,'../upstream/tesseract-data/PROVENANCE.md'),join(out,'reference-source-notices','tesseract','PROVENANCE.md'));
await writeFile(join(out,'registry-source-evidence.json'),JSON.stringify({releaseApproved:false,registryEvidence,note:'Source notices are supporting evidence; compiled component closure and transformed model provenance are still required.'},null,2));
// Compare the exact selected OCR gzip to the immutable upstream Git blob. A
// match establishes byte-level distribution provenance, not the pre-conversion training source.
const ocrBytes=await readFile(join(dist,'assets/ocr/eng.traineddata.gz'));
const {gunzipSync}=await import('node:zlib');
const raw=gunzipSync(ocrBytes,{maxOutputLength:4113088});
const gitBlobSha=createHash('sha1').update('blob '+raw.length+String.fromCharCode(0)).update(raw).digest('hex');
if(raw.length!==4113088||gitBlobSha!=='bbef4675053b5b468cdb477053e28b1c698ba08e')throw Error('Official OCR model provenance mismatch');
const ocrEvidence={path:'assets/ocr/eng.traineddata.gz',bytes:ocrBytes.length,sha256:hash(ocrBytes),rawBytes:raw.length,rawSha256:hash(raw),gitBlobSha,exactUpstreamMatch:true,upstream:'https://github.com/tesseract-ocr/tessdata_fast/blob/65727574dfcd264acbb0c3e07860e4e9e9b22185/eng.traineddata',packaging:'gzip only, no model transformation',license:'Apache-2.0',releaseApproved:false};
await writeFile(join(out,'ocr-model-provenance.json'),JSON.stringify(ocrEvidence,null,2));
await copyFile(resolve(root,'../upstream/tesseract-data/LICENSE.official-fast.txt'),join(out,'reference-source-notices','tesseract','LICENSE.official-fast.txt'));
console.log('OCR OFFICIAL MODEL EVIDENCE',JSON.stringify(ocrEvidence));
const pdfjsSource=resolve(root,'../upstream/pdfjs-notices'),pdfjsNotices=[];
for(const path of await walk(pdfjsSource)){
 const b=await readFile(path),rel=relative(pdfjsSource,path),dest=join(out,'reference-source-notices','pdfjs',rel);await mkdir(dirname(dest),{recursive:true});await copyFile(path,dest);pdfjsNotices.push({path:rel,sha256:hash(b),bytes:b.length});
}
const pdfjsBundle=await readFile(join(dist,'assets/pdfjs/pdf.mjs'),'utf8');
const pdfjsEvidence={version:'6.5.438',sourceTag:'v6.5.438',sourceRevision:'0a4153349dc473ba950fc17941c5ca7eda43c1de',sourceNotices:pdfjsNotices,bundleMentionsSourceRevision:pdfjsBundle.includes('0a4153349'),releaseApproved:false,note:'Release-tag source notices, not proof of exact compiled dependency closure. Reconcile every actual WASM and font asset against its source and build configuration.'};
await writeFile(join(out,'pdfjs-release-evidence.json'),JSON.stringify(pdfjsEvidence,null,2));
console.log('PDFJS SOURCE EVIDENCE',JSON.stringify({sourceRevision:pdfjsEvidence.sourceRevision,notices:pdfjsNotices.length,bundleMentionsSourceRevision:pdfjsEvidence.bundleMentionsSourceRevision}));
console.log('REGISTRY SOURCE EVIDENCE',JSON.stringify(registryEvidence.map(x=>({package:x.package,integrity:x.registryIntegrityVerified,revision:x.sourceRevision,notices:x.sourceNotices.length,error:x.error}))));
const scanner=manifest.sourceBuiltScanner;
if(!scanner||scanner.dynamicExecution!==0)throw Error('Source-built scanner evidence missing');
for(const [name,digest] of Object.entries(scanner.files)){if(hash(await readFile(join(dist,'assets/opencv',name)))!==digest)throw Error('Scanner evidence mismatch: '+name);}
const scannerEvidenceDir=join(out,'source-built-opencv');await mkdir(scannerEvidenceDir,{recursive:true});
for(const name of ['LICENSE','build-provenance.json'])await copyFile(join(dist,'assets/opencv',name),join(scannerEvidenceDir,name));
const assets=[];
for(const f of manifest.files){
 const rule=rules.find(([prefix])=>f.path.startsWith(prefix));
 const binary=/\.wasm$|\.wasm\.js$|\.onnx$|\.traineddata\.gz$/.test(f.path)||f.path==='assets/opencv/opencv.js'||f.path==='assets/heic-to.mjs';
 if(!rule||!binary)continue;
 const bytes=await readFile(join(dist,f.path));if(hash(bytes)!==f.sha256||bytes.length!==f.bytes)throw Error('Asset inventory mismatch: '+f.path);
 assets.push({...f,package:rule[1],componentsToVerify:rule[2],status:'BLOCKED_PENDING_BUILD_SPECIFIC_REVIEW',individualPagesSizePass:f.bytes<=25*1024*1024});
}
if(!assets.length)throw Error('Binary inventory unexpectedly empty.');
const result={releaseApproved:false,sourceRevision:process.env.GITHUB_SHA??'local',assetCount:assets.length,standaloneWasm:assets.filter(a=>a.path.endsWith('.wasm')).length,oversized:assets.filter(a=>!a.individualPagesSizePass),packages:packageEvidence,assets,requirements:['Exact source revisions and toolchain for binary','Complete actual compiled component inventory and license/NOTICE files','Review of applicable source distribution and patent obligations','Approval against specific artifact SHA-256, not package name alone'],note:'Candidate components are review leads, not verified compiled contents. No automated legal clearance.'};
await writeFile(join(out,'binary-license-evidence.json'),JSON.stringify(result,null,2));
console.log('LICENSE EVIDENCE',JSON.stringify({assets:assets.length,standaloneWasm:result.standaloneWasm,oversized:result.oversized.length,packagesMissingNotices:packageEvidence.filter(p=>p.missingNotice).map(p=>p.name),releaseApproved:false}));
