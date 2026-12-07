// Included ONLY in the loopback full qualification build.
import {audioFormats,videoFormats,detectMedia,convertMedia} from './universal-media.mjs';
export const advancedFormats={heic:'HEIC',avif:'AVIF',wav:'WAV',mp3:'MP3',flac:'FLAC',aac:'AAC (ADTS)',mp4:'MP4',mov:'MOV',webm:'WebM',mkv:'MKV'};
export const advancedRoutes={heic:['jpg'],pdf:['txt','zip'],jpg:['avif'],png:['avif'],webp:['avif'],...Object.fromEntries([audioFormats,videoFormats].flatMap(group=>Object.keys(group).map(from=>[from,Object.keys(group).filter(to=>to!==from)])))};
export async function detectAdvanced(file,b){
 if(b.length>=16&&String.fromCharCode(...b.subarray(4,8))==='ftyp'){
  const {preflightHeic}=await import('./qualification/qualified-heic.mjs');
  try{preflightHeic(b);return {format:'heic'};}catch{}
 }
 const media=detectMedia(b);return media?{format:media}:null;
}
export async function advancedConvert(file,from,to,s,progress,signal){
 if(Object.hasOwn(audioFormats,from)||Object.hasOwn(videoFormats,from))return convertMedia(file,from,to,signal,progress);
 if(from==='heic'){const m=await import('./qualification/qualified-heic.mjs');return m.convertHeic(file);}
 if(from==='pdf'){const m=await import('./qualification/qualified-pdf-export.mjs');return m.exportPdf(file,{operation:to==='txt'?'pdf-to-text':'pdf-to-images',progress,signal});}
 if(to==='avif'){const m=await import('./qualification/advanced.mjs');return m.advancedImage(file,{format:'image/avif',quality:Number(s.quality??90)/100,maxEdge:Math.min(4000,Number(s.maxEdge??2000)),target:String(s.target??'').trim()?Number(s.target)*1024:null},progress);}
 throw Error('Unsupported advanced route.');
}
