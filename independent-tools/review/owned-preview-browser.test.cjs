const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768';
const fixtures=process.env.OWNED_FIXTURES;
(async()=>{
 if(!fixtures)throw Error('Generate independent fixtures with owned-qa-fixtures.py and set OWNED_FIXTURES.');
 const browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:920},acceptDownloads:true});
 const failures=[],outside=[];
 page.on('pageerror',e=>failures.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))outside.push(r.url());});
 page.on('response',r=>{if(r.status()>=400&&r.request().resourceType()!=='document')failures.push(r.status()+' '+r.url());});
 async function go(slug){await page.goto(base+'/tools/'+slug+'/');await page.locator('#run').waitFor();}
 async function execute(name){
  await page.locator('#run').click();
  await page.waitForFunction(()=>!document.getElementById('download').hidden||!document.getElementById('run').disabled,{},{timeout:12000});
  if(!await page.locator('#download').isVisible())throw Error('Tool failed: '+await page.locator('#status').textContent());
  const download=page.waitForEvent('download');await page.locator('#download').click();
  const dest=path.join(fixtures,name);await (await download).saveAs(dest);return dest;
 }
 const fields=async entries=>{for(const [key,value] of Object.entries(entries))await page.locator('[name="'+key+'"]').fill(value);};
 const textOf=p=>execFileSync('pdftotext',['-layout',p,'-'],{encoding:'utf8'});
 const infoOf=p=>execFileSync('pdfinfo',['-f','1','-l','2',p],{encoding:'utf8'});
 try{
  await page.goto(base+'/');assert.equal(await page.locator('[data-ys-card]').count(),25);
  await page.locator('#ys-search').fill('merge PDF');
  await page.locator('[data-ys-empty]').waitFor();await page.locator('#ys-search').fill('');
  assert.equal((await page.request.get(base+'/tools/pdf-merge/')).status(),404);
  assert.equal((await page.request.get(base+'/assets/jsqr.mjs')).status(),404);
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal overflow at '+width);
  }
  const qr=JSON.parse(await fs.readFile(path.join(fixtures,'qr-fixtures.json'),'utf8'));
  for(const ex of qr){
   await go('qr-code-scanner');
   await page.locator('#files').setInputFiles(path.join(fixtures,ex.file));
   const output=await execute(ex.file+'.txt');assert.equal(await fs.readFile(output,'utf8'),ex.text,ex.file);
   assert.equal(new URL(page.url()).pathname,'/tools/qr-code-scanner/');
  }
  await go('qr-code-scanner');await page.locator('#files').setInputFiles(path.join(fixtures,'blank.png'));
  await page.locator('#run').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('No readable QR'));
  assert.equal(await page.locator('#download').isVisible(),false);
  for(const [slug,fieldsInput,expected] of [
   ['invoice-generator',{business:'Acme (A&B)',client:'North Studio',reference:'E2E-1',currency:'INR',tax:'18',items:'Design (phase 1) | 2 | 120.50'},['Acme (A&B)','Design (phase 1)','284.38']],
   ['quotation-generator',{business:'Example Ltd',client:'Client',reference:'Q-1',currency:'USD',tax:'0',items:'Consulting | 3 | 12.50'},['QUOTATION','37.50']],
   ['certificate-generator',{recipient:'Ada Example',title:'Engineering Workshop',organization:'YorpHives',detail:'For completing the workshop.',date:'10 December 2026'},['Ada Example','Engineering Workshop']],
   ['business-proposal-generator',{company:'Acme',client:'North Studio',project:'Project April',overview:'Build the system.',deliverables:'Ship a tested tool.',timeline:'Two weeks',currency:'INR',cost:'100.00'},['Project April','Ship a tested tool.']]
  ]){
   await go(slug);await fields(fieldsInput);const p=await execute(slug+'.pdf');
   const body=textOf(p);for(const s of expected)assert.ok(body.includes(s),slug+' lost '+s);
   assert.match(infoOf(p),/Pages:\s+\d/);execFileSync('pdftoppm',['-f','1','-l','1','-r','45','-png',p,path.join(fixtures,slug)]);
  }
  await go('images-to-pdf');await page.locator('#files').setInputFiles(['blue.png','red.png'].map(x=>path.join(fixtures,x)));
  const images=await execute('images.pdf');assert.match(infoOf(images),/Pages:\s+2/);execFileSync('pdftoppm',['-r','32','-png',images,path.join(fixtures,'pages')]);
  for(const [make,load,name,text] of [['text-docx','docx-content-pdf','sample.docx','Native Writer (checked)'],['csv-xlsx','xlsx-content-pdf','sample.xlsx','Office content 42']]){
   await go(make);
   await page.locator('#files').setInputFiles({name:make==='text-docx'?'input.txt':'input.csv',mimeType:'text/plain',buffer:Buffer.from(make==='text-docx'?text:'Item,Price\n'+text+',42\n')});
   const source=await execute(name);await go(load);await page.locator('#files').setInputFiles(source);
   const p=await execute(name+'.pdf');assert.ok(textOf(p).includes(text));
  }
  await page.goto(base+'/tools/photo-workspace/');await page.locator('#st-input').setInputFiles(path.join(fixtures,'blue.png'));
  await page.locator('#st-export').click();await page.locator('#st-download').waitFor();
  assert.deepEqual(outside,[]);assert.deepEqual(failures,[]);
  console.log('PASS: 6 independently generated QR images + negative; 4 business PDFs, 2 Office PDFs, 2-page photo PDF; mobile; no outside requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
