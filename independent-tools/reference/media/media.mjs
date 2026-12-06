// Internal qualification only. Do not distribute the candidate core until build/license review.
const base=new URL('./assets/',import.meta.url);
export async function convertAudio(file,{format='flac',signal}={}){
 if(!(file instanceof Blob)||file.size<44||file.size>8*1024*1024)throw Error('Choose a WAV file of 44 bytes–8 MB.');
 if(!['flac','wav'].includes(format))throw Error('Unsupported qualification format.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(String.fromCharCode(...bytes.subarray(0,4))!=='RIFF'||String.fromCharCode(...bytes.subarray(8,12))!=='WAVE')throw Error('Only WAV inputs are accepted.');
 const {FFmpeg}=await import(new URL('ffmpeg/index.js',base));
 const ffmpeg=new FFmpeg();
 const abort=()=>ffmpeg.terminate();signal?.addEventListener('abort',abort,{once:true});
 try{
  if(signal?.aborted)throw Error('Cancelled.');
  await ffmpeg.load({coreURL:new URL('core/ffmpeg-core.js',base).href,wasmURL:new URL('core/ffmpeg-core.wasm',base).href});
  await ffmpeg.writeFile('input.wav',bytes);
  const name='output.'+format;
  const code=await ffmpeg.exec(['-nostdin','-i','input.wav','-t','30','-vn','-ac','1','-ar','16000','-c:a',format==='flac'?'flac':'pcm_s16le',name],60000);
  if(code!==0)throw Error('FFmpeg conversion failed.');
  const result=await ffmpeg.readFile(name);
  if(!(result instanceof Uint8Array)||result.length<4||result.length>8*1024*1024)throw Error('Invalid audio output.');
  const magic=String.fromCharCode(...result.subarray(0,4));if(magic!==(format==='flac'?'fLaC':'RIFF'))throw Error('Output format validation failed.');
  return new Blob([result],{type:format==='flac'?'audio/flac':'audio/wav'});
 }finally{signal?.removeEventListener('abort',abort);ffmpeg.terminate();}
}
