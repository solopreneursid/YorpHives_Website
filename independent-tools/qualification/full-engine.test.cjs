const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFile,writeFile}=require('node:fs/promises');
const base='http://127.0.0.1:8770/';
(async()=>{
 const {PDFDocument}=await import('../vendor/pdf-lib.mjs');
 const browser=await chromium.launch({headless:true}),results=[],bad=[];
 try{
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844}});
  context.on('request',r=>{if(r.method()!=='GET'||!(r.url().startsWith(base)||r.url().startsWith('blob:'+new URL(base).origin+'/')||r.url().startsWith('data:')))bad.push(r.method()+' '+r.url());});
  const page=await context.newPage();await page.goto(base);
  assert.equal(await page.locator('.ys-card').count(),34);assert.equal(await page.locator('.ys-group').count(),7);
  const m=await (await context.request.get(base+'studio-manifest.json')).json();assert.equal(m.originalOperationCount,63);assert.equal(m.availableEngines.length,69);assert.equal(m.internalQualification,true);
  const qualification=await (await context.request.get(base+'qualification/qualification-manifest.json')).json();
  assert.equal(qualification.sourceBuiltScanner.dynamicExecution,0);
  assert.equal(qualification.packages.some(p=>p.name==='@techstark/opencv-js'),false);
  const routes=m.routes.flatMap(r=>r.actions).filter(a=>a.qualification);assert.equal(routes.length,10);
  assert.equal(await page.locator('.ys-unavailable').count(),0);
  const img=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=220;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,800,220);x.fillStyle='#000';x.font='56px sans-serif';x.fillText('YORPHIVES TEST 123',20,110);return c.toDataURL('image/png').split(',')[1];}),'base64');
  const scanner=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#303030';x.fillRect(0,0,640,480);x.fillStyle='#fff';x.beginPath();x.moveTo(90,70);x.lineTo(550,100);x.lineTo(520,410);x.lineTo(120,390);x.closePath();x.fill();return c.toDataURL('image/png').split(',')[1];}),'base64');
  const ai=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=320;const x=c.getContext('2d');x.fillStyle='#eee';x.fillRect(0,0,320,320);x.fillStyle='#e93737';x.beginPath();x.ellipse(160,160,66,100,0,0,Math.PI*2);x.fill();return c.toDataURL('image/png').split(',')[1];}),'base64');
  const pdf=await PDFDocument.create();pdf.addPage([800,220]).drawText('YORPHIVES DIGITAL 456',{x:20,y:110,size:30});const digital=Buffer.from(await pdf.save());
  const scan=await PDFDocument.create();scan.addPage([800,220]).drawImage(await scan.embedPng(img),{x:0,y:0,width:800,height:220});const scanned=Buffer.from(await scan.save());
  const pfile=b=>({name:'fixture.pdf',mimeType:'application/pdf',buffer:b}),ifile=b=>({name:'fixture.png',mimeType:'image/png',buffer:b});
  const heic={name:'fixture.heic',mimeType:'image/heic',buffer:await readFile(process.env.HEIC_FIXTURE)};
  const cases={
   'pdf-compressor':[pfile(scanned),{},'pdf'],
   'pdf-to-images':[pfile(digital),{},'zip'],
   'pdf-to-text':[pfile(digital),{},'text'],
   'document-scanner':[ifile(scanner),{mode:'gray',corners:'14,15 86,21 81,85 19,81'},'png'],
   'scanned-pdf-to-searchable-pdf':[pfile(scanned),{},'pdf'],
   'pdf-redaction':[pfile(digital),{areas:'[{"page":1,"x":0,"y":0,"w":1,"h":1}]'},'pdf'],
   'pdf-compare':[pfile(digital),{},'zip'],
   'heic-to-jpg':[heic,{},'jpeg'],
   'image-ocr':[ifile(img),{},'text'],
   'ai-background-remover':[ifile(ai),{mode:'general'},'png']
  };
  for(const route of routes){
   const [file,settings,type]=cases[route.id];assert.ok(file,'Missing route fixture');
   const p=await context.newPage();const diagnostics=[];p.on('pageerror',e=>diagnostics.push(e.message));p.on('console',m=>{if(m.type()==='error')diagnostics.push(m.text().slice(0,500));});try{
    await p.goto(base);const link=p.locator('[data-engine="'+route.id+'"]');assert.equal(await link.count(),1);
    const dialog=link.locator('xpath=ancestor::dialog');if(await dialog.count()&&!(await dialog.evaluate(e=>e.open)))await link.locator('xpath=ancestor::article').locator('[data-ys-open]').click();
    await link.click();await p.waitForURL(base+'qualification/'+route.id+'.html');
    const form=p.locator('form');assert.equal(await form.count(),1);
    await form.locator('[name=file]').setInputFiles(file);if(route.id==='pdf-compare')await form.locator('[name=second]').setInputFiles(file);
    for(const [key,value] of Object.entries(settings)){const e=form.locator('[name='+key+']');if(await e.evaluate(x=>x.tagName==='SELECT'))await e.selectOption(value);else await e.fill(value);}
    if(route.id==='document-scanner'){
     await form.getByRole('button',{name:'Adjust corners manually'}).waitFor({state:'visible'});
     await form.getByRole('button',{name:'Adjust corners manually'}).click();
     assert.match(await form.locator('[name=corners]').inputValue(),/8,8/);
     await form.locator('[name=corners]').fill(settings.corners);
    }
    if(route.id==='pdf-redaction'){
     await form.locator('.ws-source canvas').waitFor({state:'visible',timeout:30000});
     await form.getByRole('button',{name:'Clear all rectangles'}).click();
     const c=form.locator('.ws-source canvas');await c.scrollIntoViewIfNeeded();const b=await c.boundingBox();await p.mouse.move(b.x+b.width*.05,b.y+b.height*.05);await p.mouse.down();await p.mouse.move(b.x+b.width*.95,b.y+b.height*.95,{steps:5});await p.mouse.up();
     const a=JSON.parse(await form.locator('[name=areas]').inputValue());assert.equal(a.length,1);assert.equal(a[0].page,1);assert.ok(a[0].w>.8&&a[0].h>.8);
     await form.locator('[name=areas]').fill(settings.areas);
    }
    await form.locator('button:not([type])').click();
    try{await p.waitForFunction(()=>{const f=document.querySelector('form');return !f.querySelector('a.download').hidden||f.querySelector('[role=status]').dataset.state==='error';},{},{timeout:150000});if(await form.locator('a.download').isHidden())throw Error('Processing failed');}catch(e){throw Error(route.id+': '+await form.locator('[role=status]').textContent()+' | '+diagnostics.slice(-3).join(' | '));}
    const download=p.waitForEvent('download');await form.locator('a.download').click();const b=await readFile(await (await download).path());assert.ok(b.length>0);
    if(type==='pdf'){assert.equal((await PDFDocument.load(b)).getPageCount(),1);if(route.id==='pdf-compressor')assert.ok(b.length<=scanned.length);}
    if(type==='zip')assert.equal(b.subarray(0,2).toString(),'PK');
    if(type==='png')assert.equal(b.subarray(1,4).toString(),'PNG');
    if(route.id==='document-scanner'){
     const valid=b=>{assert.ok(b.readUInt32BE(16)>350&&b.readUInt32BE(16)<520);assert.ok(b.readUInt32BE(20)>260&&b.readUInt32BE(20)<380);};
     valid(b);
     await form.locator('[name=corners]').fill('');
     await form.locator('[name=mode]').selectOption('bw');
     await form.locator('button:not([type])').click();
     await p.waitForFunction(()=>{const f=document.querySelector('form');return !f.querySelector('a.download').hidden||f.querySelector('[role=status]').dataset.state==='error';},{},{timeout:150000});
     assert.equal(await form.locator('a.download').isVisible(),true,await form.locator('[role=status]').textContent());
     const second=p.waitForEvent('download');await form.locator('a.download').click();valid(await readFile(await (await second).path()));
     console.log('Integrated scanner manual and automatic detection passed');
    }
    if(type==='jpeg')assert.deepEqual([...b.subarray(0,2)],[255,216]);
    if(type==='text')assert.match(b.toString(),/YORPHIVES/i);
    results.push({operation:route.id,bytes:b.length,type,status:'passed'});console.log('FULL ENGINE ROUTE PASSED',route.id,b.length);
   }catch(e){results.push({operation:route.id,status:'failed',reason:String(e?.message||e)});console.error('FULL ENGINE ROUTE FAILED',route.id,String(e?.message||e));}finally{await p.close();}
  }
  assert.deepEqual(bad,[]);assert.equal(results.length,10);
  await writeFile(process.env.FULL_ENGINE_REPORT,JSON.stringify({localOnly:true,releaseApproved:false,results},null,2));
  const failed=results.filter(r=>r.status!=='passed');if(failed.length)throw Error(failed.length+' advanced route(s) failed; see individual results.');
  console.log('ALL TEN ADVANCED STUDIO ROUTES PASSED');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
