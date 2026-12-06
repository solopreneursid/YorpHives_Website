const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFile,writeFile}=require('node:fs/promises');
const base='http://127.0.0.1:8766/';
(async()=>{
 const browser=await chromium.launch({headless:true});const evidence=[];
 try{
  let page=await browser.newPage({acceptDownloads:true});const bad=[];
  page.on('pageerror',e=>console.error('Qualification page error:',e.message));
  page.on('request',r=>{if(!r.url().startsWith(base)||r.method()!=='GET')bad.push(r.method()+' '+r.url());});
  await page.goto(base+'qualification.html');
  const image=Buffer.from(await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=800;c.height=220;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,800,220);ctx.fillStyle='black';ctx.font='56px sans-serif';ctx.fillText('YORPHIVES TEST 123',20,110);return c.toDataURL('image/png').split(',')[1];
  }),'base64');
  const {PDFDocument}=await import('./vendor/pdf-lib.mjs');const pdf=await PDFDocument.create();const png=await pdf.embedPng(image);const p=pdf.addPage([800,220]);p.drawImage(png,{x:0,y:0,width:800,height:220});const pdfBytes=Buffer.from(await pdf.save());
  async function run(id,buffer,filename,options){
   const form=page.locator('#'+id);await form.locator('input[name=file]').setInputFiles({name:filename,mimeType:filename.endsWith('.pdf')?'application/pdf':filename.endsWith('.png')?'image/png':'text/plain',buffer});
   for(const [k,v] of Object.entries(options)){const f=form.locator('[name='+k+']');if(await f.evaluate(e=>e.tagName==='SELECT'))await f.selectOption(v);else await f.fill(v);}
   await form.locator('button:not([type])').click();
   try{await form.locator('a.download').waitFor({state:'visible',timeout:110000});}catch(e){throw Error(id+' '+JSON.stringify(options)+' '+await form.locator('[role=status]').textContent());}
   const download=page.waitForEvent('download');await form.locator('a.download').click();const bytes=await readFile(await (await download).path());assert.ok(bytes.length>0);return bytes;
  }
  for(const format of ['image/jpeg','image/webp','image/png','image/avif']){
   const out=await run('advanced-image',image,'sample.png',{format,quality:'80',maxEdge:'800'});
   const m=await page.evaluate(async ({bytes,format,original})=>{
    const decode=async(b,t)=>{const a=await createImageBitmap(new Blob([new Uint8Array(b)],{type:t}));const c=document.createElement('canvas');c.width=a.width;c.height=a.height;const x=c.getContext('2d');x.drawImage(a,0,0);a.close();return x.getImageData(0,0,c.width,c.height);};
    const left=await decode(original,'image/png'),right=await decode(bytes,format);if(left.width!==right.width||left.height!==right.height)throw Error('Output dimensions changed');
    let sum=0;for(let i=0;i<left.data.length;i+=4)for(let c=0;c<3;c++)sum+=(left.data[i+c]-right.data[i+c])**2;
    const mse=sum/(left.width*left.height*3);const canvas=document.createElement('canvas');canvas.width=left.width;canvas.height=left.height;canvas.getContext('2d').putImageData(left,0,0);const native=await new Promise(r=>canvas.toBlob(r,format,.8));return {mse,nativeBytes:native?.type===format?native.size:null};
   },{bytes:[...out],format,original:[...image]});
   assert.ok(Number.isFinite(m.mse));evidence.push({format,wasmBytes:out.length,...m});
  }
  const smartImage=await run('advanced-image',image,'sample.png',{format:'image/jpeg',mode:'smart',fit:'square',maxEdge:'180'});
  assert.equal(smartImage[0],255);
  const smartStatus=await page.locator('#advanced-image [role=status]').textContent();assert.match(smartStatus,/SSIM/);
  const smartDim=await page.evaluate(async bytes=>{const b=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/jpeg'}));const d=[b.width,b.height];b.close();return d;},[...smartImage]);assert.deepEqual(smartDim,[180,180]);
  await page.locator('#advanced-image select[name=mode]').selectOption('fixed');await page.locator('#advanced-image select[name=fit]').selectOption('inside');
  const checked=await run('advanced-pdf',pdfBytes,'scan.pdf',{operation:'qpdf-verified'});assert.ok(checked.length<=pdfBytes.length);assert.equal((await PDFDocument.load(checked)).getPageCount(),1);
  const rejected=await page.evaluate(async ({original,changed})=>{const {verifyCompressedPdf}=await import('./pdf-quality-gate.mjs');const r=await verifyCompressedPdf(new Blob([new Uint8Array(original)]),new Blob([new Uint8Array(changed)]));return r.original;},{original:[...pdfBytes],changed:[...Buffer.from('invalid smaller PDF')]});assert.equal(rejected,true);
  console.log('Pinned Pica source resampler, measured image selection and conservative PDF gate passed');
  const enc=await run('advanced-pdf',pdfBytes,'scan.pdf',{operation:'encrypt',password:'ExampleOpen123',ownerPassword:'ExampleOwner456'});
  await assert.rejects(PDFDocument.load(enc));
  const dec=await run('advanced-pdf',enc,'encrypted.pdf',{operation:'decrypt',password:'ExampleOpen123'});
  assert.equal((await PDFDocument.load(dec)).getPageCount(),1);
  const compressed=await run('advanced-pdf',pdfBytes,'scan.pdf',{operation:'qpdf-compress'});
  assert.equal((await PDFDocument.load(compressed)).getPageCount(),1);
  assert.ok(compressed.length<=pdfBytes.length);
  const numbered=await run('advanced-pdf',pdfBytes,'scan.pdf',{operation:'number'});assert.equal((await PDFDocument.load(numbered)).getPageCount(),1);
  const hash=await run('data',Buffer.from('abc'),'abc.txt',{operation:'sha256'});assert.equal(hash.toString().trim(),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const csv=await run('data',Buffer.from('name,value\nA,1'),'data.csv',{operation:'csv-json'});assert.deepEqual(JSON.parse(csv.toString()),[{name:'A',value:'1'}]);
  for(const [operation,name] of [['csv-xlsx','sample.csv'],['text-docx','sample.txt']]){const o=await run('office',Buffer.from('name,value\nA,1'),name,{operation});assert.equal(o.subarray(0,2).toString(),'PK');}
  const searchable=await run('documents',image,'scan.png',{operation:'ocr-image'});assert.equal((await PDFDocument.load(searchable)).getPageCount(),1);
  const searchablePdf=await run('documents',pdfBytes,'scan.pdf',{operation:'ocr-pdf'});assert.equal((await PDFDocument.load(searchablePdf)).getPageCount(),1);
  for(const b of [searchable,searchablePdf]){
   const text=await page.evaluate(async bytes=>{const p=await import('./assets/pdfjs/pdf.mjs');p.GlobalWorkerOptions.workerSrc=new URL('./assets/pdfjs/pdf.worker.mjs',location.href).href;const t=p.getDocument({data:new Uint8Array(bytes),isEvalSupported:false});try{const d=await t.promise;const pg=await d.getPage(1);return (await pg.getTextContent()).items.map(x=>x.str).join(' ');}finally{await t.destroy();}},[...b]);assert.match(text,/YORPHIVES/i);assert.match(text,/123/);
  }
  const mixedDoc=await PDFDocument.create();
  const t=mixedDoc.addPage([300,500]);t.drawText('DIGITAL PAGE 456',{x:20,y:400,size:18});
  const scanned=mixedDoc.addPage([800,220]);scanned.drawImage(await mixedDoc.embedPng(image),{x:0,y:0,width:800,height:220});
  const mixed=await run('documents',Buffer.from(await mixedDoc.save()),'mixed.pdf',{operation:'ocr-mixed'});
  const mixedParsed=await PDFDocument.load(mixed);assert.deepEqual(mixedParsed.getPages().map(p=>[p.getWidth(),p.getHeight()]),[[300,500],[800,220]]);
  const mixedText=await page.evaluate(async bytes=>{const p=await import('./assets/pdfjs/pdf.mjs');p.GlobalWorkerOptions.workerSrc=new URL('./assets/pdfjs/pdf.worker.mjs',location.href).href;const t=p.getDocument({data:new Uint8Array(bytes),isEvalSupported:false});try{const d=await t.promise;const out=[];for(let i=1;i<=d.numPages;i++)out.push((await (await d.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '));return out;}finally{await t.destroy();}},[...mixed]);
  assert.match(mixedText[0],/DIGITAL PAGE 456/);assert.match(mixedText[1],/YORPHIVES/i);
  const pdfText=await run('pdf-export',Buffer.from(await mixedDoc.save()),'mixed.pdf',{operation:'pdf-to-text'});assert.match(pdfText.toString(),/DIGITAL PAGE 456/);
  const rendered=await run('pdf-export',pdfBytes,'scan.pdf',{operation:'pdf-to-images'});assert.equal(rendered.subarray(0,2).toString(),'PK');
  await page.locator('#pdf-export input[name=second]').setInputFiles({name:'same.pdf',mimeType:'application/pdf',buffer:pdfBytes});
  const compared=await run('pdf-export',pdfBytes,'scan.pdf',{operation:'pdf-compare'});assert.equal(compared.subarray(0,2).toString(),'PK');assert.match(await page.locator('#pdf-export [role=status]').textContent(),/0\.00%/);
  const redacted=await run('pdf-export',Buffer.from(await mixedDoc.save()),'mixed.pdf',{operation:'pdf-redaction',areas:'[{"page":1,"x":0,"y":0,"w":1,"h":1}]'});
  assert.equal((await PDFDocument.load(redacted)).getPageCount(),2);
  const removedText=await page.evaluate(async bytes=>{const p=await import('./assets/pdfjs/pdf.mjs');p.GlobalWorkerOptions.workerSrc=new URL('./assets/pdfjs/pdf.worker.mjs',location.href).href;const t=p.getDocument({data:new Uint8Array(bytes),isEvalSupported:false});try{const d=await t.promise;return (await (await d.getPage(1)).getTextContent()).items.map(x=>x.str).join(' ');}finally{await t.destroy();}},[...redacted]);assert.equal(removedText.trim(),'');
  const ocrText=await run('documents',image,'scan.png',{operation:'ocr-text'});assert.match(ocrText.toString(),/YORPHIVES/i);
  console.log('PDF text/image export, visual comparison, raster-only redaction and OCR text passed');
  const zipped=await run('data',Buffer.from('abc'),'abc.txt',{operation:'zip'});
  const list=await run('data',zipped,'archive.zip',{operation:'zip-inspect'});
  assert.equal(JSON.parse(list.toString()).entries[0].name,'abc.txt');assert.equal(JSON.parse(list.toString()).totalUncompressedBytes,3);
  const valid=await run('data',Buffer.from('{"a":1}'),'document.json',{operation:'json-validate',schema:'{"type":"object","properties":{"a":{"type":"integer"}},"required":["a"]}'});
  assert.equal(JSON.parse(valid.toString()).valid,true);
  const invalid=await run('data',Buffer.from('{"a":"x"}'),'document.json',{operation:'json-validate',schema:'{"type":"object","properties":{"a":{"type":"integer"}},"required":["a"]}'});
  assert.equal(JSON.parse(invalid.toString()).valid,false);
  const docx=await run('office',Buffer.from('YORPHIVES CONTENT EXPORT'),'note.txt',{operation:'text-docx'});
  const wordPdf=await run('office-pdf',docx,'note.docx',{operation:'docx-content-pdf'});
  assert.ok((await PDFDocument.load(wordPdf)).getPageCount()>0);
  const xlsx=await run('office',Buffer.from('Name,Value\nReference,123'),'data.csv',{operation:'csv-xlsx'});
  const sheetPdf=await run('office-pdf',xlsx,'data.xlsx',{operation:'xlsx-content-pdf'});
  assert.ok((await PDFDocument.load(sheetPdf)).getPageCount()>0);
  for(const b of [wordPdf,sheetPdf]){
   const text=await page.evaluate(async bytes=>{const p=await import('./assets/pdfjs/pdf.mjs');p.GlobalWorkerOptions.workerSrc=new URL('./assets/pdfjs/pdf.worker.mjs',location.href).href;const task=p.getDocument({data:new Uint8Array(bytes),isEvalSupported:false});try{const d=await task.promise;return (await (await d.getPage(1)).getTextContent()).items.map(x=>x.str).join(' ');}finally{await task.destroy();}},[...b]);
   assert.match(text,/CONTENT EXPORT|Reference/i);
  }
  console.log('ZIP inventory, JSON schema validation and Office content PDF verified');
  const scanFixture=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#303030';x.fillRect(0,0,640,480);x.fillStyle='#fff';x.beginPath();x.moveTo(90,70);x.lineTo(550,100);x.lineTo(520,410);x.lineTo(120,390);x.closePath();x.fill();x.fillStyle='#000';x.font='26px sans-serif';x.fillText('SCAN TEST',180,230);return c.toDataURL('image/png').split(',')[1];}),'base64');
  const scan=await run('scanner',scanFixture,'scan.png',{mode:'gray'});
  const dim=await page.evaluate(async b=>{const a=await createImageBitmap(new Blob([new Uint8Array(b)],{type:'image/png'}));const d=[a.width,a.height];a.close();return d;},[...scan]);
  assert.ok(dim[0]>350&&dim[0]<520&&dim[1]>260&&dim[1]<380);
  const manual=await run('scanner',scanFixture,'scan.png',{mode:'bw',corners:'14,15 86,21 81,85 19,81'});
  assert.equal(manual.subarray(1,4).toString(),'PNG');
  await page.locator('#scanner input[name=corners]').fill('');
  // Release OCR/PDF/OpenCV heaps before testing ONNX on a fresh page.
  await page.close();page=await browser.newPage({acceptDownloads:true});page.on('pageerror',e=>console.error('AI page error:',e.message));page.on('request',r=>{if(!r.url().startsWith(base)||r.method()!=='GET')bad.push(r.method()+' '+r.url());});await page.goto(base+'qualification.html');
  const aiFixture=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=320;const x=c.getContext('2d');x.fillStyle='#eee';x.fillRect(0,0,320,320);x.fillStyle='#e93737';x.beginPath();x.ellipse(160,160,66,100,0,0,Math.PI*2);x.fill();return c.toDataURL('image/png').split(',')[1];}),'base64');
  const masked=await run('background',aiFixture,'subject.png',{mode:'general'});
  const alpha=await page.evaluate(async b=>{const a=await createImageBitmap(new Blob([new Uint8Array(b)],{type:'image/png'}));const c=document.createElement('canvas');c.width=a.width;c.height=a.height;const x=c.getContext('2d');x.drawImage(a,0,0);a.close();const d=x.getImageData(0,0,c.width,c.height).data;let min=255,max=0;for(let i=3;i<d.length;i+=4){min=Math.min(min,d[i]);max=Math.max(max,d[i]);}return {min,max};},[...masked]);assert.ok(alpha.min<100&&alpha.max>150);
  await page.close();page=await browser.newPage({acceptDownloads:true});page.on('pageerror',e=>console.error('Portrait page error:',e.message));page.on('request',r=>{if(!r.url().startsWith(base)||r.method()!=='GET')bad.push(r.method()+' '+r.url());});await page.goto(base+'qualification.html');
  const portraitFixture=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=550;const x=c.getContext('2d');x.fillStyle='#d2dce5';x.fillRect(0,0,400,550);x.fillStyle='#4e6070';x.beginPath();x.ellipse(200,355,131,145,0,0,Math.PI*2);x.fill();x.fillStyle='#c98961';x.beginPath();x.ellipse(200,204,95,118,0,0,Math.PI*2);x.fill();x.fillStyle='#263a4e';x.beginPath();x.ellipse(200,126,100,70,0,Math.PI,Math.PI*2);x.fill();x.fillStyle='#fff';x.fillRect(165,205,14,10);x.fillRect(227,205,14,10);return c.toDataURL('image/png').split(',')[1];}),'base64');
  const portrait=await run('background',portraitFixture,'portrait.png',{mode:'portrait'});
  const portraitAlpha=await page.evaluate(async b=>{const a=await createImageBitmap(new Blob([new Uint8Array(b)],{type:'image/png'}));const c=document.createElement('canvas');c.width=a.width;c.height=a.height;const x=c.getContext('2d');x.drawImage(a,0,0);a.close();const d=x.getImageData(0,0,c.width,c.height).data;let min=255,max=0;for(let i=3;i<d.length;i+=4){min=Math.min(min,d[i]);max=Math.max(max,d[i]);}return {min,max};},[...portrait]);assert.ok(portraitAlpha.min<100&&portraitAlpha.max>150);
  console.log('Mixed OCR page-size/text preservation, manual scan recovery and MODNet portrait mask passed');
  const video=await run('native-media',image,'still.png',{seconds:'1'});
  assert.equal(video.subarray(0,4).toString(),'DKIF');assert.equal(video.subarray(8,12).toString(),'VP80');assert.equal(video.readUInt32LE(24),10);
  const decoded=await page.evaluate(async b=>{
   const v=new DataView(new Uint8Array(b).buffer);let frames=0,error;
   const d=new VideoDecoder({output:f=>{frames++;f.close();},error:e=>{error=e;}});d.configure({codec:'vp8',codedWidth:v.getUint16(12,true),codedHeight:v.getUint16(14,true)});
   try{for(let p=32,i=0;p<v.byteLength;i++){const n=v.getUint32(p,true);d.decode(new EncodedVideoChunk({type:i===0?'key':'delta',timestamp:Number(v.getBigUint64(p+4,true))*100000,data:new Uint8Array(v.buffer,p+12,n)}));p+=12+n;}await d.flush();if(error)throw error;return frames;}finally{d.close();}
  },[...video]);assert.equal(decoded,10);
  console.log('OpenCV scan, actual ONNX mask and WebCodecs VP8 encode/decode passed');
  if(!process.env.HEIC_FIXTURE)throw Error('Generated HEIC fixture required.');
  await page.close();page=await browser.newPage({acceptDownloads:true});page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'+new URL(base).origin+'/'))bad.push(r.method()+' '+r.url());else if(r.method()!=='GET')bad.push(r.method()+' '+r.url());});await page.goto(base+'qualification.html');
  const heic=await run('heic',await readFile(process.env.HEIC_FIXTURE),'fixture.heic',{});assert.equal(heic[0],255);assert.equal(heic[1],216);
  const heicDimensions=await page.evaluate(async bytes=>{const b=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/jpeg'}));try{return [b.width,b.height]}finally{b.close();}},[...heic]);assert.deepEqual(heicDimensions,[128,96]);
  console.log('Pinned HEIC decoder passed generated fixture conversion');
  assert.deepEqual(bad,[]);
  await writeFile(process.env.BENCHMARK_REPORT||'benchmark.json',JSON.stringify({fixture:'synthetic text image, 800x220; not third-party platform comparisons',imageBenchmarks:evidence,checks:['QPDF encrypted round trip','lossy optimization','page numbering','SHA-256','CSV','Office output ZIP magic','image and scan OCR text extraction','no upload requests']},null,2));
  console.log('Advanced qualification checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
