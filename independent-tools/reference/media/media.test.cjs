const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();const requests=[];page.on('request',r=>requests.push(r.url()));
  await page.goto('http://127.0.0.1:8767/');
  const result=await page.evaluate(async()=>{
   const {convertAudio}=await import('./media.mjs');const samples=16000,b=new ArrayBuffer(44+samples*4),v=new DataView(b);
   const str=(p,s)=>[...s].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));
   str(0,'RIFF');v.setUint32(4,b.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,16000,true);v.setUint32(28,64000,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples*4,true);
   for(let i=0;i<samples;i++){v.setInt16(44+i*4,Math.round(10000*Math.sin(2*Math.PI*440*i/16000)),true);v.setInt16(46+i*4,Math.round(8000*Math.sin(2*Math.PI*660*i/16000)),true);}
   const results={};for(const format of ['wav','flac','mp3','aac','ogg']){const output=await convertAudio(new Blob([b],{type:'audio/wav'}),{format});results[format]=output.size;}
   const output=await convertAudio(new Blob([b],{type:'audio/wav'}),{format:'flac'});
   const bytes=await output.arrayBuffer();const audio=new AudioContext();try{const decoded=await audio.decodeAudioData(bytes);return {bytes:output.size,duration:decoded.duration,channels:decoded.numberOfChannels,formats:results};}finally{await audio.close();}
  });
  assert.ok(result.bytes>0);assert.ok(Math.abs(result.duration-1)<.05);assert.equal(result.channels,2);assert.equal(Object.keys(result.formats).length,5);assert.ok(Object.values(result.formats).every(x=>x>0));
  assert.ok(requests.every(x=>x.startsWith('http://127.0.0.1:8767/')));
  console.log('FFmpeg five-format stereo conversion and decode verification passed',JSON.stringify(result));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
