import {MiB,fitDimensions,searchTarget,imageHeader} from './core.mjs';
import {PDFDocument,StandardFonts,rgb} from './vendor/pdf-lib.mjs';
export async function advancedImage(file,{format,quality,maxEdge,target,mode='fixed',fit='inside'},progress=()=>{}){
 if(!(file instanceof Blob)||file.size<1||file.size>20*MiB)throw Error('Choose a JPEG, PNG or WebP up to 20 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());const header=imageHeader(bytes);
 if(header.mime==='image/png'){
  const v=new DataView(bytes.buffer);for(let p=8;p+12<=bytes.length;){const n=v.getUint32(p),t=String.fromCharCode(...bytes.subarray(p+4,p+8));if(n>bytes.length-p-12)throw Error('Invalid PNG.');if(t==='acTL')throw Error('Animated PNG unsupported.');if(t==='IDAT'||t==='IEND')break;p+=n+12;}
 }
 if(!['image/jpeg','image/webp','image/avif','image/png'].includes(format)||!Number.isInteger(maxEdge)||maxEdge<64||maxEdge>4000||!Number.isFinite(quality)||quality<.1||quality>1)throw Error('Invalid encoder settings.');
 const modules={'image/jpeg':()=>import('./assets/jpeg/encode.js'),'image/webp':()=>import('./assets/webp/encode.js'),'image/avif':()=>import('./assets/avif/encode.js'),'image/png':()=>import('./assets/oxipng/optimise.js')};
 const {default:codec}=await modules[format]();
 if(!['fixed','smart'].includes(mode)||!['inside','square'].includes(fit))throw Error('Invalid processing mode.');
 const bitmap=await createImageBitmap(new Blob([bytes],{type:header.mime}));
 let canvas,ctx,pixels,key='';
 try{
  if(bitmap.width*bitmap.height>16000000)throw Error('Decoded image too large.');
  const encode=async(w,h,q,lossless=false)=>{
   const k=w+'x'+h;
   if(k!==key){
    const {highQualityResize}=await import('./resampler.mjs');
    pixels=await highQualityResize(bitmap,w,h,{fit:fit==='square'?'cover':'inside',opaque:format==='image/jpeg'});key=k;
   }
   const options=format==='image/png'?{level:2,optimiseAlpha:false}:format==='image/avif'?{quality:Math.round(q*100),speed:8}:{quality:Math.round(q*100)};
   if(lossless&&format==='image/webp')Object.assign(options,{lossless:1,exact:1,quality:75});
   const result=await codec(pixels,options);
   if(!result?.byteLength)throw Error('Encoder returned no data.');
   return new Blob([result],{type:format});
  };
  let [width,height]=fitDimensions(bitmap.width,bitmap.height,maxEdge);
  if(fit==='square')width=height=Math.min(bitmap.width,bitmap.height,maxEdge);
  if(width*height>4000000)throw Error('Advanced output limited to 4 megapixels. Reduce maximum edge.');
  let result;
  if(mode==='smart'){
   const {qualitySearch,compareEncoded}=await import('./smart-compress.mjs');
   const r=await qualitySearch({encode:q=>encode(width,height,q),measure:b=>compareEncoded(b,pixels),qualities:format==='image/png'?[1]:[.96,.9,.82,.74,.66,.58],target,fallback:format==='image/webp'?()=>encode(width,height,.75,true):null,progress:x=>progress({width,height,...x})});
   result={...r,width,height,metTarget:target===null?null:true};
  }else result=target===null?{blob:await encode(width,height,quality),width,height,metTarget:null}:await searchTarget({width,height,maxEdge,target,format,encode,progress});
  const ext={'image/jpeg':'jpg','image/webp':'webp','image/avif':'avif','image/png':'png'}[format];
  return {...result,filename:'yorphives-advanced.'+ext,inputBytes:file.size,engine:ext==='jpg'?'MozJPEG':ext==='webp'?'libwebp':ext==='avif'?'libavif':'OxiPNG'};
 }finally{bitmap.close();if(canvas){canvas.width=1;canvas.height=1;}}
}
export async function qpdfProcess(file,{operation,password='',ownerPassword='',quality=75}){
 if(!(file instanceof Blob)||file.size<5||file.size>12*MiB)throw Error('Choose a PDF up to 12 MB.');
 const input=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(input.subarray(0,5))!=='%PDF-')throw Error('Not a PDF.');
 if(!['qpdf-optimize','qpdf-compress','encrypt','decrypt'].includes(operation))throw Error('Invalid QPDF operation.');
 if(operation==='encrypt'&&(password.length<8||ownerPassword.length<8||password===ownerPassword))throw Error('Use different open and owner passwords, each at least eight characters.');
 if([password,ownerPassword].some(p=>typeof p!=='string'||p.length>127||p.includes('\0')))throw Error('Invalid password length.');
 const {default:createModule}=await import('./assets/qpdf.mjs');
 const q=await createModule({noInitialRun:true,locateFile:()=>new URL('./assets/qpdf.wasm',import.meta.url).href,print:()=>{},printErr:()=>{}});
 let args;
 if(operation==='encrypt')args=['--encrypt',password,ownerPassword,'256','--','/in.pdf','/out.pdf'];
 else if(operation==='decrypt')args=['--password='+password,'--decrypt','/in.pdf','/out.pdf'];
 else if(operation==='qpdf-compress')args=['--object-streams=generate','--recompress-flate','--compression-level=9','--optimize-images','--jpeg-quality='+String(quality),'/in.pdf','/out.pdf'];
 else args=['--object-streams=generate','--recompress-flate','--compression-level=9','/in.pdf','/out.pdf'];
 q.FS.writeFile('/in.pdf',input);
 try{
  try{const code=q.callMain(args);if(typeof code==='number'&&code!==0)throw Error('QPDF returned an error.');}catch(e){if(e?.status!==0)throw Error('QPDF could not complete the operation. Check file, password or options.');}
  const output=q.FS.readFile('/out.pdf');
  if(output.length<5||output.length>40*MiB)throw Error('Invalid or oversized PDF output.');
  const optimized=operation.startsWith('qpdf-'),original=optimized&&output.length>=input.length;
  const result=original?input:output;
  if(operation!=='encrypt'){
   const parsed=await PDFDocument.load(result,{updateMetadata:false,throwOnInvalidObject:true});
   if(parsed.getPageCount()<1)throw Error('Output has no pages.');
   if(optimized){const before=await PDFDocument.load(input,{updateMetadata:false});if(before.getPageCount()!==parsed.getPageCount())throw Error('Output page count changed.');}
  }
  return {blob:new Blob([result],{type:'application/pdf'}),filename:'yorphives-'+operation+'.pdf',inputBytes:file.size,original,engine:'QPDF'};
 }finally{for(const f of ['/in.pdf','/out.pdf'])try{q.FS.unlink(f);}catch{}}
}
export async function editPdf(file,{operation,text=''}){
 if(!(file instanceof Blob)||file.size>20*MiB||file.size<5)throw Error('Choose a PDF up to 20 MB.');
 if(!['number','watermark','metadata'].includes(operation))throw Error('Invalid edit operation.');
 if(operation==='watermark'&&(!text.trim()||text.length>120||!/^[\x20-\x7e]+$/.test(text)))throw Error('Enter 1–120 printable ASCII characters.');
 const doc=await PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true});
 const pages=doc.getPages();if(!pages.length||pages.length>300)throw Error('Use a PDF with 1–300 pages.');
 if(operation==='metadata'){doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);doc.setCreator('');doc.setProducer('');}
 else {
  const font=await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((p,i)=>{const {width,height}=p.getSize();if(operation==='number'){const label=String(i+1)+' / '+pages.length;p.drawText(label,{x:Math.max(2,(width-font.widthOfTextAtSize(label,10))/2),y:12,size:10,font,color:rgb(0,0,0)});}else{const size=Math.min(32,(width*.8)/font.widthOfTextAtSize(text,1));p.drawText(text,{x:Math.max(0,(width-font.widthOfTextAtSize(text,size))/2),y:height/2,size,font,opacity:.24,color:rgb(.3,.3,.3)});}});
 }
 const out=await doc.save({useObjectStreams:true,updateFieldAppearances:false});
 const check=await PDFDocument.load(out);if(check.getPageCount()!==pages.length)throw Error('Page-count check failed.');
 return {blob:new Blob([out],{type:'application/pdf'}),filename:'yorphives-'+operation+'.pdf',inputBytes:file.size,engine:'pdf-lib'};
}
