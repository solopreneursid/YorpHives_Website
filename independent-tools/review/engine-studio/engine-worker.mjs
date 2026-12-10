import {staticImageHeader,MiB} from '../core.mjs';
import {findImageUnderBudget,imageFidelity} from './budget-image.mjs';
import {cleanCsv} from './csv-engine.mjs';
import {pageLayout,photoPdf} from './photo-pdf.mjs';
import {detectPage,straighten} from './scan-core.mjs';
import {importTable,sharedKeys,reconcile,spreadsheet} from './reconcile.mjs';
import {mixWav,waveform} from './audio-studio.mjs';
import {parseWav} from '../pcm-wav.mjs';
import {makeZip} from '../zip-write.mjs';
import {optimizePdf} from './pdf-compress.mjs';


function canvas(width,height,opaque=false){
 if(typeof OffscreenCanvas!=='function')throw Error('This browser does not support private image processing.');
 const surface=new OffscreenCanvas(width,height);
 const context=surface.getContext('2d',{alpha:!opaque,willReadFrequently:width*height<70000});
 if(!context)throw Error('This browser could not create an image canvas.');
 context.imageSmoothingQuality='high';
 return {surface,context};
}

async function decode(file){
 if(!(file instanceof Blob)||file.size<1||file.size>12*MiB)throw Error('Each image must be non-empty and no larger than 12 MB.');
 if(typeof createImageBitmap!=='function')throw Error('This browser could not open images locally.');
 const bytes=new Uint8Array(await file.arrayBuffer()),{mime}=staticImageHeader(bytes);
 const bitmap=await createImageBitmap(new Blob([bytes],{type:mime}),{imageOrientation:'from-image'});
 if(bitmap.width*bitmap.height>16000000||bitmap.width<1||bitmap.height<1){bitmap.close();throw Error('Invalid decoded image dimensions.');}
 return bitmap;
}
function draw(bitmap,width,height,opaque){
 const result=canvas(width,height,opaque);
 if(opaque){result.context.fillStyle='#fff';result.context.fillRect(0,0,width,height);}
 result.context.drawImage(bitmap,0,0,width,height);
 return result;
}
async function compress(files,settings,progress){
 if(files.length!==1)throw Error('Choose one JPG, PNG or WebP image.');
 const bitmap=await decode(files[0]);
 let reusable=null,ref=null;
 try{
  const opaque=settings.format==='image/jpeg',w=bitmap.width,h=bitmap.height,scale=Math.min(1,192/Math.max(w,h));
  const sw=Math.max(1,Math.round(w*scale)),sh=Math.max(1,Math.round(h*scale));
  ref=draw(bitmap,sw,sh,opaque);
  const original=ref.context.getImageData(0,0,sw,sh).data;
  const result=await findImageUnderBudget({width:w,height:h,...settings,encode:async(x,y,q)=>{
   if(!reusable||reusable.surface.width!==x||reusable.surface.height!==y){
    if(reusable){reusable.surface.width=1;reusable.surface.height=1;}
    reusable=draw(bitmap,x,y,opaque);
   }
   return reusable.surface.convertToBlob({type:settings.format,quality:q});
  },measure:async blob=>{
   const preview=await createImageBitmap(blob);
   try{
    ref.context.clearRect(0,0,sw,sh);ref.context.drawImage(preview,0,0,sw,sh);
    return imageFidelity(original,ref.context.getImageData(0,0,sw,sh).data,sw);
   }finally{preview.close();}
  },onProgress:({attempts})=>progress('Checking quality and file size · '+attempts+' encodes tried')});
  return {...result,inputBytes:files[0].size,inputWidth:w,inputHeight:h};
 }finally{
  bitmap.close();for(const v of [reusable,ref])if(v){v.surface.width=1;v.surface.height=1;}
 }
}
async function compose(files,settings,progress){
 if(!files.length||files.length>20||files.reduce((sum,file)=>sum+file.size,0)>60*MiB)throw Error('Choose 1–20 images totaling at most 60 MB.');
 const dpi=Number(settings.dpi);
 if(![110,160,220].includes(dpi))throw Error('Invalid output setting.');
 const frames=[],orientations=[];let total=0;
 for(let i=0;i<files.length;i++){
  const bitmap=await decode(files[i]);let result=null;
  try{
   const page=pageLayout(bitmap.width,bitmap.height,settings);
   const scale=Math.min(1,page.drawWidth*dpi/(72*bitmap.width),page.drawHeight*dpi/(72*bitmap.height),Math.sqrt(4000000/(bitmap.width*bitmap.height)));
   result=draw(bitmap,Math.max(1,Math.floor(bitmap.width*scale)),Math.max(1,Math.floor(bitmap.height*scale)),true);
   const jpg=await result.surface.convertToBlob({type:'image/jpeg',quality:dpi===110?.77:dpi===160?.87:.94});
   if(jpg.type!=='image/jpeg')throw Error('JPEG output is unavailable in this browser.');
   const bytes=new Uint8Array(await jpg.arrayBuffer());total+=bytes.length;
   if(total>34*MiB)throw Error('PDF images exceed 34 MB. Use the smaller output setting.');
   frames.push(bytes);orientations.push(page.w>page.h?'landscape':'portrait');
   progress('Prepared page '+(i+1)+' of '+files.length);
  }finally{bitmap.close();if(result){result.surface.width=1;result.surface.height=1;}}
 }
 return {blob:photoPdf(frames,settings,{orientations}),pages:frames.length};
}
async function table(files,settings){
 if(files.length!==1||files[0].size<1||files[0].size>2*MiB)throw Error('Choose one UTF-8 CSV up to 2 MB.');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(await files[0].arrayBuffer());
 return cleanCsv(text,settings);
}
async function scan(files,settings,detectOnly,progress){
 if(files.length!==1)throw Error('Choose one document photo.');
 const bitmap=await decode(files[0]);let input=null,output=null;
 try{
  const scale=Math.min(1,(detectOnly?256:2400)/Math.max(bitmap.width,bitmap.height),Math.sqrt(3600000/(bitmap.width*bitmap.height)));
  const w=Math.max(2,Math.floor(bitmap.width*scale)),h=Math.max(2,Math.floor(bitmap.height*scale));
  input=draw(bitmap,w,h,true);
  const sampled=input.context.getImageData(0,0,w,h).data;
  if(detectOnly)return {corners:detectPage(sampled,w,h)};
  progress('Straightening and cleaning the selected page…');
  const r=straighten(sampled,w,h,settings.corners,{limit:settings.limit,mode:settings.mode});
  output=canvas(r.width,r.height,true);output.context.putImageData(new ImageData(r.pixels,r.width,r.height),0,0);
  const preview=await output.surface.convertToBlob({type:'image/png'});
  if(settings.format==='png')return {blob:preview,preview,width:r.width,height:r.height};
  if(settings.format!=='pdf')throw Error('Unsupported scan output.');
  const jpg=await output.surface.convertToBlob({type:'image/jpeg',quality:.92});
  if(jpg.type!=='image/jpeg')throw Error('This browser does not support private PDF encoding.');
  const blob=photoPdf([new Uint8Array(await jpg.arrayBuffer())],{paper:'a4',orientation:'auto',margin:18});
  return {blob,preview,width:r.width,height:r.height};
 }finally{bitmap.close();for(const v of [input,output])if(v){v.surface.width=1;v.surface.height=1;}}
}
function requireFiles(files,max,bytes,each=bytes){
 if(files.length<1||files.length>max||files.reduce((v,f)=>v+f.size,0)>bytes||files.some(f=>!f.size||f.size>each))throw Error('Choose files within the displayed count and size limits.');
}
const encoder=new TextEncoder(),quoteJson=v=>encoder.encode(JSON.stringify(v,null,2)+'\n');
async function batchImages(files,settings,progress){
 requireFiles(files,12,48*MiB,12*MiB);
 const {target,maxEdge,format,allowResize,includeOver}=settings;
 if(!['image/webp','image/jpeg','image/png'].includes(format)||!Number.isSafeInteger(target)||target<1024||target>5*MiB||!Number.isInteger(maxEdge)||maxEdge<64||maxEdge>4096||typeof allowResize!=='boolean'||typeof includeOver!=='boolean')throw Error('Invalid batch image settings.');
 const zip=Object.create(null),rows=[];let total=0,included=0,preview=null;
 for(let i=0;i<files.length;i++){
  const f=files[i],n=i+1;progress('Fitting image '+n+' of '+files.length+'…');
  const row={input:f.name,inputBytes:f.size,targetBytes:target};
  try{
   const r=await compress([f],settings,()=>{});
   const fit=r.blob.size<=target;
   Object.assign(row,{outputBytes:r.blob.size,width:r.width,height:r.height,state:fit?'Within limit':'Over limit'});
   const safe=f.name.replace(/\.[^.]*$/,'').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g,'-').slice(0,64)||'image';
   const folder=fit?'within-target':'over-target',ext=format.split('/')[1].replace('jpeg','jpg');
   if(fit||includeOver){
    if(total+r.blob.size>40*MiB)row.reason='Archive output limit reached; this file was not included.';
    else{
     const dest=folder+'/'+String(n).padStart(2,'0')+'-'+safe+'.'+ext;
     total+=r.blob.size;zip[dest]=new Uint8Array(await r.blob.arrayBuffer());row.archivePath=dest;included++;if(!preview&&fit)preview={index:i,blob:r.blob};
    }
   }
  }catch(e){row.state='Could not process';row.reason=e.message;}
  rows.push(row);
 }
 const report={targetBytes:target,count:files.length,within:rows.filter(x=>x.state==='Within limit').length,over:rows.filter(x=>x.state==='Over limit').length,failed:rows.filter(x=>x.state==='Could not process').length,included,rows};
 zip['image-fit-report.json']=quoteJson(report);
 return {blob:new Blob([await makeZip(zip)],{type:'application/zip'}),report,preview,filename:'batch-image-fit.zip'};
}
async function csvReview(tool,files,settings){
 requireFiles(files,2,4*MiB,2*MiB);
 if(files.length!==2)throw Error('Choose one earlier file and one later file.');
 const decode=new TextDecoder('utf-8',{fatal:true});
 const tables=await Promise.all(files.map(async (f,i)=>{
  try{return importTable(decode.decode(await f.arrayBuffer()),i===0?settings.beforeDelimiter:settings.afterDelimiter);}
  catch(e){throw Error((i===0?'Earlier file: ':'Later file: ')+e.message);}
 }));
 const [before,after]=tables;
 if(tool==='reconcile-inspect')return {keys:sharedKeys(before,after),counts:tables.map(t=>t.rows.length),delimiters:tables.map(t=>t.delimiter)};
 const r=reconcile(before,after,settings),entries=new Map([
  ['summary.json',quoteJson(r.summary)],
  ['added.csv',encoder.encode(spreadsheet(after.labels,r.added))],
  ['removed.csv',encoder.encode(spreadsheet(before.labels,r.removed))],
  ['changed-cells.csv',encoder.encode(spreadsheet(['Key','Column','Earlier value','Later value'],r.changes))],
  ['key-conflicts.csv',encoder.encode(spreadsheet(['File','Record','Key','Reason'],r.conflicts))]
 ]);
 return {filename:'csv-reconciliation.zip',blob:new Blob([await makeZip(Object.fromEntries(entries))],{type:'application/zip'}),report:r.summary,changes:r.changes.slice(0,18),conflicts:r.conflicts.slice(0,12)};
}
async function audioReview(tool,files,settings){
 requireFiles(files,8,24*MiB);
 const inputs=await Promise.all(files.map(async f=>new Uint8Array(await f.arrayBuffer())));
 if(tool==='wav-inspect'){
  const details=inputs.map((b,i)=>{try{const v=parseWav(b);return {duration:v.frames/v.rate,rate:v.rate,channels:v.channels};}catch(e){throw Error(files[i].name+': '+e.message);}});
  return {details,overview:waveform(parseWav(inputs[0]))};
 }
 const r=mixWav(inputs,settings);
 return {filename:'edited-audio.wav',blob:new Blob([r.out],{type:'audio/wav'}),overview:r.overview,clipCount:r.clipCount,overlapFrames:r.overlapFrames};
}
self.onmessage=async ({data})=>{
 try{
  const progress=message=>self.postMessage({progress:message}),{tool,files,settings}=data||{};
  if(!Array.isArray(files)||files.some(f=>!(f instanceof Blob)))throw Error('Missing files.');
  let result;
  if(tool==='image-fit') result=await compress(files,settings,progress);
  else if(tool==='photo-pdf') result=await compose(files,settings,progress);
  else if(tool==='data-clean') result=await table(files,settings);
  else if(tool==='document-scan'||tool==='scan-detect') result=await scan(files,settings,tool==='scan-detect',progress);
  else if(tool==='batch-image-fit')result=await batchImages(files,settings,progress);
  else if(tool==='csv-reconcile'||tool==='reconcile-inspect')result=await csvReview(tool,files,settings);
  else if(tool==='wav-audio'||tool==='wav-inspect')result=await audioReview(tool,files,settings);
  else if(tool==='pdf-compress'){
   requireFiles(files,1,24*MiB);
   result=await optimizePdf(new Uint8Array(await files[0].arrayBuffer()),settings,progress);
   result.filename=(files[0].name.replace(/\.pdf$/i,'').replace(/[\x00-\x1f\x7f/\\]/g,'-').slice(0,80)||'document')+'-compressed.pdf';
  }
  else throw Error('Unknown studio tool.');
  self.postMessage({result});
 }catch(error){self.postMessage({error:error instanceof Error?error.message:'Processing failed.'});}
};
