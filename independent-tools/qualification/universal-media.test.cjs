// Isolate each WASM conversion in a fresh browser process. Persist evidence after every pair.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFile,writeFile,mkdir}=require('node:fs/promises');
const {join,dirname}=require('node:path');
const {spawnSync}=require('node:child_process');
const {performance}=require('node:perf_hooks');
const base='http://127.0.0.1:8770/',groups=[['wav','mp3','flac','aac'],['mp4','mov','webm','mkv']];
const report=process.env.LOCAL_MEDIA_REPORT,fixturesDir=process.env.MEDIA_FIXTURE_DIR;
if(!report||!fixturesDir)throw Error('Media evidence and fixture directories are required.');
const results=[],failures=[],bad=[];
async function save(){await writeFile(report,JSON.stringify({results,failures,unexpectedRequests:bad},null,2));}
async function isolated(fn){
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 let timer;
 try{
  const page=await browser.newPage();
  page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'+new URL(base).origin+'/'))bad.push(r.url());});
  await page.goto(base+'tools/converter/',{timeout:30000});
  return await Promise.race([fn(page),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Isolated media test exceeded 180 seconds')),180000);})]);
 }finally{clearTimeout(timer);await browser.close().catch(()=>{});}
}
function nativeProbe(path){
 const r=spawnSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path],{encoding:'utf8',timeout:15000,maxBuffer:1024*1024});
 if(r.status!==0)throw Error('Independent ffprobe failed: '+(r.stderr||r.error?.message||'unknown').slice(0,500));
 return JSON.parse(r.stdout);
}
(async()=>{
 await mkdir(dirname(report),{recursive:true});await save();
 const fixtures={};for(const type of groups.flat())fixtures[type]=Array.from(await readFile(join(fixturesDir,'sample.'+type)));
 await isolated(async page=>{
 const probe=await page.evaluate(async wav=>{
  const {FFmpeg}=await import('/media-assets/ffmpeg/index.js'),engine=new FFmpeg();
  try{
   await engine.load({coreURL:location.origin+'/media-assets/core/ffmpeg-core.js',wasmURL:location.origin+'/media-assets/core/ffmpeg-core.wasm'});
   await engine.writeFile('probe.wav',Uint8Array.from(wav));
   const args=['-v','error','-protocol_whitelist','file','-f','wav','-show_streams','-show_format','-of','json'];
   const valid=await engine.ffprobe([...args,'probe.wav','-o','probe.json'],20000);
   let duration=null;if(valid===0){const raw=await engine.readFile('probe.json');duration=Number(JSON.parse(new TextDecoder().decode(raw)).format.duration);}
   await engine.writeFile('invalid.wav',new Uint8Array([1,2,3,4]));
   const invalid=await engine.ffprobe([...args,'invalid.wav','-o','invalid.json'],20000);
   return {valid,invalid,duration};
  }finally{engine.terminate();}
 },fixtures.wav);
 console.log('FFPROBE STATUS CONTRACT',JSON.stringify(probe));assert.equal(probe.valid,0);assert.notEqual(probe.invalid,0);assert.ok(Math.abs(probe.duration-1)<.05);

 });
 const outputDir=join(dirname(report),'media-outputs');await mkdir(outputDir,{recursive:true});
 for(const group of groups)for(const from of group)for(const to of group.filter(x=>x!==from)){
  const start=performance.now();let stage='browser launch',engineStage=null;
  console.log('MEDIA PAIR START',from,to);
  try{
   const r=await isolated(async page=>{stage='browser conversion';page.on('console',m=>{if(m.text().startsWith('MEDIA ENGINE STAGE ')){engineStage=m.text().slice(19);console.log(m.text());}});return page.evaluate(async({bytes,from,to})=>{
    const m=await import('/universal-core.mjs');const f=new File([Uint8Array.from(bytes)],'sample.'+from);
    if((await m.detectFormat(f)).format!==from||!m.availableTargets(from,f.size).includes(to))throw Error('Route unavailable');
    const r=await m.convertOne(f,from,to,{},p=>console.log('MEDIA ENGINE STAGE '+String(p)));if(!r.blob.size||r.blob.size>20*1048576)throw Error('Invalid output size');
    return {bytes:Array.from(new Uint8Array(await r.blob.arrayBuffer())),mime:r.blob.type};
   },{bytes:fixtures[from],from,to});});
   stage='native validation';const out=join(outputDir,from+'-to-'+to+'.'+to);await writeFile(out,Buffer.from(r.bytes));
   const before=nativeProbe(join(fixturesDir,'sample.'+from)),after=nativeProbe(out);
   const dur=Number(after.format.duration);assert.ok(Number.isFinite(dur)&&Math.abs(dur-Number(before.format.duration))<=.2,'Independent duration mismatch');
   assert.deepEqual(after.streams.map(s=>s.codec_type).sort(),before.streams.map(s=>s.codec_type).sort());
   const expected={wav:'pcm_s16le',mp3:'mp3',flac:'flac',aac:'aac',mp4:'h264',mov:'h264',mkv:'h264',webm:'vp8'}[to];
   assert.ok(after.streams.some(s=>s.codec_name===expected),'Independent codec mismatch');
   const bv=before.streams.find(s=>s.codec_type==='video'),av=after.streams.find(s=>s.codec_type==='video');
   if(bv){assert.equal(av.codec_name,expected);assert.ok(Math.abs(bv.width-av.width)<=1&&Math.abs(bv.height-av.height)<=1,'Independent dimension mismatch');}
   const ba=before.streams.find(s=>s.codec_type==='audio'),aa=after.streams.find(s=>s.codec_type==='audio');
   if(ba){assert.equal(aa.channels,ba.channels);assert.ok(Number(aa.sample_rate)===Number(ba.sample_rate)||(to==='webm'&&Number(aa.sample_rate)===48000),'Independent sample rate mismatch');if(bv)assert.equal(aa.codec_name,to==='webm'?'opus':'aac');}
   const decode=spawnSync('ffmpeg',['-nostdin','-v','error','-xerror','-threads','1','-i',out,'-map','0','-f','null','-'],{encoding:'utf8',timeout:30000,maxBuffer:65536});
   assert.equal(decode.status,0,decode.stderr||decode.error?.message);
   results.push({from,to,bytes:r.bytes.length,mime:r.mime,duration:dur,codecs:after.streams.map(s=>s.codec_name),seconds:(performance.now()-start)/1000,independentDecode:true});
   console.log('MEDIA PAIR PASSED',from,to);
  }catch(e){failures.push({from,to,stage,engineStage,error:String(e?.message||e).slice(0,1000)});console.error('MEDIA PAIR FAILED',from,to,stage,e?.message);}
  await save();
 }
 console.log('LOCAL MEDIA PAIRS',JSON.stringify({results,failures}));assert.deepEqual(bad,[]);assert.deepEqual(failures,[]);assert.equal(results.length,24);
})().catch(async e=>{console.error(e);await save().catch(()=>{});process.exitCode=1;});
