const assert=require('node:assert/strict');const {chromium}=require('playwright');const {readFile,writeFile}=require('node:fs/promises');const {join}=require('node:path');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage(),bad=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8770/')&&!r.url().startsWith('blob:http://127.0.0.1:8770/'))bad.push(r.url());});
 await page.goto('http://127.0.0.1:8770/tools/converter/');
 const fixtures={};for(const type of ['wav','mp3','flac','aac','mp4','mov','webm','mkv'])fixtures[type]=Array.from(await readFile(join(process.env.MEDIA_FIXTURE_DIR,'sample.'+type)));
 const result=await page.evaluate(async fixtures=>{
  const m=await import('/universal-core.mjs'),results=[],failures=[];
  for(const [from,targets] of Object.entries(m.routes).filter(([from])=>Object.hasOwn(fixtures,from))){
   const file=new File([Uint8Array.from(fixtures[from])],'sample.'+from);
   for(const to of targets){try{const detected=await m.detectFormat(file);if(detected.format!==from)throw Error('Incorrect detected input '+detected.format);
    const r=await m.convertOne(file,from,to,{});results.push({from,to,bytes:r.blob.size});}catch(e){failures.push({from,to,error:String(e?.message||e)});}}
  }return {results,failures};
 },fixtures);
 console.log('LOCAL MEDIA PAIRS',JSON.stringify(result));await writeFile(process.env.LOCAL_MEDIA_REPORT,JSON.stringify(result,null,2));assert.deepEqual(bad,[]);assert.deepEqual(result.failures,[]);assert.equal(result.results.length,24);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
