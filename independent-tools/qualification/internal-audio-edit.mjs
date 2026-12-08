// Internal only; compiled FFmpeg assets remain outside the public build.
import {audioFormats,detectMedia,convertMedia} from './universal-media.mjs';
import {editWav,parseWav} from './pcm-wav.mjs';
export async function editCompressedAudio(files,{format='wav',targetRate=48000,start=0,end=null,normalize=false,gateDb=null}={},signal,progress=()=>{}){
 if(!Array.isArray(files)||!files.length||files.length>4||files.some(f=>!(f instanceof Blob)||!f.size||f.size>8*1048576)||files.reduce((n,f)=>n+f.size,0)>16*1048576||!Object.hasOwn(audioFormats,format)||![8000,16000,22050,32000,44100,48000].includes(targetRate))throw Error('Choose 1–4 short audio files and a supported output rate.');
 const inputs=[];let seconds=0,bytes=0;
 for(const [i,file] of files.entries()){if(signal?.aborted)throw Error('Cancelled.');const from=detectMedia(new Uint8Array(await file.slice(0,1024).arrayBuffer()));if(!Object.hasOwn(audioFormats,from))throw Error('Unsupported audio signature.');progress('Decoding file '+(i+1)+' of '+files.length);
 const blob=from==='wav'?file:(await convertMedia(file,from,'wav',signal,progress)).blob;const data=new Uint8Array(await blob.arrayBuffer()),p=parseWav(data);seconds+=p.frames/p.rate;bytes+=data.length;if(seconds>30.2||bytes>8*1048576)throw Error('Combined decoded audio exceeds 30 seconds or 8 MB.');inputs.push(data);}
 if(signal?.aborted)throw Error('Cancelled.');const r=editWav(inputs,{targetRate,start,end,normalize,gateDb});if(r.duration>30||r.bytes.length>8*1048576)throw Error('Edited audio exceeds qualification limits.');const wav=new Blob([r.bytes],{type:'audio/wav'});
 if(format==='wav')return {blob:wav,duration:r.duration,rate:r.rate,channels:r.channels};
 const converted=await convertMedia(wav,'wav',format,signal,progress);return {...converted,duration:r.duration,rate:r.rate,channels:r.channels};
}
