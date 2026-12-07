const assert=require('node:assert/strict');
const {readFile,writeFile}=require('node:fs/promises');
const {chromium,firefox,webkit,devices}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
(async()=>{
 const {PDFDocument}=await import('../vendor/pdf-lib.mjs');
 const a=await PDFDocument.create();a.addPage([200,500]);a.addPage([300,500]);const pdf=Buffer.from(await a.save());
 const evidence=[];
 for(const [name,engine,options] of [['Android Chromium',chromium,devices['Pixel 7']],['mobile WebKit',webkit,devices['iPhone 13']],['Firefox narrow viewport',firefox,{viewport:{width:390,height:844},hasTouch:true}]]){
  const browser=await engine.launch({headless:true});
  try{
   const context=await browser.newContext({...options,acceptDownloads:true});
   const page=await context.newPage(),violations=[],errors=[];
   context.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('blob:'+new URL(base).origin+'/'))||r.method()!=='GET')violations.push(r.method()+' '+r.url());});
   page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto(base);assert.ok(response.ok());
   assert.match(response.headers()['content-security-policy']||'',/default-src 'none'/);
   assert.match(response.headers()['x-robots-tag']||'',/noindex/);
   const policy=await (await context.request.get(base+'commercial-policy.json')).json();assert.equal(policy.checkoutEnabled,false);assert.equal(policy.adsEnabled,false);assert.equal(policy.indexingEnabled,false);
   const manifest=await (await context.request.get(base+'release-manifest.json')).json();assert.equal(manifest.toolCount,59);if(process.env.EXPECTED_REVISION)assert.equal(manifest.revision,process.env.EXPECTED_REVISION);
   await page.locator('.ys-card').first().waitFor();
   assert.equal(await page.locator('.ys-card').count(),34);
   assert.equal(await page.locator('.ys-group').count(),7);
   assert.equal(manifest.studioCardCount,34);
   const studio=await (await context.request.get(base+'studio-manifest.json')).json();
   assert.equal(studio.sourceRevision,'2680e59fa93e70fb22c8633413a9970ee258bb87');
   assert.equal(studio.availableEngines.length,59);
   const ids=await page.locator('[data-engine]').evaluateAll(cards=>[...new Set(cards.map(c=>c.dataset.engine))]);assert.equal(ids.length,59);
   assert.deepEqual([...ids].sort(),studio.availableEngines);
   assert.ok(await page.locator('.ys-unavailable').count()>0);
   assert.equal(await page.locator('.ys-unavailable a').count(),0);
   for(const id of ids){const r=await context.request.get(base+'tools/'+id+'/');assert.ok(r.ok());assert.match(await r.text(),/noindex,nofollow/);}
   const robots=await context.request.get(base+'robots.txt');assert.match(await robots.text(),/Disallow: \//);
   await page.locator('#ys-search').fill('rotate PDF');assert.equal(await page.locator('#ys-organize-pdf').isVisible(),true);assert.equal(await page.locator('#ys-certificate-maker').isVisible(),false);
   await page.locator('#ys-search').fill('');
   await page.locator('[data-ys-filter=pdf]').click();assert.equal(await page.locator('.ys-card:visible').count(),10);await page.locator('[data-ys-filter=all]').click();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   const card=page.locator('#ys-organize-pdf'),neighbor=page.locator('#ys-convert-pdf');
   const before=await Promise.all([card.boundingBox(),neighbor.boundingBox()]);
   await card.locator('[data-ys-open]').click();await card.locator('dialog').waitFor({state:'visible'});
   const after=await Promise.all([card.boundingBox(),neighbor.boundingBox()]);
   for(let i=0;i<before.length;i++)for(const delta of [after[i].width-before[i].width,after[i].height-before[i].height,(after[i].y-after[0].y)-(before[i].y-before[0].y),(after[i].x-after[0].x)-(before[i].x-before[0].x)])assert.ok(Math.abs(delta)<.25,'Opening a card must not reflow grid: '+delta+' px');
   if(name==='Android Chromium'){
    const desktop=await browser.newContext({viewport:{width:1600,height:900}});try{const p=await desktop.newPage();await p.goto(base);const grid=p.locator('.ys-card');const geometry=()=>grid.evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height];}));const initial=await geometry();
    for(const id of ['organize-pdf','compress-pdf']){await p.locator('#ys-'+id+' [data-ys-open]').click();await p.locator('#ys-'+id+' dialog').waitFor({state:'visible'});const current=await geometry();assert.equal(current.length,34);for(let i=0;i<current.length;i++)for(let j=0;j<4;j++)assert.ok(Math.abs(current[i][j]-initial[i][j])<.25,'Desktop grid shifted');await p.locator('#ys-'+id+' [data-ys-close]').click();}
    console.log('Desktop 34-card modal geometry passed');
    }finally{await desktop.close();}
   }
   await page.keyboard.press('Escape');await card.locator('dialog').waitFor({state:'hidden'});
   await card.locator('[data-ys-open]').click();await card.locator('[data-ys-close]').click();await card.locator('dialog').waitFor({state:'hidden'});
   async function openTool(name){
    const action=studio.routes.flatMap(r=>r.actions).find(a=>a.available&&a.label===name);assert.ok(action,'Missing engine: '+name);
    const link=page.locator('[data-engine="'+action.id+'"]').first();
    const dialog=link.locator('xpath=ancestor::dialog');if(await dialog.count()&&!(await dialog.evaluate(e=>e.open)))await link.locator('xpath=ancestor::article').locator('[data-ys-open]').click();
    await link.click();
    await page.locator('#workspace').waitFor({state:'visible'});assert.equal(await page.locator('#tool-title').textContent(),name);
   }
   async function run(name,files,settings={}){
    await openTool(name);
    if(files!==null)await page.locator('#files').setInputFiles(files);
    for(const [key,val] of Object.entries(settings)){const f=page.locator('[name='+key+']');if(await f.evaluate(e=>e.tagName==='SELECT'))await f.selectOption(val);else await f.fill(val);}
    await page.waitForFunction(()=>document.getElementById('tool-form').dataset.previewBusy!=='true'&&!document.getElementById('run').disabled);
    await page.locator('#run').click();
    try{await page.locator('#download').waitFor({state:'visible',timeout:45000});}catch(e){const details=await page.evaluate(()=>({status:document.getElementById('status').textContent,files:document.getElementById('files').files.length,previewBusy:document.getElementById('tool-form').dataset.previewBusy,valid:document.getElementById('tool-form').checkValidity(),runDisabled:document.getElementById('run').disabled,active:document.activeElement?.id}));throw Error(name+': '+JSON.stringify(details),{cause:e});}
    const dl=page.waitForEvent('download');await page.locator('#download').click();const d=await dl;
    const bytes=await readFile(await d.path());assert.ok(bytes.length>0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.locator('#back').click();await page.waitForURL(base+'tools/');await page.locator('.ys-card').first().waitFor();return bytes;
   }
   const image=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,320,240);x.fillStyle='black';x.font='28px sans-serif';x.fillText('YORPHIVES',20,100);return c.toDataURL('image/png').split(',')[1];}),'base64');
   const p={name:'sample.pdf',mimeType:'application/pdf',buffer:pdf};
   const im={name:'sample.png',mimeType:'image/png',buffer:image};
   const csv={name:'data.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Value\nReference,123\n=1+1,Text')};
   const text={name:'note.txt',mimeType:'text/plain',buffer:Buffer.from('YORPHIVES CONTENT EXPORT')};
   await openTool('Crop image');
   await page.locator('#files').setInputFiles(im);
   const source=page.locator('.ws-source canvas');await source.waitFor({state:'visible'});
   assert.match(await page.locator('.ws-file-row').textContent(),/sample\.png/);
   await source.scrollIntoViewIfNeeded();const box=await source.boundingBox();await page.mouse.move(box.x+box.width*.25,box.y+box.height*.25);await page.mouse.down();await page.mouse.move(box.x+box.width*.75,box.y+box.height*.75,{steps:4});await page.mouse.up();
   assert.ok(Math.abs(Number(await page.locator('[name=w]').inputValue())-50)<=3);
   await page.locator('#run').click();await page.locator('#download').waitFor({state:'visible'});await page.locator('.ws-result canvas').waitFor({state:'visible'});
   assert.match(await page.locator('.ws-result').textContent(),/Output/);
   const cropDownload=page.waitForEvent('download');await page.locator('#download').click();const cropBytes=await readFile(await (await cropDownload).path());assert.ok(Math.abs(cropBytes.readUInt32BE(16)-160)<=10);
   await page.getByRole('button',{name:'Remove sample.png',exact:true}).click();assert.equal(await page.locator('#files').evaluate(e=>e.files.length),0);assert.equal(await page.locator('#download').isHidden(),true);
   await page.locator('#back').click();await page.waitForURL(base+'tools/');
   await openTool('Extract or reorder PDF');await page.locator('#files').setInputFiles(p);
   await page.locator('[data-page="2"]').click();await page.locator('[data-page="1"]').click();assert.equal(await page.locator('[name=selection]').inputValue(),'2,1');
   await page.locator('#run').click();await page.locator('#download').waitFor({state:'visible'});const orderedDownload=page.waitForEvent('download');await page.locator('#download').click();assert.deepEqual((await PDFDocument.load(await readFile(await (await orderedDownload).path()))).getPages().map(x=>x.getWidth()),[300,200]);
   await page.locator('#back').click();await page.waitForURL(base+'tools/');
   await openTool('Fill PDF forms');const testForm=await PDFDocument.create();const pageOne=testForm.addPage([400,400]);const visualCustomerField=testForm.getForm().createTextField('Customer');visualCustomerField.addToPage(pageOne,{x:20,y:20,width:150,height:25});
   await page.locator('#files').setInputFiles({name:'form.pdf',mimeType:'application/pdf',buffer:Buffer.from(await testForm.save())});
   await page.locator('.ws-pdf-fields input').fill('Visual form entry');await page.locator('.ws-pdf-fields input').press('Tab');assert.deepEqual(JSON.parse(await page.locator('[name=values]').inputValue()),{Customer:'Visual form entry'});
   await page.locator('#run').click();await page.locator('#download').waitFor({state:'visible'});const fieldDownload=page.waitForEvent('download');await page.locator('#download').click();assert.equal((await PDFDocument.load(await readFile(await (await fieldDownload).path()))).getForm().getTextField('Customer').getText(),'Visual form entry');
   await page.locator('#back').click();await page.waitForURL(base+'tools/');
   console.log('Workspace visual crop, result preview, file removal, page ordering and interactive PDF form controls passed',name);
   const compressed=await run('Compress image',im,{format:'image/jpeg',target:'15'});assert.ok(compressed.length<=15*1024);assert.equal(compressed[0],255);
   const merged=await run('Merge PDFs',[p,p]);assert.equal((await PDFDocument.load(merged)).getPageCount(),4);
   const selected=await run('Extract or reorder PDF',p,{selection:'2,1'});assert.deepEqual((await PDFDocument.load(selected)).getPages().map(x=>x.getWidth()),[300,200]);
   const rotated=await run('Rotate PDF',p,{selection:'1',rotation:'90'});assert.equal((await PDFDocument.load(rotated)).getPage(0).getRotation().angle,90);
   const optimized=await run('Optimize PDF',p);assert.ok(optimized.length<=pdf.length);
   for(const n of ['PDF page numbers','PDF watermark','Clear common PDF metadata'])assert.equal((await PDFDocument.load(await run(n,p,n==='PDF watermark'?{text:'REVIEW'}:{}))).getPageCount(),2);
   const converted=await run('CSV to JSON',csv);assert.equal(JSON.parse(converted.toString())[0].Name,'Reference');
   const nested=await run('JSON to CSV',{name:'nested.json',mimeType:'application/json',buffer:Buffer.from('[{"a":{"b":"=1+1"},"list":[2]}]')});assert.equal(nested.toString(),"a.b,list[0]\r\n'=1+1,2");
   const formatted=await run('Format JSON',{name:'data.json',mimeType:'application/json',buffer:Buffer.from('{"z":2,"__proto__":{"a":1},"a":3}')});assert.equal(JSON.parse(formatted.toString()).__proto__.a,1);assert.ok(formatted.toString().indexOf('"a"')<formatted.toString().indexOf('"z"'));
   const decodedUrl=await run('Decode URL text',{name:'url.txt',mimeType:'text/plain',buffer:Buffer.from('a%20b%2B+c')});assert.equal(decodedUrl.toString(),'a b+ c');
   const smart=await run('Quality-aware image compression',im,{format:'image/jpeg'});assert.equal(smart[0],255);
   const xlsx=await run('CSV to Excel',csv);assert.equal(xlsx.subarray(0,2).toString(),'PK');
   const docx=await run('Text to Word',text);assert.equal(docx.subarray(0,2).toString(),'PK');
   const docOut=await run('Word text to PDF',{name:'note.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docx});
   const sheetOut=await run('Excel cells to PDF',{name:'sheet.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx});
   for(const b of [docOut,sheetOut])assert.ok((await PDFDocument.load(b)).getPageCount()>0);
   const h=await run('File SHA-256',{name:'abc.txt',mimeType:'text/plain',buffer:Buffer.from('abc')});assert.equal(h.toString().trim(),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
   const zip=await run('Create ZIP',text);const inspected=await run('Inspect ZIP',{name:'archive.zip',mimeType:'application/zip',buffer:zip});assert.equal(JSON.parse(inspected.toString()).entries[0].name,'note.txt');
   const videoSupported=await page.evaluate(async()=>typeof VideoEncoder==='function'&&(await VideoEncoder.isConfigSupported({codec:'vp8',width:320,height:240,bitrate:600000,framerate:10})).supported);
   if(videoSupported){const video=await run('Image to VP8 video',im,{seconds:'1'});assert.equal(video.subarray(0,4).toString(),'DKIF');}
   else{await openTool('Image to VP8 video');await page.locator('#files').setInputFiles(im);await page.locator('#run').click();await page.waitForFunction(()=>/unavailable|not support|Could not start/i.test(document.querySelector('#status').textContent));await page.locator('#back').click();await page.waitForURL(base+'tools/');await page.locator('.ys-card').first().waitFor();}
   const c=await run('Convert image',im,{format:'image/png',maxEdge:'160'});assert.equal(c.subarray(1,4).toString(),'PNG');assert.equal(c.readUInt32BE(16),160);assert.equal(c.readUInt32BE(20),120);
   const removed=await run('Delete PDF pages',p,{selection:'1'});assert.deepEqual((await PDFDocument.load(removed)).getPages().map(x=>x.getWidth()),[300]);
   assert.equal(JSON.parse((await run('Count PDF pages',p)).toString()).pages,2);
   const formDoc=await PDFDocument.create();const fp=formDoc.addPage([400,400]);const tf=formDoc.getForm().createTextField('name');tf.setText('YORPHIVES');tf.addToPage(fp,{x:40,y:40,width:200,height:40});const formFile={name:'form.pdf',mimeType:'application/pdf',buffer:Buffer.from(await formDoc.save())};
   const flat=await run('Flatten PDF forms',formFile);assert.equal((await PDFDocument.load(flat)).getForm().getFields().length,0);
   const imgPdf=await run('Images to PDF',[im,im]);assert.equal((await PDFDocument.load(imgPdf)).getPageCount(),2);
   const imgZip=await run('Batch image conversion',[im,im],{format:'image/png',maxEdge:'160'});assert.equal(imgZip.subarray(0,2).toString(),'PK');
   const renamed=await run('Rename files in batch',[text,{...text,name:'copy.txt'}],{prefix:'review'});assert.equal(renamed.subarray(0,2).toString(),'PK');
   const archiveContents=await run('Inspect ZIP',{name:'renamed.zip',mimeType:'application/zip',buffer:renamed});assert.deepEqual(JSON.parse(archiveContents.toString()).entries.map(x=>x.name),['review-01.txt','review-02.txt']);
   const dup=await run('Find duplicate files',[text,{...text,name:'copy.txt'}]);assert.match(dup.toString(),/Identical content groups: 1/);
   assert.match((await run('Inspect file format',p)).toString(),/PDF document/);
   const replaced=await run('Batch text replacement',[text],{find:'YORPHIVES',replacement:'REVIEW'});assert.equal(replaced.subarray(0,2).toString(),'PK');
   const cleaned=await run('Clean CSV',{name:'clean.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Value\n A ,1\nA,1\n,\n=1+1,x')});assert.equal(cleaned.toString(),"Name,Value\r\nA,1\r\n'=1+1,x\r\n");
   const columns=await run('Extract CSV columns',csv,{selection:'2'});assert.match(columns.toString(),/^Value\r\n123/);
   const counts=await run('Count words and characters',text);assert.equal(JSON.parse(counts.toString()).words,3);
   const lower=await run('Convert text case',text,{caseMode:'lower'});assert.equal(lower.toString(),'yorphives content export');
   const textResult=await run('Find and replace text',text,{find:'YORPHIVES',replacement:'REVIEW'});assert.equal(textResult.toString(),'REVIEW CONTENT EXPORT');
   const signed=await run('Add visual PDF signature',p,{text:'Review',pageNumber:'1'});assert.equal((await PDFDocument.load(signed)).getPageCount(),2);
   const filled=await run('Fill PDF forms',formFile,{values:'{"name":"REVIEW"}'});assert.equal((await PDFDocument.load(filled)).getForm().getTextField('name').getText(),'REVIEW');
   const cropped=await run('Crop image',im,{x:'0',y:'0',w:'50',h:'50'});assert.equal(cropped.readUInt32BE(16),160);assert.equal(cropped.readUInt32BE(20),120);
   const turned=await run('Rotate or flip image',im,{rotation:'90'});assert.equal(turned.readUInt32BE(16),240);assert.equal(turned.readUInt32BE(20),320);
   for(const [n,s] of [['Watermark image',{text:'TEST'}],['Remove image metadata',{}],['Mask image region',{}],['Size passport photo',{width:'100',height:'120'}]]){const b=await run(n,im,s);assert.equal(b.subarray(1,4).toString(),'PNG');}
   const pack=await run('Image publishing pack',im);assert.equal(pack.subarray(0,2).toString(),'PK');
   const workbook={name:'data.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:xlsx};
   const exported=await run('Excel to CSV',workbook);assert.match(exported.toString(),/Reference,123/);
   const exportedJson=await run('Excel to JSON',workbook);assert.equal(JSON.parse(exportedJson.toString())[0].Name,'Reference');
   const mergedSheet=await run('Merge spreadsheets',[workbook,workbook]);assert.equal(mergedSheet.subarray(0,2).toString(),'PK');
   const extracted=await run('Extract ZIP entry',{name:'renamed.zip',mimeType:'application/zip',buffer:renamed},{entry:'review-01.txt'});assert.equal(extracted.toString(),text.buffer.toString());
   const bill={business:'Example Business',client:'Example Client',reference:'001',currency:'INR',tax:'18',items:'Service | 2 | 0.1'};
   for(const name of ['Generate invoice','Generate quotation'])assert.ok((await PDFDocument.load(await run(name,null,bill))).getPageCount()>0);
   assert.equal((await PDFDocument.load(await run('Generate certificate',null,{recipient:'Example',title:'Achievement',organization:'Example Org',detail:'For participation',date:'2026-12-06'}))).getPageCount(),1);
   assert.ok((await PDFDocument.load(await run('Generate proposal',null,{company:'Example Company',client:'Example Client',project:'Website',overview:'Build a site',deliverables:'Website',timeline:'One week'}))).getPageCount()>0);
   const diff=await run('Compare text files',[text,{...text,name:'other.txt',buffer:Buffer.from('CHANGED')}]);assert.match(diff.toString(),/\+ CHANGED/);
   const regex=await run('Test regular expression',text,{pattern:'[A-Z]+',flags:'g'});assert.equal(JSON.parse(regex.toString())[0].value,'YORPHIVES');
   const qr=await run('Generate QR code',null,{text:'https://example.com'});assert.equal(qr.subarray(1,4).toString(),'PNG');
   const scannedQr=await run('Scan QR code image',{name:'qr.png',mimeType:'image/png',buffer:qr});assert.equal(scannedQr.toString(),'https://example.com');
   for(const [value,format] of [['590123412345','EAN13'],['YORPHIVES','CODE39'],['Review123','CODE128']]){
    const bar=await run('Generate barcode',null,{text:value,barcodeFormat:format});assert.equal(bar.subarray(1,4).toString(),'PNG');
    if(format==='EAN13')assert.equal(bar.readUInt32BE(16),333);
   }
   const svg=await run('SVG to PNG',{name:'test.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>')},{width:'64',height:'96'});assert.equal(svg.readUInt32BE(16),64);assert.equal(svg.readUInt32BE(20),96);
   assert.deepEqual(errors,[]);assert.deepEqual(violations,[]);
   if(name==='Android Chromium'&&process.env.FIXTURE_DIR){await writeFile(process.env.FIXTURE_DIR+'/review.xlsx',xlsx);await writeFile(process.env.FIXTURE_DIR+'/review.docx',docx);await writeFile(process.env.FIXTURE_DIR+'/input.pdf',pdf);await writeFile(process.env.FIXTURE_DIR+'/optimized.pdf',optimized);}
   evidence.push({browser:name,viewport:page.viewportSize(),tools:59,studioCards:34,videoSupported,noUpload:true,overflow:false});
   console.log(name+' REVIEW TESTS PASSED',JSON.stringify(evidence.at(-1)));
   await context.close();
  }finally{await browser.close();}
 }
 if(process.env.REVIEW_REPORT)await writeFile(process.env.REVIEW_REPORT,JSON.stringify(evidence,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
