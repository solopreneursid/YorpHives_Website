// Included ONLY in the loopback full qualification build.
import {audioFormats,videoFormats,detectMedia,convertMedia} from './universal-media.mjs';
export const advancedFormats={heic:'HEIC',avif:'AVIF',wav:'WAV',mp3:'MP3',flac:'FLAC',aac:'AAC (ADTS)',mp4:'MP4',mov:'MOV',webm:'WebM',mkv:'MKV'};
export const advancedRoutes={heic:['jpg'],avif:['jpg','png','webp'],pdf:['txt','zip'],jpg:['avif'],png:['avif'],webp:['avif'],...Object.fromEntries([audioFormats,videoFormats].flatMap(group=>Object.keys(group).map(from=>[from,Object.keys(group).filter(to=>to!==from)])))};
export async function detectAdvanced(file,b){
 if(b.length>=16&&String.fromCharCode(...b.subarray(4,8))==='ftyp'){
  const {preflightHeic}=await import('./qualification/qualified-heic.mjs');
  try{preflightHeic(b);return {format:'heic'};}catch{}
  try{preflightHeic(b,{acceptedBrands:['avif'],rejectedBrands:['avis']});return {format:'avif'};}catch{}
 }
 const media=detectMedia(b);return media?{format:media}:null;
}
export async function advancedConvert(file,from,to,s,progress,signal){
 if(Object.hasOwn(audioFormats,from)||Object.hasOwn(videoFormats,from))return convertMedia(file,from,to,signal,progress);
 if(from==='heic'){const m=await import('./qualification/qualified-heic.mjs');return m.convertHeic(file);}
 if(from==='avif'){
  const {preflightHeic}=await import('./qualification/qualified-heic.mjs');preflightHeic(new Uint8Array(await file.arrayBuffer()),{acceptedBrands:['avif'],rejectedBrands:['avis']});
  const bitmap=await createImageBitmap(new Blob([file],{type:'image/avif'}));let canvas;
  try{
   if(bitmap.width*bitmap.height>16000000)throw Error('Decoded AVIF exceeds image limit.');
   canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d').drawImage(bitmap,0,0);
   const png=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Cannot decode AVIF.')),'image/png'));
   const {processImage}=await import('./image.mjs');return processImage(png,{format:{jpg:'image/jpeg',png:'image/png',webp:'image/webp'}[to],quality:Number(s.quality??90)/100,maxEdge:Number(s.maxEdge??6000),target:String(s.target??'').trim()?Number(s.target)*1024:null,resampling:'quality'},progress);
  }finally{bitmap.close();if(canvas)canvas.width=canvas.height=1;}
 }
 if(from==='pdf'){const m=await import('./qualification/qualified-pdf-export.mjs');return m.exportPdf(file,{operation:to==='txt'?'pdf-to-text':'pdf-to-images',progress,signal});}
 if(to==='avif'){const m=await import('./qualification/advanced.mjs');return m.advancedImage(file,{format:'image/avif',quality:Number(s.quality??90)/100,maxEdge:Math.min(2000,Number(s.maxEdge??2000)),target:String(s.target??'').trim()?Number(s.target)*1024:null},progress);}
 throw Error('Unsupported advanced route.');
}
