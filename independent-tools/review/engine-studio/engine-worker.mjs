import {staticImageHeader,MiB} from '../core.mjs';
import {findImageUnderBudget,imageFidelity} from './budget-image.mjs';
import {cleanCsv} from './csv-engine.mjs';
import {pageLayout,photoPdf} from './photo-pdf.mjs';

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
 const frames=[];let total=0;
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
   frames.push(bytes);progress('Prepared page '+(i+1)+' of '+files.length);
  }finally{bitmap.close();if(result){result.surface.width=1;result.surface.height=1;}}
 }
 return {blob:photoPdf(frames,settings),pages:frames.length};
}
async function table(files,settings){
 if(files.length!==1||files[0].size<1||files[0].size>2*MiB)throw Error('Choose one UTF-8 CSV up to 2 MB.');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(await files[0].arrayBuffer());
 return cleanCsv(text,settings);
}
self.onmessage=async ({data})=>{
 try{
  const progress=message=>self.postMessage({progress:message}),{tool,files,settings}=data||{};
  if(!Array.isArray(files)||files.some(f=>!(f instanceof Blob)))throw Error('Missing files.');
  let result;
  if(tool==='image-fit') result=await compress(files,settings,progress);
  else if(tool==='photo-pdf') result=await compose(files,settings,progress);
  else if(tool==='data-clean') result=await table(files,settings);
  else throw Error('Unknown studio tool.');
  self.postMessage({result});
 }catch(error){self.postMessage({error:error instanceof Error?error.message:'Processing failed.'});}
};
