// OmniTools audio format mapping, MIT Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Adapted from 9244e02923d99cde143ddd5b8d761d9ed0997da4.
// YorpHives: validate PCM input, preserve sample rate and channels, reject rather
// than truncate long files, verify output magic, support cancellation and bound resources.
// INTERNAL qualification only. FFmpeg core license review still required before distribution.
const base=new URL('./assets/',import.meta.url),MAX=8*1024*1024;
const AUDIO_FORMATS=Object.freeze({
 mp3:{codec:'libmp3lame',bitrate:'192k',mimeType:'audio/mpeg'},
 aac:{codec:'aac',bitrate:'192k',mimeType:'audio/aac'},
 ogg:{codec:'libvorbis',bitrate:'192k',mimeType:'audio/ogg'},
 wav:{codec:'pcm_s16le',bitrate:null,mimeType:'audio/wav'},
 flac:{codec:'flac',bitrate:null,mimeType:'audio/flac'}
});
const str=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
export function inspectPcmWav(b){
 if(b.length<44||str(b,0,4)!=='RIFF'||str(b,8,4)!=='WAVE')throw Error('Only RIFF/WAVE PCM inputs are accepted.');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);if(v.getUint32(4,true)+8!==b.length)throw Error('Invalid WAV length.');
 let fmt=null,data=null;
 for(let p=12;p+8<=b.length;){
  const name=str(b,p,4),n=v.getUint32(p+4,true),start=p+8,end=start+n;
  if(end>b.length)throw Error('Truncated WAV chunk.');
  if(name==='fmt '){
   if(fmt||n<16)throw Error('Invalid WAV format chunk.');
   fmt={tag:v.getUint16(start,true),channels:v.getUint16(start+2,true),rate:v.getUint32(start+4,true),byteRate:v.getUint32(start+8,true),align:v.getUint16(start+12,true),bits:v.getUint16(start+14,true)};
  }
  if(name==='data'){if(data!==null)throw Error('Multiple audio data chunks unsupported.');data=n;}
  p=end+(n%2);
 }
 if(!fmt||!data||![1,2].includes(fmt.channels)||fmt.rate<8000||fmt.rate>48000||!((fmt.tag===1&&[8,16,24,32].includes(fmt.bits))||(fmt.tag===3&&fmt.bits===32))||fmt.align!==fmt.channels*fmt.bits/8||fmt.byteRate!==fmt.rate*fmt.align||data%fmt.align)throw Error('Unsupported or malformed PCM WAV.');
 const duration=data/fmt.byteRate;
 if(duration>30)throw Error('Choose audio no longer than 30 seconds; clips are never silently truncated.');
 return {...fmt,duration};
}
export async function convertAudio(file,{format='flac',signal}={}){
 if(!(file instanceof Blob)||file.size<44||file.size>MAX)throw Error('Choose a WAV file of 44 bytes–8 MB.');
 if(!Object.hasOwn(AUDIO_FORMATS,format))throw Error('Unsupported output format.');
 const bytes=new Uint8Array(await file.arrayBuffer()),meta=inspectPcmWav(bytes);
 const {codec,bitrate,mimeType}=AUDIO_FORMATS[format],{FFmpeg}=await import(new URL('ffmpeg/index.js',base));
 const ffmpeg=new FFmpeg();const abort=()=>ffmpeg.terminate();signal?.addEventListener('abort',abort,{once:true});
 try{
  if(signal?.aborted)throw Error('Cancelled.');
  await ffmpeg.load({coreURL:new URL('core/ffmpeg-core.js',base).href,wasmURL:new URL('core/ffmpeg-core.wasm',base).href});
  await ffmpeg.writeFile('input.wav',bytes);
  const name='output.'+format,args=['-nostdin','-i','input.wav','-map','0:a:0','-vn','-c:a',codec];
  if(bitrate)args.push('-b:a',bitrate);args.push(name);
  const code=await ffmpeg.exec(args,60000);if(code!==0)throw Error('FFmpeg conversion failed.');
  const result=await ffmpeg.readFile(name);
  if(!(result instanceof Uint8Array)||result.length<4||result.length>MAX)throw Error('Invalid or oversized audio output.');
  const magic=str(result,0,4);
  const ok=format==='flac'?magic==='fLaC':format==='wav'?magic==='RIFF':format==='ogg'?magic==='OggS':format==='mp3'?(str(result,0,3)==='ID3'||result[0]===255&&(result[1]&224)===224):result[0]===255&&(result[1]&246)===240;
  if(!ok)throw Error('Output format validation failed.');
  // Independently decode the converted stream with the adopted FFmpeg engine.
  const decoded=await ffmpeg.exec(['-nostdin','-i',name,'-map','0:a:0','-c:a','pcm_s16le','decoded.wav'],60000);
  if(decoded!==0)throw Error('Converted stream cannot be decoded.');
  const pcm=await ffmpeg.readFile('decoded.wav'),actual=inspectPcmWav(pcm);
  if(actual.channels!==meta.channels||actual.rate!==meta.rate||Math.abs(actual.duration-meta.duration)>.15)throw Error('Converted audio changed channel count, sample rate or duration beyond tolerance.');
  return new Blob([result],{type:mimeType});
 }finally{signal?.removeEventListener('abort',abort);ffmpeg.terminate();}
}
