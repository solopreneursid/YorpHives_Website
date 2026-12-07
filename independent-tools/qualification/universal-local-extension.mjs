// Included ONLY in the loopback full qualification build.
export const advancedFormats={heic:'HEIC',avif:'AVIF'};
export const advancedRoutes={heic:['jpg'],pdf:['txt','zip'],jpg:['avif'],png:['avif'],webp:['avif']};
export async function detectAdvanced(file,b){
 if(b.length>=16&&String.fromCharCode(...b.subarray(4,8))==='ftyp'){
  const {preflightHeic}=await import('./qualification/qualified-heic.mjs');
  try{preflightHeic(b);return {format:'heic'};}catch{}
 }
 return null;
}
export async function advancedConvert(file,from,to,s,progress,signal){
 if(from==='heic'){const m=await import('./qualification/qualified-heic.mjs');return m.convertHeic(file);}
 if(from==='pdf'){const m=await import('./qualification/qualified-pdf-export.mjs');return m.exportPdf(file,{operation:to==='txt'?'pdf-to-text':'pdf-to-images',progress,signal});}
 if(to==='avif'){const m=await import('./qualification/advanced.mjs');return m.advancedImage(file,{format:'image/avif',quality:Number(s.quality??90)/100,maxEdge:Math.min(4000,Number(s.maxEdge??2000)),target:String(s.target??'').trim()?Number(s.target)*1024:null},progress);}
 throw Error('Unsupported advanced route.');
}
