const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {writeFile,mkdir}=require('node:fs/promises');
const {createHash}=require('node:crypto');
const path=require('node:path');
const base='http://127.0.0.1:8766/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  await page.goto(base+'qualification.html');
  const report=await page.evaluate(async()=>{
   const {advancedImage}=await import('./advanced.mjs');
   const {qualitySearch,compareEncoded}=await import('./smart-compress.mjs');
   const {comparePixels}=await import('./quality-metrics.mjs');
   const rows=[],fixtures=[];
   const qualityFloor={ssim:.96,psnr:32,alphaRmse:2};
   for(const fixture of ['text','gradient','texture','shapes','transparent','mixed']){
    const c=new OffscreenCanvas(480,320),ctx=c.getContext('2d');
    if(fixture!=='transparent'){ctx.fillStyle='#fff';ctx.fillRect(0,0,480,320);}
    if(fixture==='text'||fixture==='mixed'){
     ctx.fillStyle='#182534';ctx.font='24px sans-serif';for(let i=0;i<8;i++)ctx.fillText('YorpHives example '+(i+1),18,30+i*34);
    }
    if(fixture==='gradient'||fixture==='mixed'){
     const g=ctx.createLinearGradient(0,0,480,320);g.addColorStop(0,'#10264c');g.addColorStop(.42,'#ffb467');g.addColorStop(1,'#7bd9e9');ctx.fillStyle=g;
     ctx.fillRect(fixture==='mixed'?280:0,0,fixture==='mixed'?200:480,320);
    }
    if(fixture==='texture'){
     const d=ctx.createImageData(480,320);let seed=1729;for(let y=0;y<320;y++)for(let x=0;x<480;x++){const p=4*(y*480+x);seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=(seed>>>24)-128;d.data[p]=128+55*Math.sin(x/17)+n*.4;d.data[p+1]=110+62*Math.cos(y/23)+n*.5;d.data[p+2]=120+50*Math.sin((x+y)/26)+n*.3;d.data[p+3]=255;}ctx.putImageData(d,0,0);
    }
    if(fixture==='shapes'||fixture==='transparent'){
     for(let i=0;i<18;i++){ctx.fillStyle='hsla('+i*20+',70%,48%,'+(fixture==='transparent'?.25+i*.035:1)+')';ctx.beginPath();ctx.arc(35+(i%6)*76,40+Math.floor(i/6)*100,28+i%4*5,0,Math.PI*2);ctx.fill();}
    }
    const source=await c.convertToBlob({type:'image/png'});
    const sourceBytes=new Uint8Array(await source.arrayBuffer());
    fixtures.push({id:fixture,bytes:Array.from(sourceBytes)});
    for(const format of ['image/jpeg','image/webp','image/png','image/avif']){
     if(fixture==='transparent'&&format==='image/jpeg')continue;
     const reference=ctx.getImageData(0,0,480,320);
     const qualities=format==='image/png'?[1]:[.96,.9,.82,.74,.66,.58];
     async function attempt(name,fn){
      const start=performance.now();try{
       const r=await fn();return {name,bytes:r.blob.size,ms:Math.round(performance.now()-start),metrics:r.metrics,quality:r.quality,fallback:r.fallback||null,status:'qualified',output:Array.from(new Uint8Array(await r.blob.arrayBuffer()))};
      }catch(e){return {name,ms:Math.round(performance.now()-start),status:'not-qualified',reason:String(e?.message||e)};}
     }
     const native=await attempt('native-quality-search',()=>qualitySearch({qualities,floor:qualityFloor,target:null,encode:async q=>{const b=await c.convertToBlob({type:format,quality:q});if(b.type!==format)throw Error('Native encoder unsupported');return b;},measure:b=>compareEncoded(b,reference)}));
     const advanced=await attempt('yorphives-advanced',()=>advancedImage(source,{format,quality:.8,maxEdge:480,target:null,mode:'smart',fit:'inside'}));
     let ratio=null;if(native.status==='qualified'&&advanced.status==='qualified')ratio=advanced.bytes/native.bytes;
     rows.push({fixture,format,sourceBytes:source.size,native,advanced,advancedToNativeRatio:ratio});
    }
    c.width=c.height=1;
   }
   return {scope:'Six deterministic synthetic fixtures; native-browser reference, not commercial websites',qualityFloor,rows,fixtures};
  });
  assert.equal(report.rows.length,23);
  assert.ok(report.rows.some(r=>r.advanced.status==='qualified'));
  const texture=report.rows.find(r=>r.fixture==='texture'&&r.format==='image/webp');assert.equal(texture.advanced.status,'qualified','Texture/WebP lossless fallback must meet quality threshold.');
  const dest=process.env.CORPUS_DIR;if(!dest)throw Error('CORPUS_DIR is required');
  await mkdir(dest,{recursive:true});
  const inventory=[];
  for(const f of report.fixtures){const b=Buffer.from(f.bytes);await writeFile(path.join(dest,f.id+'.png'),b);inventory.push({id:f.id,path:f.id+'.png',sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length});}
  delete report.fixtures;report.fixtureInventory=inventory;
  const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'};
  for(const row of report.rows)for(const key of ['native','advanced']){
   const r=row[key];if(r.status!=='qualified')continue;
   const b=Buffer.from(r.output),name=row.fixture+'-'+key+'.'+extensions[row.format];
   assert.equal(b.length,r.bytes);await writeFile(path.join(dest,name),b);delete r.output;r.outputPath=name;r.sha256=createHash('sha256').update(b).digest('hex');
  }
  report.summary={comparisons:report.rows.length,bothQualified:report.rows.filter(r=>r.advancedToNativeRatio!==null).length,advancedSmaller:report.rows.filter(r=>r.advancedToNativeRatio!==null&&r.advancedToNativeRatio<1).length,nativeSmaller:report.rows.filter(r=>r.advancedToNativeRatio!==null&&r.advancedToNativeRatio>1).length,advancedNotQualified:report.rows.filter(r=>r.advanced.status!=='qualified').length};
  await writeFile(process.env.QUALITY_REPORT,JSON.stringify(report,null,2));
  console.log('QUALITY BENCHMARK',JSON.stringify(report.summary));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
