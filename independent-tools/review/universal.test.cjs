const assert=require('node:assert/strict');
const {readFile,writeFile}=require('node:fs/promises');
const {chromium,firefox,webkit,devices}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
(async()=>{
 const {PDFDocument}=await import('../vendor/pdf-lib.mjs');
 const reports=[];
 const cases=[['Chromium',chromium,devices['Pixel 7']],['WebKit',webkit,devices['iPhone 13']],['Firefox',firefox,{viewport:{width:390,height:844}}]];
 for(const [name,engine,opts] of process.env.PW_CHROMIUM_PATH?cases.slice(0,1):cases){
  const browser=await engine.launch({headless:true,...(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:{})});try{
   const context=await browser.newContext({...opts,acceptDownloads:true}),page=await context.newPage(),violations=[],errors=[];
   await context.addInitScript(url=>{globalThis.__yhTestBase=url;},base);
   context.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('blob:'+new URL(base).origin+'/'))||r.method()!=='GET')violations.push(r.method()+' '+r.url());});
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base);assert.ok(await page.locator('.ys-card').count()>=20);await page.locator('.ft-shortcut[href$="/tools/converter/"]').click();await page.waitForURL(base+'tools/converter/');
   assert.equal(await page.getByRole('group',{name:'Selected files',exact:true}).count(),1,'Converter file collection must have an accessible group name');
   await page.locator('#uc-input').waitFor({state:'visible'});
   const fixtures=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=160;c.height=100;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,160,100);x.fillStyle='#174c36';x.fillRect(15,10,60,70);
    const data={};for(const [key,mime] of [['png','image/png'],['jpg','image/jpeg'],['webp','image/webp']]){const b=await new Promise(r=>c.toBlob(r,mime,.9));if(b.type===mime)data[key]=Array.from(new Uint8Array(await b.arrayBuffer()));}
    return data;
   });
   const f=(name,mimeType,buffer)=>({name,mimeType,buffer:Buffer.from(buffer)});
   const sources={png:f('source.png','image/png',fixtures.png),jpg:f('source.jpg','image/jpeg',fixtures.jpg),csv:f('source.csv','text/csv','Name,Amount\nSample,123\n'),json:f('source.json','application/json','[{"Name":"Sample","Amount":123}]'),txt:f('source.txt','text/plain','YORPHIVES CONVERTER TEST'),svg:f('source.svg','image/svg+xml','<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80"><rect width="100" height="80" fill="#175b40"/></svg>')};
   if(fixtures.webp)sources.webp=f('source.webp','image/webp',fixtures.webp);
   const paths=await page.evaluate(async()=>{const m=await import(new URL('universal-core.mjs',globalThis.__yhTestBase).href);return m.routes;});
   const selectFiles=async files=>{await page.locator('#uc-input').setInputFiles(files);await page.waitForFunction(n=>document.querySelectorAll('#uc-files .uc-row').length===n&&document.querySelector('#uc-input').disabled===false,files.length);};
   const reset=async()=>{if(await page.locator('#uc-clear').isEnabled())await page.locator('#uc-clear').click();};
   const download=async selector=>{const d=page.waitForEvent('download');await page.locator(selector).click();return readFile(await(await d).path());};
   async function single(source,to){
    await reset();await selectFiles([source]);const row=page.locator('.uc-row').first(),sel=row.locator('select');
    assert.ok(await sel.count(),'No formats for '+source.name+': '+await row.textContent());
    if(!await sel.locator('option[value="'+to+'"]').count()){if(to==='webp'&&fixtures.webp)assert.fail('Browser HTML canvas supports WebP but converter does not advertise it');return null;}
    await sel.selectOption(to);await page.locator('#uc-run').click();
    await page.waitForFunction(()=>document.querySelector('#uc-input').disabled===false&&/conversions completed/.test(document.querySelector('#uc-status').textContent),{},{timeout:120000});
    assert.equal(await row.locator('a[download]').count(),1,source.name+' → '+to+': '+await row.textContent());
    console.log('CONVERTER DOWNLOAD',name,source.name,to);let b=await download('.uc-row a[download]');assert.ok(b.length>0);
    if(name==='Firefox'&&to==='webp'){assert.equal(b.subarray(0,2).toString(),'PK');const files=await page.evaluate(async bytes=>{const {inspectZip,readZipEntry}=await import(new URL('safe-zip.mjs',globalThis.__yhTestBase).href);const a=inspectZip(Uint8Array.from(bytes));return Promise.all([...a.entries.keys()].map(async name=>[name,Array.from(await readZipEntry(a,name))]));},Array.from(b));assert.equal(files.length,1);assert.match(files[0][0],/\.webp$/);b=Buffer.from(files[0][1]);}
    return b;
   }
   const xlsx=await single(sources.csv,'xlsx'),docx=await single(sources.txt,'docx');assert.equal(xlsx.subarray(0,2).toString(),'PK');assert.equal(docx.subarray(0,2).toString(),'PK');
   sources.xlsx=f('source.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xlsx);sources.docx=f('source.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',docx);
   const zipFixture=await page.evaluate(async()=>{const {storeZip}=await import(new URL('zip-write.mjs',globalThis.__yhTestBase).href);return Array.from(storeZip({'hello.txt':new TextEncoder().encode('YORPHIVES ARCHIVE'),'folder/data.txt':new Uint8Array([1,2,3,4])}));});
   sources.zip=f('source.zip','application/zip',zipFixture);
   sources.tar=f('source.tar','application/x-tar',await single(sources.zip,'tar'));
   sources.tgz=f('source.tar.gz','application/gzip',await single(sources.zip,'tgz'));
   const passed=[],unsupported=[];
   for(const [from,targets] of Object.entries(paths)){
    if(!sources[from]){unsupported.push(...targets.map(to=>from+':'+to));continue;}
    for(const to of targets){
     const b=await single(sources[from],to);if(!b){assert.equal(to,'webp','Only browser-dependent WebP encoder may be unavailable');unsupported.push(from+':'+to);continue;}
     if(to==='pdf')assert.ok((await PDFDocument.load(b)).getPageCount()>=1);
     if(to==='png')assert.equal(b.subarray(1,4).toString(),'PNG');
     if(to==='jpg')assert.deepEqual([...b.subarray(0,2)],[255,216]);
     if(to==='webp')assert.equal(b.subarray(8,12).toString(),'WEBP');
     if(to==='xlsx'||to==='docx')assert.equal(b.subarray(0,2).toString(),'PK');
     if(to==='json')assert.ok(Array.isArray(JSON.parse(b.toString())));
     if(to==='csv')assert.match(b.toString(),/Sample/);
     if(['zip','tar','tgz'].includes(to)){
      const entries=await page.evaluate(async({bytes,to})=>{const {tarEntries}=await import(new URL('archive-convert.mjs',globalThis.__yhTestBase).href);let b=Uint8Array.from(bytes);if(to==='tgz')b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());const {inspectZip,readZipEntry}=await import(new URL('safe-zip.mjs',globalThis.__yhTestBase).href);const a=to==='zip'?inspectZip(b):null;const entries=a?await Promise.all([...a.entries.keys()].map(async name=>[name,await readZipEntry(a,name)])):[...tarEntries(b)];return Object.fromEntries(entries.map(([k,v])=>[k,Array.from(v)]));},{bytes:Array.from(b),to});
      assert.deepEqual(entries,{'hello.txt':Array.from(Buffer.from('YORPHIVES ARCHIVE')),'folder/data.txt':[1,2,3,4]});
     }
     passed.push(from+':'+to);
    }
   }
   await reset();await selectFiles([f('wrong-extension.bin','application/octet-stream',fixtures.png),sources.csv,f('unsupported.mp4','video/mp4',Buffer.from([0,0,0,20,102,116,121,112,105,115,111,109]))]);
   assert.match(await page.locator('.uc-row').nth(0).textContent(),/PNG/);assert.match(await page.locator('.uc-row').nth(2).textContent(),/Unsupported/);assert.equal(await page.locator('.uc-row').nth(2).locator('select').count(),0);
   await page.locator('.uc-row').nth(0).locator('select').selectOption('jpg');await page.locator('.uc-row').nth(1).locator('select').selectOption('json');
   await page.locator('#uc-run').click();await page.waitForFunction(()=>/2 of 2 conversions completed/.test(document.querySelector('#uc-status').textContent),{},{timeout:120000});
   assert.equal(await page.locator('.uc-row a[download]').count(),2);
   assert.ok(await page.locator('.uc-result-preview').count()>=1);assert.equal(await page.locator('#uc-run').isDisabled(),true);
   await page.locator('#uc-zip').click();await page.locator('#uc-zip-link').waitFor({state:'visible'});const zip=await download('#uc-zip-link');assert.equal(zip.subarray(0,2).toString(),'PK');
   const entries=await page.evaluate(async bytes=>{const {inspectZip}=await import(new URL('safe-zip.mjs',globalThis.__yhTestBase).href);return [...inspectZip(Uint8Array.from(bytes)).entries.keys()];},Array.from(zip));
   assert.deepEqual(entries.sort(),['01-wrong-extension.jpg','02-source.json']);
   await reset();
   await selectFiles([sources.png,sources.jpg]);await page.locator('#uc-image-presets summary').click();await page.locator('#uc-preset').selectOption('1');await page.locator('#uc-apply-preset').click();assert.equal(await page.locator('.uc-row').nth(0).locator('select').inputValue(),'jpg');assert.equal(await page.locator('#uc-quality').inputValue(),'75');await page.locator('#uc-export-preset').click();const preset=JSON.parse((await download('#uc-preset-status a')).toString());assert.equal(preset.to,'jpg');assert.equal(preset.quality,75);await reset();
   const rejected=await page.evaluate(async()=>{const {storeZip}=await import(new URL('zip-write.mjs',globalThis.__yhTestBase).href);try{storeZip({'bad:name.txt':new Uint8Array([1])});return false;}catch{return true;}});
   assert.equal(rejected,true,'Unsupported archive names must not be written');
   await page.evaluate(()=>{const transfer=new DataTransfer();transfer.items.add(new File(['Name,Value\nTest,1'],'drop.csv',{type:'text/csv'}));document.getElementById('uc-drop').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));});
   await page.locator('.uc-row').waitFor();assert.match(await page.locator('.uc-row').textContent(),/drop.csv/);await reset();
   assert.equal(await page.locator('#uc-run').isDisabled(),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.goto(base+'tools/file-workflows/');
   await page.locator('#files').setInputFiles([f('abc.txt','text/plain','abc'),f('second.txt','text/plain','def')]);
   await page.locator('#hash').click();await page.waitForFunction(()=>document.getElementById('result').textContent.includes('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
   await page.locator('#zip').click();await page.locator('#download').waitFor({state:'visible'});const workflowZip=await download('#download');
   await page.locator('#archive').setInputFiles(f('files.zip','application/zip',workflowZip));await page.waitForFunction(()=>document.querySelectorAll('#entry option').length===2);
   await page.locator('#entry').selectOption('01-abc.txt');await page.locator('#extract').click();await page.locator('#extracted').waitFor({state:'visible'});assert.equal((await download('#extracted')).toString(),'abc');await page.locator('#entry').selectOption('02-second.txt');assert.equal(await page.locator('#extracted').isVisible(),false);await page.locator('#extract').click();await page.locator('#extracted').waitFor({state:'visible'});assert.equal((await download('#extracted')).toString(),'def');await page.locator('#extract-all').click();await page.waitForFunction(()=>document.getElementById('archive-status').textContent.includes('2 verified entries'));const verifiedZip=await download('#extracted');const verified=await page.evaluate(async bytes=>{const {inspectZip,readZipEntry}=await import(new URL('safe-zip.mjs',globalThis.__yhTestBase).href);const a=inspectZip(Uint8Array.from(bytes));return Object.fromEntries(await Promise.all([...a.entries.keys()].map(async n=>[n,new TextDecoder().decode(await readZipEntry(a,n))])));},Array.from(verifiedZip));assert.deepEqual(verified,{'001-01-abc.txt':'abc','002-02-second.txt':'def'});
   const wav=Buffer.alloc(44+16000*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);for(let i=0;i<16000;i++)wav.writeInt16LE(i%2?300:100,44+i*2);await page.locator('#wav-files').setInputFiles(f('sample.wav','audio/wav',wav));await page.locator('#wav-rate').selectOption('8000');await page.locator('#wav-run').click();await page.locator('#wav-download').waitFor({state:'visible'});const edited=await download('#wav-download');assert.equal(edited.readUInt32LE(24),8000);assert.equal(edited.readUInt32LE(40),16000);assert.equal(edited.readInt16LE(44),200);
   assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);
   reports.push({browser:name,passed,unsupportedBrowserEncoders:unsupported,mixedBatch:true,zipEntries:entries,dragDrop:true,archiveAndChecksumWorkflow:true,webpDelivery:name==='Firefox'?'zip':'direct',noUploads:true});console.log('UNIVERSAL CONVERTER PASSED',name,passed.length,'pairs; browser limitations',JSON.stringify(unsupported));
  }finally{await browser.close();}
 }
 await writeFile(process.env.CONVERTER_REPORT,JSON.stringify(reports,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
