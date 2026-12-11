// Browser-level assertions for the exact assembled Cloudflare candidate; use synthetic files only.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readFile,mkdtemp,rm,writeFile}=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {chromium,firefox,webkit,devices}=require('playwright');
const [, ,profile,manifestPath,reportPath]=process.argv;
const origin=process.env.YH_REHEARSAL_ORIGIN||'http://127.0.0.1:8769',prefix='/tools/workbench/';
assert.match(origin,/^https?:\/\/127\.0\.0\.1:8769$/,'Use only the local rehearsal host');
const suites={
 'chromium-desktop':[chromium,{viewport:{width:1440,height:900}}],
 'chromium-android':[chromium,devices['Pixel 7']],
 'firefox-desktop':[firefox,{viewport:{width:1440,height:900}}],
 'webkit-desktop':[webkit,{viewport:{width:1440,height:900}}],
 'webkit-iphone':[webkit,devices['iPhone 13']]
};
function tinyPdf(){
 const stream='BT /F1 18 Tf 30 90 Td (YorpHives QA 42) Tj ET\n'+' '.repeat(14000)+'\n';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 140] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let text='%PDF-1.4\n',offsets=[];
 for(const [i,v] of objects.entries()){offsets.push(text.length);text+=(i+1)+' 0 obj\n'+v+'\nendobj\n';}
 const xref=text.length;
 text+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+
  'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(text);
}
const input=(name,mimeType,buffer)=>({name,mimeType,buffer:Buffer.from(buffer)});
const summaryTests={
 'shopify-payout-auditor':/5 payout row/,
 'feed-change-auditor':/2 new and 1 resolved/,
 'chargeback-evidence-pack':/SAMPLE-1042.*nothing was submitted/,
 'shipping-bill-auditor':/5 of 7 invoice lines need review/,
 'stock-reorder-planner':/USD 99\.00.*USD 1\.00 remains/,
 'flooring-plan-to-quote':/11 whole boxes.*USD 1294\.50/
};
(async()=>{
 assert.ok(suites[profile],profile);
 const [engine,options]=suites[profile];
 const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 const entries=Object.keys(manifest.assets).filter(x=>x.startsWith(prefix.slice(1))&&x.endsWith('.html'));
 assert.equal(entries.length,85);
 const d=await mkdtemp(join(tmpdir(),'yh-cutover-tests-'));
 const report={profile,version:null,routes:0,results:[],physicalDevice:false,status:'running'};
 const browser=await engine.launch();
 report.version=browser.version();
 try{
  const context=await browser.newContext({...options,acceptDownloads:true,ignoreHTTPSErrors:origin.startsWith('https:')});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  const unexpected=[];
  context.on('request',r=>{
   const url=new URL(r.url());
   if(url.protocol==='blob:'&&url.origin===origin)return;
   if(r.method()!=='GET'||url.origin!==origin||!(url.pathname==='/tools/'||url.pathname.startsWith(prefix)))unexpected.push(r.method()+' '+r.url());
  });
  context.on('response',r=>{if(r.status()>=400)unexpected.push(r.status()+' '+r.url());});
  context.on('page',tab=>tab.on('pageerror',e=>unexpected.push(tab.url()+': '+e.message)));
  page.on('pageerror',e=>unexpected.push(page.url()+': '+e.message));
  let at='';
  async function show(path){
   at=path;const response=await page.goto(origin+path,{waitUntil:'load'});
   assert.ok(response?.ok()||response?.status()===304,path+' HTTP '+response?.status());
   await page.locator('main h1').first().waitFor({state:'visible'});
   assert.equal(await page.locator('[data-yh-site-footer]').count(),1,path);
   assert.equal(await page.locator('.yhb-preview').count(),0,path);
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ga-pop').trim()),'#79efd0',path+' styles must load');
   await page.evaluate(()=>document.fonts.ready.then(()=>null));
   const overflow=await page.evaluate(()=>Math.max(0,document.documentElement.scrollWidth - document.documentElement.clientWidth));
   assert.ok(overflow<=1,path+' overflows by '+overflow+' pixels');
   assert.deepEqual(unexpected,[],path);
  }
  const result=label=>{report.results.push(label);console.log(profile,label);};
  async function take(selector,atPage=page){
   const event=atPage.waitForEvent('download',{timeout:15000});
   await atPage.locator(selector).click();
   const item=await event;
   const bytes=await readFile(await item.path());
   assert.ok(bytes.length,'Empty download');return bytes;
  }
  await show('/tools/');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),'https://yorphives.com/tools/');
  assert.equal(await page.getByRole('link',{name:'Browse the original A–Z tool list'}).getAttribute('href'),'/tools/classic/');
  await page.locator('#ys-search').fill('shopify payout');
  await page.locator('[data-ft-result-list] a[href$="/shopify-payout-auditor/"]').waitFor();
  await page.locator('#ys-search').fill('');
  assert.equal(await page.locator('.ga-feature-card').count(),3);
  result('Public directory, search, classic link and responsive layout');
  // Start with the entire set of HTML entry points, not just the visible shortcuts.
  for(const name of entries){
   await show('/'+name.replace(/(^|\/)index\.html$/,'$1'));
   report.routes++;
  }
  result('All 85 workbench pages load without overflow or unexpected requests');
  await show(prefix+'tools/converter/');
  const sampleCsv=input('sample.csv','text/csv','Name,Value\nSample,123\n');
  await page.locator('#uc-input').setInputFiles(sampleCsv);
  await page.locator('.uc-row select').selectOption('json');
  await page.locator('#uc-run').click();
  await page.locator('.uc-row a[download]').waitFor();
  const csvOutput=JSON.parse((await take('.uc-row a[download]')).toString());
  assert.equal(csvOutput.length,1);
  assert.equal(csvOutput[0].Name,'Sample');
  assert.equal(String(csvOutput[0].Value),'123');
  result('CSV conversion and downloaded JSON data');
  await show(prefix+'engine-studio/pdf-compress/');
  const original=tinyPdf();
  await page.locator('#files').setInputFiles(input('sample.pdf','application/pdf',original));
  await page.locator('#mode').selectOption('lossless');
  await page.locator('#run').click();
  await page.locator('#result').waitFor();
  const compressed=await take('#download');
  assert.equal(compressed.subarray(0,5).toString(),'%PDF-');
  assert.ok(compressed.length<original.length);
  const pdf=join(d,'compressed.pdf');
  await writeFile(pdf,compressed);
  assert.match(execFileSync('pdftotext',[pdf,'-'],{encoding:'utf8'}),/YorpHives QA 42/);
  result('Lossless PDF compression and independent text verification');
  await show('/tools/');
  const json={id:'synthetic',total:123};
  await page.locator('#yp-input').setInputFiles(input('sample.json','application/json',JSON.stringify(json)));
  const popupEvent=context.waitForEvent('page',{timeout:15000});
  await page.getByRole('button',{name:'Format JSON',exact:true}).click();
  const popup=await popupEvent;
  await popup.getByRole('button',{name:'Remove sample.json',exact:true}).waitFor();
  await popup.locator('#run').click();
  await popup.locator('#download').waitFor();
  assert.deepEqual(JSON.parse((await take('#download',popup)).toString()),json);
  await popup.close();
  result('On-device file handoff and JSON download from the directory');
  await show(prefix+'tools/photo-workspace/');
  const photo=Buffer.from(await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=120;c.height=80;
   const ctx=c.getContext('2d');ctx.fillStyle='#287d74';ctx.fillRect(0,0,120,80);
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
   return [...new Uint8Array(await blob.arrayBuffer())];
  }));
  await page.locator('#st-input').setInputFiles(input('sample.png','image/png',photo));
  await page.locator('#st-save').click();
  await page.waitForFunction(()=>document.querySelector('#st-status').textContent.includes('Project saved'));
  await page.reload();await page.locator('#st-load').click();
  await page.locator('[name=rotation]').selectOption('90');
  await page.locator('#st-export').click();
  await page.locator('#st-download').waitFor();
  const rotated=await take('#st-download');
  assert.equal(rotated.subarray(1,4).toString(),'PNG');
  assert.deepEqual([rotated.readUInt32BE(16),rotated.readUInt32BE(20)],[80,120]);
  result('Local photo save, reopen, rotate and output geometry');
  for(const [slug,expected] of Object.entries(summaryTests)){
   await show(prefix+'commercial/'+slug+'/');
   await page.locator('#com-sample').click();
   await page.locator('#com-result').waitFor();
   assert.match(await page.locator('#com-summary').textContent(),expected,slug);
   const bytes=await take('#com-downloads a:first-child');
   assert.ok(bytes.length>40,slug);
  }
  result('Six business tools return expected sample values and nonempty files');
  await show(prefix+'tools/settings/');
  assert.match(await page.locator('main').textContent(),/Offline installation is not offered/);
  assert.equal(await page.locator('#yp-offline-enable,#yp-install').count(),0);
  assert.deepEqual(await page.evaluate(async()=>navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope) : []),[]);
  await page.locator('#yp-delete-projects').click();
  await page.waitForFunction(()=>/deleted/i.test(document.querySelector('#yp-project-status').textContent));
  assert.deepEqual(unexpected,[],at);
  result('No remote file requests or service worker; saved project removal');
  report.status='passed';
 }catch(e){report.status='failed';report.error=String(e.stack||e);throw e;}
 finally{
  await browser.close();await rm(d,{recursive:true,force:true});
  await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
