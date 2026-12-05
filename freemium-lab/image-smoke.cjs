const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
(async()=>{
 const site=path.resolve(process.argv[2]), evidence=process.argv[3];
 const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory',site],{stdio:'ignore'});
 let browser;const report={status:'failed',blockedRequests:[],pageErrors:[]};
 try{
  for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:8765/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
  browser=await chromium.launch({headless:true});
  const ctx=await browser.newContext({acceptDownloads:true,serviceWorkers:'block',viewport:{width:390,height:844}});
  await ctx.route('**/*',route=>{const req=route.request();const u=new URL(req.url());if(u.origin==='http://127.0.0.1:8765'&&!u.pathname.startsWith('/api/')&&['GET','HEAD'].includes(req.method()))return route.continue();report.blockedRequests.push({origin:u.origin,path:u.pathname,method:req.method()});return route.abort();});
  const page=await ctx.newPage();page.on('pageerror',e=>report.pageErrors.push(String(e)));
  await page.goto('http://127.0.0.1:8765/tools/image-compress.html');
  const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');const p=x.createImageData(640,480);let s=123;for(let i=0;i<p.data.length;i+=4){s=(Math.imul(s,1664525)+1013904223)>>>0;p.data[i]=s>>>24;p.data[i+1]=s>>>16;p.data[i+2]=s>>>8;p.data[i+3]=255;}x.putImageData(p,0,0);return c.toDataURL('image/jpeg',0.98).split(',')[1];});
  const input=Buffer.from(jpeg,'base64');await page.locator('#fileInput').setInputFiles({name:'synthetic.jpg',mimeType:'image/jpeg',buffer:input});
  await page.locator('#qualitySlider').evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.locator('#convertBtn').click();
  await page.locator('#downloadZone').waitFor({state:'visible',timeout:60000});
  const downloadPromise=page.waitForEvent('download');await page.locator('.btn-download-single').first().click();const download=await downloadPromise;
  const result=fs.readFileSync(await download.path());assert.ok(result.length>100);assert.ok(result.length<input.length,'No size reduction');
  const decoded=await page.evaluate(async data=>{const img=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/jpeg'}));return {width:img.width,height:img.height};},result.toString('base64'));
  assert.deepEqual(decoded,{width:640,height:480});assert.deepEqual(report.pageErrors,[]);
  report.status='passed';report.inputBytes=input.length;report.outputBytes=result.length;report.dimensions=decoded;report.note='Synthetic JPEG compression only; external requests blocked, not a competitor benchmark.';
 }catch(e){report.error=String(e);process.exitCode=1;}finally{if(browser)await browser.close();server.kill();fs.writeFileSync(evidence,JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
})();
