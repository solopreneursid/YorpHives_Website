const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]),name=process.argv[3];
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const headers={};for(const line of (await fs.readFile(path.join(root,'_headers'),'utf8')).split('\n'))if(/^\s+[\w-]+:/.test(line)){const i=line.indexOf(':');headers[line.slice(0,i).trim()]=line.slice(i+1).trim();}
 const server=http.createServer(async(req,res)=>{try{let f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(f!==root&&!f.startsWith(root+path.sep)){res.writeHead(403);return res.end();}let stat=await fs.stat(f).catch(()=>null);if(stat?.isDirectory()){f=path.join(f,'index.html');stat=await fs.stat(f).catch(()=>null);}if(!stat?.isFile()){res.writeHead(404);return res.end();}res.writeHead(200,{...headers,'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(await fs.readFile(f));}catch{res.writeHead(500);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 browser=await chromium.launch({headless:true});
 const paths=name==='toolkit'?['/','/tools/file-converter/','/tools/text-toolkit/','/neonsig/','/tools/sheet-cleaner/','/tools/qr-barcode-maker/','/tools/doc-generator/','/tools/pdf-toolkit/','/tools/image-tools/']:name==='bentopdf'?['/','/merge-pdf.html','/extract-pages.html','/compress-pdf.html']:name==='czqr'?['/','/reader.html']:['/'];
 for(const viewport of (name==='checksum'?[{width:1440,height:900},{width:390,height:844},{width:320,height:800}]:[{width:1440,height:900},{width:390,height:844}])){
 const page=await browser.newPage({viewport,serviceWorkers:'block'});const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));await page.route('**/*',r=>{const u=r.request().url();return u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:')?r.continue():r.abort()});
 for(const p of paths){const response=await page.goto(origin+p,{waitUntil:'domcontentloaded',timeout:30000});assert.ok(response?.ok(),p);await page.locator('[data-yh-shell]').waitFor({state:'visible',timeout:20000});assert.equal(await page.locator('[data-yh-shell]').count(),1);assert.ok(await page.locator('[data-yh-shell] img').evaluate(e=>e.complete&&e.naturalWidth>0));await page.waitForFunction(()=>document.title.endsWith(' | YorpHives'),{},{timeout:5000});assert.equal(await page.locator('[data-yh-shell] a').filter({hasText:'Free Tools'}).getAttribute('href'),'https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev/tools/');await page.waitForTimeout(1800);
 if(name==='doc-scanner'){assert.equal(await page.locator('#root > h1').innerText(),'Document Scanner');assert.ok(await page.locator('#root > p > button.primary').isVisible());}
 if(name==='czqr'){assert.ok(!/czqr/i.test(await page.locator('.hdr .badge').innerText()));assert.equal(await page.locator('.footer').evaluate(e=>getComputedStyle(e).position),'static');assert.ok(!await page.locator('.gh-fab').isVisible());}
 assert.ok((await page.title()).endsWith(' | YorpHives'));
 assert.equal(await page.locator('.yh-legal-footer').count(),1);
 if(name==='toolkit'&&p==='/'){assert.equal(await page.locator('.yh-index-card:visible').count(),8);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'Toolkit index overflow');assert.equal(await page.locator('.yh-legal-footer a[href="/yh-ui/legal.html"]:visible').count(),1);}
 assert.equal(await page.locator('[data-yh-shell] a').filter({hasText:'Source & licenses'}).count(),0);
 if(name==='bentopdf'){assert.equal(await page.locator('#footer-logo:visible,#footer-brand:visible,#footer-copyright:visible').count(),0);}
 if(name==='vert'){assert.equal(await page.locator('h2').filter({hasText:/VERT supports/i}).count(),0);assert.equal(await page.locator('footer:visible').filter({hasText:/©.*VERT/}).count(),0);}
 if(name==='squoosh'){
  assert.equal(await page.locator('img[alt="Squoosh"]:visible').count(),0);
  assert.equal(await page.locator('.yh-compressor-title:visible').count(),1);
  assert.equal(await page.locator('.yh-compressor-title').innerText(),'Advanced Image Compressor');
 }
 if(name==='checksum'){
  const tabs=page.locator('#tabbar .tab');
  assert.equal(await tabs.count(),5);
  for(const tab of await tabs.all()){
   const box=await tab.boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=viewport.width+1,'Checksum tab outside viewport');
   await tab.click();assert.ok((await tab.getAttribute('class')).split(/\s+/).includes('active'));
   assert.equal(await page.locator('.panel.active').count(),1);
   const layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('#panels .panel.active *,#tabbar *, .header *')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().right>innerWidth+3).slice(0,20).map(e=>({tag:e.tagName,id:e.id,classes:String(e.className),right:Math.round(e.getBoundingClientRect().right),text:e.innerText?.slice(0,80)}))}));
   const tabName=await tab.getAttribute('data-id');
   console.log('CHECKSUM PANEL LAYOUT',viewport.width,tabName,JSON.stringify(layout));
   assert.ok(layout.scrollWidth<=layout.width+3,'Checksum panel '+tabName+' overflows at '+viewport.width+': '+JSON.stringify(layout));
  }
 }
 assert.ok(await page.evaluate(()=>document.body.innerText.length>60));console.log('BRANDED STARTUP PASSED',name,p,viewport.width);}
 assert.deepEqual(errors,[]);await page.close();}
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
