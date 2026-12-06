const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();const requests=[];page.on('request',r=>requests.push(r.url()));
  await page.goto('http://127.0.0.1:8767/');
  const result=await page.evaluate(async()=>{
   const {convertAudio}=await import('./media.mjs');const samples=16000,b=new ArrayBuffer(44+samples*2),v=new DataView(b);
   const str=(p,s)=>[...s].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));
   str(0,'RIFF');v.setUint32(4,b.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples*2,true);
   for(let i=0;i<samples;i++)v.setInt16(44+i*2,Math.round(10000*Math.sin(2*Math.PI*440*i/16000)),true);
   const output=await convertAudio(new Blob([b],{type:'audio/wav'}),{format:'flac'});
   const bytes=await output.arrayBuffer();const audio=new AudioContext();try{const decoded=await audio.decodeAudioData(bytes);return {bytes:output.size,duration:decoded.duration,channels:decoded.numberOfChannels};}finally{await audio.close();}
  });
  assert.ok(result.bytes>0);assert.ok(Math.abs(result.duration-1)<.05);assert.equal(result.channels,1);
  assert.ok(requests.every(x=>x.startsWith('http://127.0.0.1:8767/')));
  console.log('FFmpeg WAV-to-FLAC synthetic roundtrip verified',JSON.stringify(result));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
