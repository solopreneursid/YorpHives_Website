// Cross-browser, self-hosted preview smoke. This is not a full accessibility audit.
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {dirname} from 'node:path';
const origin=process.env.YORPHIVES_PREVIEW_ORIGIN||'http://127.0.0.1:4173';
const routes=['/','/tools/','/tools/word-counter/','/tools/pdf-merge/','/tools/heic-to-jpg/'];
const catalog=JSON.parse(await readFile(new URL('../catalog.json',import.meta.url),'utf8'));
const allTools=catalog.items.filter(x=>x.type==='tool'&&x.published!==false).map(x=>'/'+(x.url.startsWith('/')?x.url.slice(1):x.url));
if(allTools.length<143)throw Error('Published tool inventory unexpectedly dropped below the verified 143-tool baseline.');
const results=[];
const supportUrl='https://razorpay.me/@yorphives';
const supportSelector='a[href="'+supportUrl+'"]';
async function verifySupportNavigation(page,context,link){
 await link.waitFor({state:'visible',timeout:6000});
 assert.equal(await link.getAttribute('target'),'_blank');
 const rel=(await link.getAttribute('rel')||'').split(/\s+/);
 assert.ok(rel.includes('noopener')&&rel.includes('noreferrer'),'Unsafe external link');
 const original=page.url();
 const [popup]=await Promise.all([
  context.waitForEvent('page',{timeout:10000}),
  link.click({timeout:6000})
 ]);
 try{
  await popup.waitForURL(supportUrl,{timeout:10000});
  await popup.locator('h1').waitFor({state:'visible',timeout:6000});
  assert.equal(await popup.locator('h1').textContent(),'Intercepted payment destination');
  assert.equal(await popup.evaluate(()=>window.opener===null),true);
  assert.equal(page.url(),original,'Tool or studio route changed');
 }finally{await popup.close();}
}
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 let browser;
 try{
  browser=await engine.launch({headless:true});
  for(const width of [390,1280]){
   const context=await browser.newContext({viewport:{width,height:800},reducedMotion:'reduce'});
   let checkoutRequests=0;
   // Intercept the destination at the browser context, including the first popup
   // navigation. No real Razorpay page, payment request or credentials are used.
   await context.route('https://razorpay.me/**',async route=>{
    if(route.request().url()!==supportUrl){await route.abort();return;}
    checkoutRequests++;
    assert.ok(!route.request().headers().referer,'Checkout leaked referring URL');
    await route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><h1>Intercepted payment destination</h1>'});
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   for(const path of routes){
    const label=name+' '+width+'px '+path;
    try{
     errors.length=0;
     const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:25000});
     assert.equal(response?.status(),200);
     await page.locator('h1').first().waitFor({state:'visible',timeout:12000});
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
     assert.ok(overflow<=4,'Horizontal page overflow '+overflow+'px');
     const before=checkoutRequests;
     assert.ok(await page.locator(supportSelector).count()>=2,'Support controls missing');
     assert.equal(await page.locator(supportSelector+':visible').count(),1,'Expected one visible support control');
     await verifySupportNavigation(page,context,page.locator(supportSelector+':visible'));
     assert.equal(checkoutRequests,before+1,'Expected exactly one checkout navigation');
     if(path==='/'&&width===390){
      await page.locator('#menu-toggle').click();
      await verifySupportNavigation(page,context,page.locator('#mobile-menu '+supportSelector));
      assert.equal(checkoutRequests,before+2,'Mobile menu checkout navigation missing');
     }
     if(path==='/tools/word-counter/'){
      await page.locator('textarea[name="text"]').fill('Alpha beta gamma');
      await page.locator('#utility-run').click();
      await page.locator('#utility-result').waitFor({state:'visible',timeout:12000});
      assert.match(await page.locator('#utility-output').inputValue(),/3/);
     }
     assert.deepEqual(errors,[],'Browser page exceptions');
     results.push({name:label,passed:true});
    }catch(e){results.push({name:label,passed:false,error:String(e?.message||e).slice(0,360)});}
   }
   // All 143 published URLs are checked in Chromium without contacting production.
   if(name==='chromium'&&width===390){
    const routeErrors=[];
    page.on('pageerror',e=>routeErrors.push(e.message));
    for(const path of allTools){
     const label='catalog route '+path;
     try{
      routeErrors.length=0;
      const response=await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:15000});
      assert.equal(response?.status(),200);
      await page.locator('h1').first().waitFor({state:'visible',timeout:6000});
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=4,'Mobile viewport overflow '+overflow+'px');
      const support=page.locator(supportSelector+':visible');
      assert.equal(await support.count(),1,'Missing or duplicate visible support action');
      assert.equal(await support.getAttribute('target'),'_blank');
      assert.equal(await support.getAttribute('rel'),'noopener noreferrer');
      assert.deepEqual(routeErrors,[],'Browser module error');
      results.push({name:label,passed:true});
     }catch(e){results.push({name:label,passed:false,error:String(e?.message||e).slice(0,360)});}
    }
   }
   await context.close();
  }
 }catch(e){results.push({name:name+' launch',passed:false,error:String(e?.message||e).slice(0,360)});}
 finally{await browser?.close().catch(()=>{});}
}
const summary={total:results.length,passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,results};
const file=process.env.YORPHIVES_COMPAT_RESULTS||'cross-browser-results.json';
await mkdir(dirname(file),{recursive:true});
await writeFile(file,JSON.stringify(summary,null,2)+'\n');
console.log('CROSS_BROWSER_RESULTS '+JSON.stringify({total:summary.total,passed:summary.passed,failed:summary.failed}));
for(const item of results.filter(x=>!x.passed))console.error('FAIL '+item.name+': '+item.error);
if(summary.failed)process.exitCode=1;
