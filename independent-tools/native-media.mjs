import {MiB,imageHeader,fitDimensions} from './core.mjs';
// IVF is a simple VP8 container for engineering workflows; not an MP4/WebM replacement.
export async function stillVideo(file,{seconds=2}={}){
 if(!(file instanceof Blob)||file.size<1||file.size>10*MiB)throw Error('Choose an image up to 10 MB.');
 imageHeader(new Uint8Array(await file.arrayBuffer()));
 if(!Number.isInteger(seconds)||seconds<1||seconds>5)throw Error('Duration must be 1–5 seconds.');
 if(typeof VideoEncoder!=='function'||typeof VideoFrame!=='function')throw Error('WebCodecs video encoding is unavailable.');
 const bitmap=await createImageBitmap(file);let encoder,canvas;
 try{
  let [w,h]=fitDimensions(bitmap.width,bitmap.height,720);w=Math.max(2,w-w%2);h=Math.max(2,h-h%2);
  const fps=10,config={codec:'vp8',width:w,height:h,bitrate:600000,framerate:fps,latencyMode:'realtime'};
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('VP8 encoding is unavailable.');
  canvas=new OffscreenCanvas(w,h);const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);
  const chunks=[];let error;
  encoder=new VideoEncoder({output(chunk){const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);chunks.push({bytes,timestamp:chunk.timestamp,type:chunk.type});},error:e=>{error=e;}});
  encoder.configure(config);
  for(let i=0;i<seconds*fps;i++){if(error)throw error;const frame=new VideoFrame(canvas,{timestamp:i*100000,duration:100000});try{encoder.encode(frame,{keyFrame:i===0});}finally{frame.close();}}
  await encoder.flush();if(error)throw error;
  chunks.sort((a,b)=>a.timestamp-b.timestamp);
  if(chunks.length!==seconds*fps||chunks[0]?.type!=='key')throw Error('Incomplete video output.');
  const header=new Uint8Array(32),v=new DataView(header.buffer);header.set([68,75,73,70]);v.setUint16(6,32,true);header.set([86,80,56,48],8);v.setUint16(12,w,true);v.setUint16(14,h,true);v.setUint32(16,fps,true);v.setUint32(20,1,true);v.setUint32(24,chunks.length,true);
  const parts=[header];for(const c of chunks){const h=new Uint8Array(12),d=new DataView(h.buffer);d.setUint32(0,c.bytes.length,true);d.setBigUint64(4,BigInt(Math.round(c.timestamp/100000)),true);parts.push(h,c.bytes);}
  const blob=new Blob(parts,{type:'video/x-ivf'});if(blob.size>10*MiB)throw Error('Video output exceeds budget.');
  return {blob,filename:'yorphives-still.ivf',inputBytes:file.size,engine:'WebCodecs VP8'};
 }finally{if(encoder&&encoder.state!=='closed')encoder.close();bitmap.close();if(canvas){canvas.width=1;canvas.height=1;}}
}
