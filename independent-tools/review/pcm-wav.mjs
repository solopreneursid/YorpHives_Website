import {bandlimited,spectralDenoise} from './audio-dsp.mjs';
// Strict PCM16 RIFF/WAVE subset. Explicit resampling and optional low-level noise gate.
const LIMIT=32*1048576;
export function parseWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength<44||bytes.byteLength>LIMIT)throw Error('Invalid or oversized WAV.');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=p=>String.fromCharCode(...bytes.subarray(p,p+4));
 if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||d.getUint32(4,true)+8!==bytes.length)throw Error('Invalid RIFF/WAVE length.');
 let fmt=null,data=null;
 for(let p=12;p<bytes.length;){if(p+8>bytes.length)throw Error('Truncated WAV chunk.');const n=d.getUint32(p+4,true),end=p+8+n;if(end+(n%2)>bytes.length)throw Error('Truncated WAV data.');
 if(tag(p)==='fmt '){if(fmt||n!==16)throw Error('Only standard PCM16 WAV is supported.');const at=p+8;fmt={code:d.getUint16(at,true),channels:d.getUint16(at+2,true),rate:d.getUint32(at+4,true),byteRate:d.getUint32(at+8,true),align:d.getUint16(at+12,true),bits:d.getUint16(at+14,true)};}
 if(tag(p)==='data'){if(data)throw Error('Multiple WAV data chunks are unsupported.');data=bytes.subarray(p+8,end);}p=end+n%2;}
 if(!fmt||!data?.length||fmt.code!==1||fmt.bits!==16||![1,2].includes(fmt.channels)||fmt.rate<8000||fmt.rate>96000||fmt.align!==fmt.channels*2||fmt.byteRate!==fmt.rate*fmt.align||data.length%fmt.align)throw Error('Use mono or stereo PCM16 WAV, 8–96 kHz.');
 return {channels:fmt.channels,rate:fmt.rate,data,frames:data.length/fmt.align};
}
export function editWav(inputs,{start=0,end=null,normalize=false,targetRate=0,gateDb=null,quality='fast',noiseProfile=0}={}){
 if(!['fast','high'].includes(quality)||!Number.isFinite(noiseProfile)||noiseProfile<0||noiseProfile>2)throw Error('Invalid DSP options.');
 if(![0,8000,16000,22050,32000,44100,48000,96000].includes(targetRate)||gateDb!==null&&(!Number.isFinite(gateDb)||gateDb< -80||gateDb> -20))throw Error('Invalid audio processing settings.');
 if(!Array.isArray(inputs)||!inputs.length||inputs.length>12||inputs.reduce((n,b)=>n+b.byteLength,0)>LIMIT)throw Error('Choose 1–12 WAV files, up to 32 MB combined.');
 let list=inputs.map(parseWav);const {channels}=list[0],rate=targetRate||list[0].rate;if(list.some(x=>x.channels!==channels))throw Error('All WAV files must have matching channel counts.');
 if(!targetRate&&list.some(x=>x.rate!==rate))throw Error('Select a target sample rate to merge differing rates.');
 const predicted=list.reduce((n,x)=>n+Math.round(x.frames*rate/x.rate)*channels*2,0);if(predicted+44>LIMIT)throw Error('Resampled audio exceeds 32 MB.');
 if(quality==='high'&&predicted/2>2000000)throw Error('High-quality resampling limit: 2 million samples.');list=list.map(x=>x.rate===rate?x:quality==='high'?bandlimited(x,rate):resample(x,rate));
 const frames=list.reduce((n,x)=>n+x.frames,0),duration=frames/rate;
 if(!Number.isFinite(start)||start<0||start>=duration||(end!==null&&(!Number.isFinite(end)||end<=start||end>duration+1e-9)))throw Error('Invalid trim range.');
 const first=Math.round(start*rate),last=end===null?frames:Math.min(frames,Math.round(end*rate));if(last<=first)throw Error('Trim range is empty.');
 const n=(last-first)*channels*2;if(n+44>LIMIT)throw Error('WAV output exceeds 32 MB.');
 const out=new Uint8Array(n+44),d=new DataView(out.buffer),tag=(p,t)=>out.set(new TextEncoder().encode(t),p);tag(0,'RIFF');d.setUint32(4,n+36,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,rate,true);d.setUint32(28,rate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,n,true);
 let offset=0,pos=44;for(const a of list){const lo=Math.max(first-offset,0),hi=Math.min(last-offset,a.frames);if(hi>lo){const part=a.data.subarray(lo*channels*2,hi*channels*2);out.set(part,pos);pos+=part.length;}offset+=a.frames;}
 if(pos!==out.length)throw Error('Incomplete PCM output.');
 if(noiseProfile)spectralDenoise(d,last-first,channels,rate,noiseProfile);
 if(gateDb!==null){const threshold=32768*10**(gateDb/20),attack=Math.exp(-1/(rate*.005)),release=Math.exp(-1/(rate*.08));let env=0,gain=1;
 for(let i=44;i<out.length;i+=channels*2){let peak=0;for(let c=0;c<channels;c++)peak=Math.max(peak,Math.abs(d.getInt16(i+c*2,true)));const coefficient=peak>env?attack:release;env=coefficient*env+(1-coefficient)*peak;const target=env<threshold?.08:1;const smooth=target>gain?attack:release;gain=smooth*gain+(1-smooth)*target;for(let c=0;c<channels;c++)d.setInt16(i+c*2,Math.round(d.getInt16(i+c*2,true)*gain),true);}}
 if(normalize){let peak=0;for(let i=44;i<out.length;i+=2)peak=Math.max(peak,Math.abs(d.getInt16(i,true)));if(peak){const factor= Math.floor(32767*10**(-1/20))/peak;for(let i=44;i<out.length;i+=2)d.setInt16(i,Math.max(-32768,Math.min(32767,Math.round(d.getInt16(i,true)*factor))),true);}}
 return {bytes:out,frames:last-first,rate,channels,duration:(last-first)/rate};
}

// Area-weighted downsampling (box anti-alias filter), linear interpolation upsampling.
// Deliberately not a mastering-grade bandlimited resampler; deterministic and bounded.
function resample(a,rate){const ratio=a.rate/rate,frames=Math.round(a.frames/ratio);if(frames<1)throw Error('Resampling would remove all samples.');const bytes=new Uint8Array(frames*a.channels*2),dst=new DataView(bytes.buffer),src=new DataView(a.data.buffer,a.data.byteOffset,a.data.byteLength),sample=(i,c)=>src.getInt16((Math.max(0,Math.min(a.frames-1,i))*a.channels+c)*2,true);
 for(let i=0;i<frames;i++)for(let c=0;c<a.channels;c++){let value=0;if(ratio>1){const lo=i*ratio,hi=Math.min(a.frames,(i+1)*ratio);let weight=0;for(let j=Math.floor(lo);j<Math.ceil(hi);j++){const w=Math.min(hi,j+1)-Math.max(lo,j);if(w>0){value+=sample(j,c)*w;weight+=w;}}value=weight?value/weight:sample(a.frames-1,c);}else{const at=i*ratio,k=Math.floor(at),f=at-k;value=sample(k,c)*(1-f)+sample(k+1,c)*f;}dst.setInt16((i*a.channels+c)*2,Math.max(-32768,Math.min(32767,Math.round(value))),true);}return {channels:a.channels,rate,frames,data:bytes};}
