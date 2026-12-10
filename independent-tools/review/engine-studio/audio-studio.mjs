// Original bounded waveform and PCM clip mixing. Input/output: PCM16 mono/stereo WAV.
import {parseWav,editWav} from '../pcm-wav.mjs';
import {spectralDenoise} from '../audio-dsp.mjs';
const MiB=1048576, INPUT=24*MiB, MAX_FRAMES_BYTES=32*MiB-44;
const bytesView=x=>new DataView(x.data.buffer,x.data.byteOffset,x.data.byteLength);
const round=(x,rate)=>Math.round(x*rate);
export function waveform(pcm,count=220){
 const {frames,channels,rate}=pcm;
 count=Math.min(frames,Math.max(1,Math.min(420,count)));
 const view=bytesView(pcm),out=[];let peak=0;
 for(let i=0;i<count;i++){
  let low=32767,high=-32768;const end=Math.floor((i+1)*frames/count);
  for(let frame=Math.floor(i*frames/count);frame<end;frame++)for(let c=0;c<channels;c++){
   const sample=view.getInt16((frame*channels+c)*2,true);
   low=Math.min(low,sample);high=Math.max(high,sample);
  }
  peak=Math.max(peak,Math.abs(low),Math.abs(high));out.push([low/32768,high/32768]);
 }
 return {bins:out,peak:peak?20*Math.log10(peak/32768):null,duration:frames/rate,rate,channels,frames};
}
function waveFile(frames,rate,channels){
 const n=frames*channels*2,b=new Uint8Array(44+n),d=new DataView(b.buffer);
 for(const [i,tag] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let j=0;j<4;j++)b[i+j]=tag.charCodeAt(j);
 d.setUint32(4,n+36,true);d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);
 d.setUint32(24,rate,true);d.setUint32(28,rate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);d.setUint32(40,n,true);
 return b;
}
export function mixWav(inputs,{rate=0,crossfade=0,start=0,end=null,fade=0,normalize=false,noiseProfile=0}={}){
 if(!Array.isArray(inputs)||inputs.length<1||inputs.length>8||inputs.some(x=>!(x instanceof Uint8Array))||inputs.reduce((n,x)=>n+x.length,0)>INPUT)throw Error('Choose 1–8 WAV files up to 24 MB combined.');
 if(![0,22050,44100,48000,96000].includes(rate)||![crossfade,start,fade,noiseProfile].every(Number.isFinite)||noiseProfile<0||noiseProfile>2||noiseProfile>0&&noiseProfile<.15||crossfade<0||crossfade>2||fade<0||fade>3||start<0||end!==null&&!Number.isFinite(end))throw Error('Invalid audio settings.');
 const parsed=inputs.map(parseWav),channels=parsed[0].channels;
 const outRate=rate||parsed[0].rate;
 if(parsed.some(p=>p.channels!==channels))throw Error('Use matching channels: all mono or all stereo.');
 if(!rate&&parsed.some(p=>p.rate!==outRate))throw Error('Choose an output sample rate to join files with different rates.');
 const estimated=parsed.reduce((n,p)=>n+round(p.frames/p.rate,outRate)*channels*2,0);
 if(estimated>MAX_FRAMES_BYTES)throw Error('Audio is too large at this sample rate.');
 const list=parsed.map((p,i)=>{
  if(p.rate===outRate)return p;
  const quality=round(p.frames/p.rate,outRate)*channels<=2000000?'high':'fast';
  return parseWav(editWav([inputs[i]],{targetRate:outRate,quality}).bytes);
 });
 const overlap=list.length>1?round(crossfade,outRate):0;
 if(overlap&&list.some(p=>p.frames<overlap*2))throw Error('Crossfade cannot exceed half the shortest clip.');
 const frames=list.reduce((n,p)=>n+p.frames,0)-overlap*(list.length-1);
 const first=round(start,outRate),last=end===null?frames:Math.min(frames,round(end,outRate));
 if(first>=last||first<0||end!==null&&end>frames/outRate+1/outRate)throw Error('Choose a nonempty trim range within the joined audio.');
 const total=last-first,fadeFrames=round(fade,outRate);
 if(fadeFrames*2>total)throw Error('Each end fade must be at most half the output duration.');
 const out=waveFile(total,outRate,channels),dst=new DataView(out.buffer);
 const get=(i,c)=>dst.getInt16(44+(i*channels+c)*2,true);
 const set=(i,c,x)=>dst.setInt16(44+(i*channels+c)*2,Math.max(-32768,Math.min(32767,Math.round(x))),true);
 let offset=0;
 for(let i=0;i<list.length;i++){
  const clip=list[i],src=bytesView(clip);
  for(let p=Math.max(0,first-offset);p<Math.min(clip.frames,last-offset);p++){
   const dstFrame=offset+p-first;
   const ramp=i>0&&p<overlap?0.5-0.5*Math.cos(Math.PI*(p+1)/(overlap+1)):1;
   for(let c=0;c<channels;c++){
    const x=src.getInt16((p*channels+c)*2,true);
    set(dstFrame,c,ramp===1?x:get(dstFrame,c)*(1-ramp)+x*ramp);
   }
  }
  offset+=clip.frames-overlap;
 }
 if(noiseProfile)spectralDenoise(dst,total,channels,outRate,noiseProfile);
 if(fadeFrames){
  for(let f=0;f<total;f++){
   const w=Math.min(1,f/fadeFrames,(total-1-f)/fadeFrames);if(w===1)continue;
   for(let c=0;c<channels;c++)set(f,c,get(f,c)*w);
  }
 }
 if(normalize){
  let peak=0;for(let i=44;i<out.length;i+=2)peak=Math.max(peak,Math.abs(dst.getInt16(i,true)));
  const target=Math.round(32767*10**(-1/20));
  if(peak)for(let f=0;f<total;f++)for(let c=0;c<channels;c++)set(f,c,get(f,c)*target/peak);
 }
 return {out,overview:waveform(parseWav(out)),overlapFrames:overlap,clipCount:list.length};
}
