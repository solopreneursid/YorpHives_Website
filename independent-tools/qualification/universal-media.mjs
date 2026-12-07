// INTERNAL ONLY. Reuse the earlier pinned FFmpeg.wasm runtime and audio codec choices.
// Never publish this module or its compiled assets with the public preview.
const base=new URL('./media-assets/',import.meta.url),MAX=8*1048576;
export const audioFormats=Object.freeze({wav:{demux:'wav',codec:'pcm_s16le',mime:'audio/wav'},mp3:{demux:'mp3',codec:'libmp3lame',expected:'mp3',mime:'audio/mpeg'},flac:{demux:'flac',codec:'flac',mime:'audio/flac'},aac:{demux:'aac',codec:'aac',mime:'audio/aac'}});
export const videoFormats=Object.freeze({mp4:{demux:'mov',codec:'libx264',expected:'h264',audio:'aac',mime:'video/mp4'},mov:{demux:'mov',codec:'libx264',expected:'h264',audio:'aac',mime:'video/quicktime'},webm:{demux:'matroska',codec:'libvpx',expected:'vp8',audio:'libopus',mime:'video/webm'},mkv:{demux:'matroska',codec:'libx264',expected:'h264',audio:'aac',mime:'video/x-matroska'}});
const str=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
export function detectMedia(b){
 if(b.length<12)return null;
 if(str(b,0,4)==='RIFF'&&str(b,8,4)==='WAVE')return 'wav';
 if(str(b,0,4)==='fLaC')return 'flac';
 if(b[0]===255&&(b[1]&246)===240)return 'aac';
 if(str(b,0,3)==='ID3'||b[0]===255&&(b[1]&224)===224&&(b[1]&6)!==0)return 'mp3';
 if(str(b,4,4)==='ftyp'){
  const brand=str(b,8,4);
  if(brand==='qt  ')return 'mov';
  if(['isom','iso2','iso5','iso6','mp41','mp42','avc1','M4V '].includes(brand))return 'mp4';
 }
 if(b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163){
  const header=str(b,0,Math.min(1024,b.length));if(header.includes('webm'))return 'webm';if(header.includes('matroska'))return 'mkv';
 }
 return null;
}
function describe(meta,video){
 const streams=meta.streams;if(!Array.isArray(streams)||!streams.length||streams.length>2)throw Error('Use one video stream and at most one audio stream, or one audio stream.');
 const v=streams.filter(s=>s.codec_type==='video'),a=streams.filter(s=>s.codec_type==='audio'),duration=Number(meta.format?.duration);
 if(!Number.isFinite(duration)||duration<=0||duration>30.2||v.length!==(video?1:0)||a.length>(video?1:1)||(!video&&a.length!==1)||v.length+a.length!==streams.length)throw Error('Unsupported stream layout or duration. Use a clip of up to 30 seconds.');
 if(a.some(s=>!Number.isInteger(s.channels)||s.channels<1||s.channels>2||!Number.isFinite(Number(s.sample_rate))||Number(s.sample_rate)<8000||Number(s.sample_rate)>48000))throw Error('Audio must be mono or stereo, 8–48 kHz.');
 if(v.length){const s=v[0],rate=String(s.avg_frame_rate).split('/').map(Number),fps=rate[0]/rate[1];if(!Number.isInteger(s.width)||!Number.isInteger(s.height)||s.width<2||s.height<2||s.width>1920||s.height>1920||s.width*s.height>2073600||!Number.isFinite(fps)||fps<=0||fps>30.1)throw Error('Video exceeds the 1080p/30 fps qualification limits.');}
 return {duration,video:v[0],audio:a[0]};
}
export async function convertMedia(file,from,to,signal,progress=()=>{}){
 const video=Object.hasOwn(videoFormats,from),table=video?videoFormats:audioFormats;
 if(!(file instanceof Blob)||!file.size||file.size>MAX||!Object.hasOwn(table,from)||!Object.hasOwn(table,to)||from===to)throw Error('Unsupported media conversion or input exceeds 8 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());if(detectMedia(bytes)!==from)throw Error('Media signature does not match input format.');
 const {FFmpeg}=await import(new URL('ffmpeg/index.js',base)),ffmpeg=new FFmpeg();
 const logs=[];ffmpeg.on('log',({type,message})=>{if(type==='stderr'){logs.push(String(message).slice(0,300));if(logs.length>8)logs.shift();}});
 const diagnostic=(stage,code)=>Error(stage+' (exit '+code+', '+from+' → '+to+'): '+(logs.join(' | ')||'no engine diagnostics'));
 const abort=()=>ffmpeg.terminate();signal?.addEventListener('abort',abort,{once:true});
 const check=()=>{if(signal?.aborted)throw Error('Cancelled.');};
 const input='input.'+from,output='output.'+to;
 try{
  check();progress('Loading internal media engine…');
  await ffmpeg.load({coreURL:new URL('core/ffmpeg-core.js',base).href,wasmURL:new URL('core/ffmpeg-core.wasm',base).href});check();
  await ffmpeg.writeFile(input,bytes);
  async function probe(path,format,report){
   check();logs.length=0;const code=await ffmpeg.ffprobe(['-v','error','-protocol_whitelist','file','-f',format,'-show_streams','-show_format','-of','json','-o',report,path],20000);
   if(code!==0)throw diagnostic('Cannot verify '+path+' format and duration',code);
   const raw=await ffmpeg.readFile(report);if(!(raw instanceof Uint8Array)||raw.length>128*1024)throw Error('Invalid probe response.');
   return describe(JSON.parse(new TextDecoder().decode(raw)),video);
  }
  progress('Inspecting input media…');const meta=await probe(input,table[from].demux,'input.json');if(meta.duration>30)throw Error('Choose clips no longer than 30 seconds.');
  const target=table[to];const args=['-nostdin','-v','error','-protocol_whitelist','file','-threads','1','-f',table[from].demux,'-i',input,'-map_metadata','-1','-map_chapters','-1'];
  if(video){
   args.push('-map','0:v:0','-map','0:a:0?','-c:v',target.codec,'-pix_fmt','yuv420p','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:a',target.audio,'-b:a','128k');
   // VP9 realtime encoding crashed the renderer for all three WebM output routes.
   // Use standards-compatible VP8 with bounded single-threaded encoding; keep VP9 input decoding.
   if(to==='webm')args.push('-crf','18','-b:v','2M','-deadline','good','-cpu-used','4','-lag-in-frames','0','-auto-alt-ref','0');else args.push('-preset','ultrafast','-crf','25');
  }else{
   args.push('-map','0:a:0','-vn','-c:a',target.codec);if(['mp3','aac'].includes(to))args.push('-b:a','192k');
  }
  args.push('-threads','1','-fs',String(20*1048576),'-t','30.2',output);
  progress('Converting media…');logs.length=0;const code=await ffmpeg.exec(args,90000);check();if(code!==0)throw diagnostic('Media encoder failed or timed out',code);
  const result=await ffmpeg.readFile(output);if(!(result instanceof Uint8Array)||!result.length||result.length>20*1048576||detectMedia(result)!==to)throw Error('Invalid or oversized media output.');
  progress('Inspecting output media…');const after=await probe(output,target.demux,'output.json');
  if(Math.abs(after.duration-meta.duration)>.2||Boolean(after.audio)!==Boolean(meta.audio))throw Error('Media duration or track count changed beyond tolerance.');
  if(video&&(after.video.codec_name!==target.expected||Math.abs(after.video.width-meta.video.width)>1||Math.abs(after.video.height-meta.video.height)>1))throw Error('Output video codec or dimensions do not match.');
  if(!video&&after.audio.codec_name!==(target.expected||target.codec))throw Error('Output audio codec does not match.');
  if(meta.audio&&(after.audio.channels!==meta.audio.channels||Number(after.audio.sample_rate)!==Number(meta.audio.sample_rate)&&!(video&&to==='webm'&&Number(after.audio.sample_rate)===48000)))throw Error('Audio channel count or sample rate changed unexpectedly.');
  // Decode every output stream, not just its container header.
  progress('Verifying converted media…');logs.length=0;const decoded=await ffmpeg.exec(['-nostdin','-v','error','-xerror','-threads','1','-protocol_whitelist','file','-f',target.demux,'-i',output,'-map','0','-f','null','-'],60000);if(decoded!==0)throw diagnostic('Converted media cannot be decoded',decoded);
  check();return {blob:new Blob([result],{type:target.mime}),note:'Internal qualification only. '+(to==='webm'?'WebM output uses VP8 video and Opus audio when present. ':'')+'Output streams decoded and duration checked. Metadata, chapters and unsupported extra tracks are not preserved.'};
 }finally{signal?.removeEventListener('abort',abort);ffmpeg.terminate();}
}
