import {cp,readFile,writeFile,mkdir,readdir,stat,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const root=dirname(fileURLToPath(import.meta.url)), out=resolve(root,'../qualification-dist'), assets=join(out,'assets'), modules=join(root,'node_modules');
await rm(out,{recursive:true,force:true});await mkdir(assets,{recursive:true});
for(const name of ['index.html','style.css','app.mjs','worker.mjs','core.mjs','image.mjs','pdf.mjs','advanced.mjs','data.mjs','vendor','qualification.html','qualification.mjs','qualification-worker.mjs','documents.mjs','office.mjs','scanner.mjs','background-removal-core.mjs','background-portrait-core.mjs','background.mjs','native-media.mjs','office-pdf.mjs','quality-metrics.mjs','smart-compress.mjs','resampler.mjs','pdf-quality-gate.mjs','qualified-pdf-export.mjs','qualified-pdf-compare.mjs','qualified-pdf-redaction.mjs','qualified-heic.mjs','workspace-ui.mjs','workspace-pdf-preview.mjs'])await cp(join(root,'..',name),join(out,name),{recursive:true});
await cp(join(root,'../review/xlsx-writer.mjs'),join(out,'xlsx-writer.mjs'));
await mkdir(join(out,'upstream/squoosh'),{recursive:true});
await cp(join(root,'../upstream/squoosh'),join(out,'upstream/squoosh'),{recursive:true});
await build({entryPoints:[join(root,'../upstream/pica/src/mm_resize/resize.ts')],outfile:join(assets,'pica-resize.mjs'),bundle:true,format:'esm',platform:'browser',minify:true});
await cp(join(root,'../upstream/pica'),join(out,'upstream/pica'),{recursive:true});
const packageNames=['@jsquash/jpeg','@jsquash/webp','@jsquash/avif','@jsquash/oxipng','wasm-feature-detect','@neslinesli93/qpdf-wasm','pdfjs-dist','tesseract.js','tesseract.js-core','docx','fflate','papaparse','ajv','onnxruntime-web','heic-to'];
const records=[];
for(const name of packageNames){
 const p=JSON.parse(await readFile(join(modules,name,'package.json'),'utf8'));
 const licenses=(await readdir(join(modules,name))).filter(x=>/^(licen[sc]e|notice|copying)/i.test(x));
 records.push({name,version:p.version,license:p.license,repository:p.repository,rootNotices:licenses});
 const dst=join(assets,'notices',name);await mkdir(dst,{recursive:true});
 for(const l of licenses)if((await stat(join(modules,name,l))).isFile())await cp(join(modules,name,l),join(dst,l));
}
const wfd=JSON.parse(await readFile(join(modules,'wasm-feature-detect/package.json'),'utf8'));
const entry=wfd.module||'dist/esm/index.js';
await cp(join(modules,'wasm-feature-detect',entry),join(assets,'wasm-feature-detect.mjs'));
async function walk(d){const result=[];for(const e of await readdir(d,{withFileTypes:true})){const p=join(d,e.name);if(e.isDirectory())result.push(...await walk(p));else if(e.isFile())result.push(p);}return result;}
for(const name of ['jpeg','webp','avif','oxipng']){
 const dest=join(assets,name);
 await cp(join(modules,'@jsquash',name),dest,{recursive:true});
 for(const f of await walk(dest)){
  if(!f.endsWith('.js'))continue;
  const old=await readFile(f,'utf8');
  const rel=relative(dirname(f),join(assets,'wasm-feature-detect.mjs')).replaceAll('\\','/');
  const next=old.replace(/(['"])wasm-feature-detect\1/g,JSON.stringify(rel.startsWith('.')?rel:'./'+rel));
  if(next!==old)await writeFile(f,next);
 }
}
await build({stdin:{contents:"export {default} from '@neslinesli93/qpdf-wasm';",resolveDir:root},outfile:join(assets,'qpdf.mjs'),bundle:true,format:'esm',platform:'browser',external:['fs','path','crypto','process','node:*']});
await cp(join(modules,'@neslinesli93/qpdf-wasm/dist/qpdf.wasm'),join(assets,'qpdf.wasm'));
for(const [name,contents] of Object.entries({data:"export {zipSync,unzipSync} from 'fflate'; export {default as Papa} from 'papaparse'; export {default as Ajv} from 'ajv';",office:"export {Document,Packer,Paragraph} from 'docx';"})){
 await build({stdin:{contents,resolveDir:root},outfile:join(assets,name+'.mjs'),bundle:true,format:'esm',platform:'browser',minify:true});
}
await cp(join(modules,'pdfjs-dist/build'),join(assets,'pdfjs'),{recursive:true});
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(join(modules,'pdfjs-dist',dir),join(assets,'pdfjs',dir),{recursive:true});
await cp(join(modules,'tesseract.js/dist'),join(assets,'ocr'),{recursive:true});
const core=join(modules,'tesseract.js-core');await mkdir(join(assets,'ocr/core'),{recursive:true});
for(const f of await readdir(core))if(/\.wasm(?:\.js)?$/.test(f))await cp(join(core,f),join(assets,'ocr/core',f));
// Use the official integer LSTM model: the existing WASM runtime lacks the floating-point SSE symbol required by tessdata_best.
const modelSource='https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/65727574dfcd264acbb0c3e07860e4e9e9b22185/eng.traineddata';
const modelResponse=await fetch(modelSource,{signal:AbortSignal.timeout(90000)});
if(!modelResponse.ok||!modelResponse.body)throw Error('Official OCR model unavailable');
const modelReader=modelResponse.body.getReader(),modelParts=[];let modelLength=0;
try{while(true){const {done,value}=await modelReader.read();if(done)break;modelLength+=value.length;if(modelLength>4113088){await modelReader.cancel();throw Error('Official model exceeds pinned size');}modelParts.push(value);}}finally{modelReader.releaseLock();}
const traineddata=Buffer.concat(modelParts);
if(traineddata.length!==4113088||createHash('sha1').update('blob '+traineddata.length+String.fromCharCode(0)).update(traineddata).digest('hex')!=='bbef4675053b5b468cdb477053e28b1c698ba08e')throw Error('Official model integrity mismatch');
const {gzipSync}=await import('node:zlib');
await writeFile(join(assets,'ocr/eng.traineddata.gz'),gzipSync(traineddata,{level:9}));
await cp(join(root,'../upstream/tesseract-data/LICENSE.official-fast.txt'),join(assets,'ocr/LICENSE.traineddata.txt'));
// No fallback to the npm binary: it fails the site's strict CSP.
const sourceDir=process.env.OPENCV_SOURCE_DIR;
if(!sourceDir)throw Error('OPENCV_SOURCE_DIR is required. Run reference/opencv-source/build.sh first.');
const scannerSource=resolve(sourceDir),scannerDest=join(assets,'opencv');
const sourceFiles=(await readFile(join(scannerSource,'SHA256SUMS'),'utf8')).trim().split(/\r?\n/);
const verifiedScannerFiles=new Map();
for(const line of sourceFiles){
 const m=/^([a-f0-9]{64})  (opencv\.js|[a-zA-Z0-9_.-]+\.wasm|LICENSE)$/.exec(line);
 if(!m||verifiedScannerFiles.has(m[2]))throw Error('Invalid OpenCV source-build hash inventory.');
 const bytes=await readFile(join(scannerSource,m[2]));
 if(!bytes.length||createHash('sha256').update(bytes).digest('hex')!==m[1])throw Error('OpenCV source-build integrity mismatch: '+m[2]);
 verifiedScannerFiles.set(m[2],m[1]);
}
if(!verifiedScannerFiles.has('opencv.js')||!verifiedScannerFiles.has('LICENSE')||![...verifiedScannerFiles.keys()].some(x=>x.endsWith('.wasm')))throw Error('Incomplete source-built OpenCV output.');
const scannerBuildEvidence=JSON.parse(await readFile(join(scannerSource,'build-provenance.json'),'utf8'));
const expectedRecipe=createHash('sha256').update(await readFile(join(root,'../reference/opencv-source/build.sh'))).digest('hex');
if(scannerBuildEvidence.sourceRevision!=='40738fb16ceddb5fb3fea747585f7ce6abb0605b'||scannerBuildEvidence.emsdkRevision!=='b2436aafa7351ee1b581f15841f1b45ed716a279'||scannerBuildEvidence.dynamicExecution!==0||scannerBuildEvidence.recipeSha256!==expectedRecipe)throw Error('OpenCV source-build provenance mismatch.');
await mkdir(scannerDest,{recursive:true});
for(const [name,sha] of verifiedScannerFiles){
 const bytes=await readFile(join(scannerSource,name));
 if(createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('OpenCV source changed after validation');
 await writeFile(join(scannerDest,name),bytes);
}
await writeFile(join(scannerDest,'build-provenance.json'),JSON.stringify({...scannerBuildEvidence,files:Object.fromEntries(verifiedScannerFiles),releaseApproved:false},null,2));
console.log('Integrated hash-verified source-built OpenCV (DYNAMIC_EXECUTION=0)',JSON.stringify(Object.fromEntries(verifiedScannerFiles)));
const ort=join(modules,'onnxruntime-web/dist');await mkdir(join(assets,'onnxruntime'),{recursive:true});
for(const name of ['ort.wasm.bundle.min.mjs','ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.mjs'])await cp(join(ort,name),join(assets,'onnxruntime',name));
await mkdir(join(assets,'models'),{recursive:true});
await cp(join(root,'../model-notices'),join(assets,'models'),{recursive:true});
const modelHash='309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
let verifiedModel=null;
for(const url of ['https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx','https://huggingface.co/edgetools/u2netp/resolve/main/u2netp.onnx','https://huggingface.co/nfa04/u2netp-onnx/resolve/main/u2netp.onnx']){
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(65000),headers:{'user-agent':'YorpHives-qualification/1.0'}});
  if(!response.ok||!response.body)continue;
  const reader=response.body.getReader(),chunks=[];let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>4574861){await reader.cancel();throw Error('Model too large.');}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=Buffer.concat(chunks);if(bytes.length===4574861&&createHash('sha256').update(bytes).digest('hex')===modelHash){verifiedModel=bytes;break;}
 }catch(e){console.warn('Model mirror qualification failed:',new URL(url).hostname,e.message);}
}
if(!verifiedModel)throw Error('No integrity-verified U2-Net model found.');
await writeFile(join(assets,'models/u2netp-309c8469.onnx'),verifiedModel);
const portraitUrl='https://huggingface.co/Xenova/modnet/resolve/7e0f55f28727b43369531f75e0539ecc4912af82/onnx/model_quantized.onnx';
let portraitBytes=null;
for(const url of [portraitUrl,'https://c7481fcf.yorphives-v1-review.pages.dev/tools/models/modnet-int8-92e49898.onnx']){
 try{
  const r=await fetch(url,{signal:AbortSignal.timeout(85000)});
  if(!r.ok||!r.body)continue;
  const reader=r.body.getReader(),parts=[];let n=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>6632188){await reader.cancel();throw Error('Portrait asset exceeds pinned size.');}parts.push(value);}}finally{reader.releaseLock();}
  const b=Buffer.concat(parts);if(b.length===6632188&&createHash('sha256').update(b).digest('hex')==='92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a'){portraitBytes=b;break;}
 }catch(e){console.warn('Portrait model source failed',new URL(url).hostname,e.message);}
}
if(!portraitBytes)throw Error('Cannot obtain pinned MODNet model.');
await writeFile(join(assets,'models/modnet-int8-92e49898.onnx'),portraitBytes);
await cp(join(assets,'models/u2netp-APACHE-2.0-LICENSE.txt'),join(assets,'models/modnet-APACHE-2.0-LICENSE.txt'));
await build({stdin:{contents:"export {heicTo} from 'heic-to/csp';",resolveDir:root},outfile:join(assets,'heic-to.mjs'),bundle:true,format:'esm',platform:'browser',minify:false,legalComments:'inline'});
const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
const manifest={releaseApproved:false,reason:'Package and binary provenance, transitive licensing and security review are mandatory before hosted distribution.',packages:records,sourceBuiltScanner:{...scannerBuildEvidence,files:Object.fromEntries(verifiedScannerFiles)},lockPackages:Object.entries(lock.packages).map(([path,p])=>({path,version:p.version,integrity:p.integrity,license:p.license})),files:[]};
for(const p of await walk(out)){const bytes=await readFile(p);manifest.files.push({path:relative(out,p),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
await writeFile(join(out,'qualification-manifest.json'),JSON.stringify(manifest,null,2));
console.log('Qualification assets built; NOT approved for hosted distribution',manifest.files.length);
