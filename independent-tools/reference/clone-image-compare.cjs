// Compare against our immutable earlier Squoosh clone; no uploads, no external services.
const {chromium}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const origin='https://44609a01.yorphives-freemium-review.pages.dev';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const input=process.env.CORPUS_ROOT,output=process.env.CLONE_REPORT_DIR;
 await fs.mkdir(output,{recursive:true});const corpus=path.join(input,'_temp','benchmark-corpus');
 const quality=JSON.parse(await fs.readFile(path.join(input,'_temp','quality-benchmark.json'),'utf8'));
 const samples=[],failures=[],blocked=[],browser=await chromium.launch({headless:true});
 try{
  for(const id of ['text','gradient','texture','shapes','mixed']){
   const row=quality.fixtureInventory.find(x=>x.id===id),bytes=await fs.readFile(path.join(corpus,row.path));assert.equal(sha(bytes),row.sha256);
   const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',acceptDownloads:true});
   await context.route('**/*',r=>{const u=new URL(r.request().url());if((u.origin===origin&&['GET','HEAD'].includes(r.request().method()))||['blob:','data:'].includes(u.protocol))return r.continue();blocked.push({method:r.request().method(),origin:u.origin});return r.abort();});
   try{
    const page=await context.newPage();const response=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:30000});if(!response?.ok())throw Error('Legacy preview HTTP '+response?.status());
    const start=performance.now();await page.locator('input[type=file]').first().setInputFiles({name:id+'.png',mimeType:'image/png',buffer:bytes});
    const encoder=page.locator('select').filter({has:page.locator('option').filter({hasText:/MozJPEG/i})}).last();await encoder.waitFor({state:'visible',timeout:30000});
    const opt=await encoder.locator('option').evaluateAll(opts=>opts.find(o=>/MozJPEG/i.test(o.textContent))?.value);if(!opt)throw Error('MozJPEG option missing');await encoder.selectOption(opt);
    const link=page.locator('a[download][title="Download"][href^="blob:"]').filter({hasNot:page.locator('loading-spinner')});
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('a[download][href^="blob:"]')).some(a=>/\.jpe?g$/i.test(a.download)&&!a.querySelector('loading-spinner')&&!/disable/i.test(a.className)),{},{timeout:45000});
    // Read the actual generated local download blob; avoid firing legacy telemetry handlers.
    const result=await page.evaluate(async()=>{const a=Array.from(document.querySelectorAll('a[download][href^="blob:"]')).find(a=>/\.jpe?g$/i.test(a.download)&&!a.querySelector('loading-spinner')&&!/disable/i.test(a.className));if(!a)throw Error('Encoded result missing');const b=await(await fetch(a.href)).arrayBuffer();return Array.from(new Uint8Array(b));});
    const b=Buffer.from(result);assert.ok(b.length>100&&b[0]===255&&b[1]===216);const filename=id+'-squoosh.jpg';await fs.writeFile(path.join(output,filename),b);
    samples.push({platform:'Earlier YorpHives Squoosh clone',fixture:id,format:'image/jpeg',settings:'MozJPEG; default codec controls; no resize',date:new Date().toISOString(),seconds:(performance.now()-start)/1000,inputSha256:row.sha256,output:filename,outputSha256:sha(b)});
   }catch(e){failures.push({fixture:id,reason:String(e?.message||e)});}finally{await context.close();}
  }
 }finally{await browser.close();}
 await fs.writeFile(path.join(output,'samples.json'),JSON.stringify(samples,null,2));await fs.writeFile(path.join(output,'acquisition.json'),JSON.stringify({origin,sourceCommit:'8cd2d239d06f3f3e5d57064a7daa8a72a247afd2',samples:samples.length,failures,blocked},null,2));
 console.log('EARLIER CLONE EXPORTS',JSON.stringify({samples:samples.length,failures}));if(samples.length!==5)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
