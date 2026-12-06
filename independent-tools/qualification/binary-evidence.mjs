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
 ['assets/jpeg/','@jsquash/jpeg',['MozJPEG','libjpeg-turbo','Emscripten runtime']],
 ['assets/webp/','@jsquash/webp',['libwebp','Emscripten runtime']],
 ['assets/avif/','@jsquash/avif',['libavif','AV1 encoder/decoder configuration','Emscripten runtime']],
 ['assets/oxipng/','@jsquash/oxipng',['OxiPNG','Rust transitive crates','wasm-bindgen']],
 ['assets/qpdf.wasm','@neslinesli93/qpdf-wasm',['QPDF','compression and crypto backends','Emscripten runtime']],
 ['assets/pdfjs/','pdfjs-dist',['PDF.js','OpenJPEG','JBIG2','qcms','QuickJS if distributed','fonts and CMaps']],
 ['assets/ocr/core/','tesseract.js-core',['Tesseract','Leptonica','image codecs','Emscripten runtime']],
 ['assets/ocr/eng.traineddata.gz','@tesseract.js-data/eng',['exact traineddata origin and transformation']],
 ['assets/opencv/','@techstark/opencv-js',['OpenCV','compiled modules','third-party codecs and embedded libraries']],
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
const assets=[];
for(const f of manifest.files){
 const rule=rules.find(([prefix])=>f.path.startsWith(prefix));
 const binary=/\.wasm$|\.wasm\.js$|\.onnx$|\.traineddata\.gz$/.test(f.path)||f.path==='assets/opencv/opencv.js';
 if(!rule||!binary)continue;
 const bytes=await readFile(join(dist,f.path));if(hash(bytes)!==f.sha256||bytes.length!==f.bytes)throw Error('Asset inventory mismatch: '+f.path);
 assets.push({...f,package:rule[1],componentsToVerify:rule[2],status:'BLOCKED_PENDING_BUILD_SPECIFIC_REVIEW',individualPagesSizePass:f.bytes<=25*1024*1024});
}
if(!assets.length)throw Error('Binary inventory unexpectedly empty.');
const result={releaseApproved:false,sourceRevision:process.env.GITHUB_SHA??'local',assetCount:assets.length,standaloneWasm:assets.filter(a=>a.path.endsWith('.wasm')).length,oversized:assets.filter(a=>!a.individualPagesSizePass),packages:packageEvidence,assets,requirements:['Exact source revisions and toolchain for binary','Complete actual compiled component inventory and license/NOTICE files','Review of applicable source distribution and patent obligations','Approval against specific artifact SHA-256, not package name alone'],note:'Candidate components are review leads, not verified compiled contents. No automated legal clearance.'};
await writeFile(join(out,'binary-license-evidence.json'),JSON.stringify(result,null,2));
console.log('LICENSE EVIDENCE',JSON.stringify({assets:assets.length,standaloneWasm:result.standaloneWasm,oversized:result.oversized.length,packagesMissingNotices:packageEvidence.filter(p=>p.missingNotice).map(p=>p.name),releaseApproved:false}));
