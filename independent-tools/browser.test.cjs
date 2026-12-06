const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium,firefox}=require('playwright');
const base='http://127.0.0.1:8765';
(async()=>{
 const {PDFDocument}=await import('./vendor/pdf-lib.mjs');
 const doc=await PDFDocument.create();doc.addPage([200,500]);doc.addPage([300,500]);
 const source=Buffer.from(await doc.save());
 for(const [name,engine] of [['Chromium',chromium],['Firefox',firefox]]){
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage({acceptDownloads:true,viewport:{width:390,height:844}});
   const violations=[],errors=[];
   page.on('request',r=>{if(!r.url().startsWith(base+'/')||r.method()!=='GET')violations.push(r.method()+' '+r.url());});
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'/');
   const input=Buffer.from(await page.evaluate(()=>{
     const c=document.createElement('canvas');c.width=320;c.height=240;const x=c.getContext('2d');
     const d=x.createImageData(320,240);
     for(let i=0;i<d.data.length;i+=4){const p=i/4;d.data[i]=(p*17)%256;d.data[i+1]=(p*31)%256;d.data[i+2]=Math.floor(p/320)%256;d.data[i+3]=255;}
     x.putImageData(d,0,0);return c.toDataURL('image/png').split(',')[1];
   }), 'base64');
   await page.locator('#image input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:input});
   await page.locator('#image select[name=format]').selectOption('image/jpeg');
   await page.locator('#image input[name=target]').fill('15');
   await page.locator('#image button[type=submit], #image button:not([type])').click();
   await page.locator('#image a.download').waitFor({state:'visible',timeout:120000});
   const status=await page.locator('#image [role=status]').textContent();
   assert.match(status,/Target reached/);
   const imageDownload=page.waitForEvent('download');
   await page.locator('#image a.download').click();
   const imageBytes=await readFile(await (await imageDownload).path());
   assert.ok(imageBytes.length<=15*1024);
   assert.equal(imageBytes[0],255);assert.equal(imageBytes[1],216);
   const decoded=await page.evaluate(async bytes=>{const a=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/jpeg'}));const result=[a.width,a.height];a.close();return result;},Array.from(imageBytes));
   assert.ok(decoded[0]>0&&decoded[0]<=320&&decoded[1]>0&&decoded[1]<=240);
   await page.locator('#pdf input[type=file]').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:source});
   await page.locator('#pdf select[name=operation]').selectOption('select');
   await page.locator('#pdf input[name=selection]').fill('2,1');
   await page.locator('#pdf button:not([type])').click();
   await page.locator('#pdf a.download').waitFor({state:'visible',timeout:120000});
   const pdfDownload=page.waitForEvent('download');
   await page.locator('#pdf a.download').click();
   const result=await PDFDocument.load(await readFile(await (await pdfDownload).path()));
   assert.deepEqual(result.getPages().map(p=>p.getWidth()),[300,200]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);
   console.log(name+': actual image conversion / target, actual PDF reorder, mobile-width layout and no network uploads verified');
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
