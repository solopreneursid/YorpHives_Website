const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
const u=path=>new URL(path,base).href;
(async()=>{
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 try{
  for(const [name,width,height] of [['desktop',1440,1150],['mobile',390,880],['small mobile',320,850]]){
   const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
   const page=await context.newPage(),pageErrors=[],writeRequests=[];
   context.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writeRequests.push(r.method());});
   page.on('pageerror',e=>pageErrors.push(e.message));
   await page.goto(base);
   assert.equal(await page.locator('h1').textContent(),'One less thingto figure out.');
   assert.equal(await page.locator('[data-ys-card]:visible').count(),31);
   assert.equal(await page.locator('[data-engine]').evaluateAll(e=>new Set(e.map(n=>n.dataset.engine)).size),55);
   assert.equal(await page.locator('.ft-shortcut').count(),7);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.locator(name==='desktop'?'[data-ft-filter=pdf]':'[data-ys-filter=pdf]').click();
   assert.equal(await page.locator('[data-ys-card]:visible').count(),3);
   await page.locator(name==='desktop'?'[data-ft-filter=all]':'[data-ys-filter=all]').click();
   const search=page.locator('#ys-search');
   await search.fill('format JSON');
   assert.equal(await page.locator('#ys-json-toolkit').isVisible(),true);
   assert.equal(await page.locator('[data-ft-result-list] a[href$="/json-format/"]').count(),1);
   await search.fill('nothing matches 7194138');
   assert.equal(await page.locator('[data-ys-empty]').isVisible(),true);
   await search.press('Escape');
   await page.locator('#ys-watermark-image [data-ft-pin]').click();
   await page.locator('#yp-favorites a[href$="/image-watermark/"]').waitFor();
   await page.reload();
   assert.equal(await page.locator('#ys-watermark-image [data-ft-pin]').getAttribute('aria-pressed'),'true');
   await page.locator(name==='desktop'?'[data-ft-filter=saved]':'[data-ys-filter=saved]').click();
   await page.locator('[data-ft-result-list] a[href$="/image-watermark/"]').waitFor();
   await page.locator('[data-ft-result-list] [data-ft-pin]').click();
   assert.match(await page.locator('[data-ys-empty]').textContent(),/Star a tool/);
   await page.locator(name==='desktop'?'[data-ft-filter=all]':'[data-ys-filter=all]').click();
   if(name==='desktop'){
    await page.locator('#yp-input').setInputFiles({name:'example.json',mimeType:'application/json',buffer:Buffer.from('{"message":"local test","count":7}')});
    await page.locator('#yp-detected li').getByText(/example.json/).waitFor();
    const menu=page.locator('#yp-actions').getByRole('button',{name:'Format JSON',exact:true});
    const [tool]=await Promise.all([context.waitForEvent('page'),menu.click()]);
    await tool.waitForURL('**/tools/json-format/');
    await tool.waitForFunction(()=>document.querySelector('#files')?.files?.[0]?.name==='example.json');
    await tool.locator('#run').click();
    await tool.locator('#download').waitFor();
    const [download]=await Promise.all([tool.waitForEvent('download'),tool.locator('#download').click()]);
    assert.match(download.suggestedFilename(),/\.json$/i);
    const parts=[];for await(const chunk of await download.createReadStream())parts.push(chunk);
    assert.deepEqual(JSON.parse(Buffer.concat(parts).toString()),{count:7,message:'local test'});
    assert.equal(await tool.evaluate(()=>window.opener),null);
    await tool.close();
    await page.locator('#yp-clear').click();
    assert.equal(await page.locator('#yp-detected li').count(),0);
    await page.keyboard.press('Control+k');
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'ys-search');
    assert.equal(await page.getByRole('dialog',{name:'Search tools'}).isVisible(),false);
    await search.fill('reverse sales tax');
    await page.locator('[data-ft-result-list] a[href$="/reverse-sales-tax-calculator/"]').waitFor();
    assert.equal(await page.getByRole('region',{name:'Everyday tools'}).isVisible(),false);
    await page.keyboard.press('Escape');
    const [css,robots,manifest,notices]=await Promise.all([context.request.get(u('workbench.css')),context.request.get(u('robots.txt')),context.request.get(u('release-manifest.json')),context.request.get(u('notices.html'))]);
    assert.ok(css.ok());assert.equal(manifest.ok(),true);assert.match(await robots.text(),/Disallow: \//);assert.match(await notices.text(),/No bundled third-party processing libraries/);
    assert.deepEqual(writeRequests,[]);
   }
   if(process.env.WORKBENCH_SCREENSHOTS){
    await page.goto(base);await page.screenshot({path:process.env.WORKBENCH_SCREENSHOTS+'/free-tools-'+name.replaceAll(' ','-')+'.png'});
   }
   assert.deepEqual(pageErrors,[]);
   console.log(name+': catalog, responsive fit, category filters, direct search and persistent favorites passed'+(name==='desktop'?'; file handoff, JSON output, no writes, keyboard search and notices passed':''));
   await context.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
