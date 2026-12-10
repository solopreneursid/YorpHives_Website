const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const origin=process.env.YH_COEXIST_ORIGIN||'http://127.0.0.1:8769',scope='/free-tools-next/',base=origin+scope;
const digest=x=>createHash('sha256').update(x).digest('hex');
(async()=>{
 const [legacy,review]=await Promise.all([
  fetch(origin+'/.well-known/yorphives-release.json').then(r=>r.json()),
  fetch(base+'release-manifest.json').then(r=>r.json())
 ]);
 assert.equal(legacy.sourceSha,review.brandSource);
 assert.equal(Object.keys(legacy.assets).length,474);
 assert.equal(review.namespace,scope);
 assert.equal(review.productionApproved,false);
 for(const [path,key] of [['/','index.html'],['/tools/','tools/index.html'],['/tools/json-formatter/','tools/json-formatter/index.html'],['/tools/directory-next.css','tools/directory-next.css']]){
  const r=await fetch(origin+path);assert.ok(r.ok,path);
  assert.equal(digest(Buffer.from(await r.arrayBuffer())),legacy.assets[key],path);
 }
 const redirect=await fetch(origin+'/free-tools/',{redirect:'manual'});
 assert.equal(redirect.status,302,'Existing short link remains live');
 assert.equal(new URL(redirect.headers.get('location'),origin).pathname,'/tools/');
 assert.equal((await fetch(origin+'/commercial/')).status,404,'Candidate does not take a root path');
 for(const target of review.routes){
  const r=await fetch(origin+target);assert.ok(r.ok,target);
  const html=await r.text();assert.match(html,/data-yh-site-brand/,target);assert.match(html,/data-yh-site-footer/,target);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/,target);
 }
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 const context=await browser.newContext({viewport:{width:1440,height:1040},acceptDownloads:true});
 const page=await context.newPage(),failure=[],leaks=[];
 try{
  await page.goto(origin+'/tools/');
  await page.evaluate(()=>{
   localStorage.setItem('yorphives-studio-saved-v1','["tools/old-test-sentinel/"]');
   localStorage.setItem('yorphives-recent-tools-v1','["old-test-sentinel"]');
   localStorage.setItem('yh-local-tool-counts-v1','{"old":1}');
  });
  if(process.env.YH_COMPARE_SHOTS)await page.screenshot({path:process.env.YH_COMPARE_SHOTS+'/01-live-directory.png'});
  context.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('blob:'))||r.method()!=='GET')leaks.push(r.method()+' '+r.url());});
  context.on('response',r=>{if(r.status()>=400)failure.push(r.status()+' '+r.url());});
  page.on('pageerror',e=>failure.push(e.message));
  await page.goto(base);
  assert.equal(await page.locator('h1').textContent(),'One less thingto figure out.');
  assert.equal(await page.locator('.yhb-brand img').first().getAttribute('src'),scope+'tools/brand-icon.webp');
  assert.equal(await page.locator('.yhb-nav a[aria-current="page"]').getAttribute('href'),scope+'tools/');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(245, 244, 237)');
  assert.equal(await page.locator('#ft-directory-title em').count(),1);
  if(process.env.YH_COMPARE_SHOTS)await page.screenshot({path:process.env.YH_COMPARE_SHOTS+'/02-branded-preview.png'});
  await page.locator('#ys-search').fill('shopify payout');
  await page.locator('[data-ft-result-list] a[href="'+scope+'commercial/shopify-payout-auditor/"]').waitFor();
  await page.locator('#ys-search').fill('');
  await page.locator('#yp-input').setInputFiles({name:'compatibility-check.json',mimeType:'application/json',buffer:Buffer.from('{"value":6,"name":"preview"}')});
  const [tool]=await Promise.all([context.waitForEvent('page'),page.getByRole('button',{name:'Format JSON',exact:true}).click()]);
  tool.on('pageerror',e=>failure.push(e.message));
  await tool.waitForURL(base+'tools/json-format/');
  await tool.waitForFunction(()=>document.querySelector('#files')?.files?.[0]?.name==='compatibility-check.json');
  assert.equal(await tool.evaluate(()=>window.opener),null);
  await tool.locator('#run').click();
  await tool.locator('#download').waitFor();
  const d=tool.waitForEvent('download');await tool.locator('#download').click();
  const parts=[];for await(const c of await(await d).createReadStream())parts.push(c);
  assert.deepEqual(JSON.parse(Buffer.concat(parts).toString()),{name:'preview',value:6});
  const back=tool.locator('#back');if(await back.count()){
   await back.click();await tool.waitForURL(base+'tools/');
  }
  await tool.close();
  await page.goto(base+'tools/settings/');
  await page.locator('#yp-history').check();
  await page.locator('#yp-clear-history').click();
  await page.locator('#yp-metrics-opt').check();await page.locator('#yp-metrics-opt').uncheck();
  assert.deepEqual(await page.evaluate(()=>[
   localStorage.getItem('yorphives-studio-saved-v1'),localStorage.getItem('yorphives-recent-tools-v1'),localStorage.getItem('yh-local-tool-counts-v1')
  ]),['["tools/old-test-sentinel/"]','["old-test-sentinel"]','{"old":1}']);
  const app=await page.request.get(base+'app.webmanifest');assert.equal((await app.json()).scope,scope);
  assert.ok((await page.request.get(base+'offline-sw.js')).ok());
  for(const path of ['', 'commercial/shopify-payout-auditor/','engine-studio/pdf-compress/','tools/json-format/']){
   await page.setViewportSize({width:320,height:850});await page.goto(base+path);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320,path);
   await page.locator('.yhb-mobile summary').click();
   await page.locator('.yhb-mobile nav a[aria-current="page"]').waitFor();
  }
  assert.deepEqual(leaks,[]);assert.deepEqual(failure,[]);
  console.log('Verified',review.routes.length,'branded candidate pages, original route bytes and redirect, 320px shell, isolated storage and an actual namespaced JSON download.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
