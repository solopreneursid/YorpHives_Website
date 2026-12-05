const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const manifest=JSON.parse(fs.readFileSync('dist/freemium-preview/studio-manifest.json'));
const ids=manifest.groups.flatMap(g=>g.cards.flatMap(c=>c.operations));
assert.equal(manifest.cardCount,34);assert.equal(manifest.operationCount,63);assert.equal(new Set(ids).size,63);
assert.equal(manifest.groups.length,7);for(const slug of ids)assert.ok(fs.existsSync('dist/tools/'+slug+'/index.html'),slug);
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport,serviceWorkers:'block'});
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8765/')?r.continue():r.abort());
   for(const path of ['/#tools','/tools/','/freemium-preview/replacements.html']){
    await page.goto('http://127.0.0.1:8765'+path,{waitUntil:'domcontentloaded'});
    await page.locator('[data-yh-studios]').waitFor({state:'visible',timeout:20000});
    await page.locator('[data-ys-status]').filter({hasText:/matching tools/}).waitFor({timeout:15000});
    assert.equal(await page.locator('.ys-card:visible').count(),34,path);
    const input=page.locator('#ys-search');await input.fill('rotate PDF');
    await page.waitForFunction(()=>document.querySelectorAll('.ys-card:not([hidden])').length===1);
    assert.equal(await page.locator('#ys-organize-pdf:visible').count(),1);
    assert.equal(await page.locator('#ys-organize-pdf details').getAttribute('open'),'');
    await input.fill('unfindabletoken123');await page.locator('[data-ys-empty]').waitFor({state:'visible'});
    await page.locator('[data-ys-clear]').click();
    await page.locator('[data-ys-filter="data"]').click();
    assert.equal(await page.locator('.ys-card:visible').count(),3);
    await page.locator('[data-ys-filter="all"]').click();
    assert.equal(await page.locator('.ys-card:visible').count(),34);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Horizontal overflow '+path+' '+viewport.width);
    console.log('STUDIO UI PASSED',viewport.width,path);
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
