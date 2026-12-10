const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
const at=p=>new URL(p,base).href;
async function getDownload(page){
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);
 const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
 return Buffer.concat(chunks);
}
(async()=>{
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 try{
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:1280,height:900}}),p=await context.newPage();
  const traffic=[],assetErrors=[],pageErrors=[];context.on('request',r=>traffic.push([r.method(),r.url()]));
  context.on('response',r=>{if(r.status()>=400)assetErrors.push([r.status(),r.url()]);});p.on('pageerror',e=>pageErrors.push(e.message));
  await p.goto(base);
  assert.equal(await p.locator('#engine-studio .ft-engine-card').count(),4);
  await p.locator('#ys-scan-ocr [data-ys-open]').click();
  await p.getByRole('link',{name:'Open Document Scanner',exact:true}).click();
  await p.getByRole('heading',{name:'Document Scanner',exact:true}).waitFor();
  const blob=await p.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=440;
   const x=canvas.getContext('2d');x.fillStyle='#263040';x.fillRect(0,0,640,440);
   x.beginPath();x.moveTo(119,50);x.lineTo(527,74);x.lineTo(555,362);x.lineTo(80,389);x.closePath();x.fillStyle='#eae7da';x.fill();
   x.fillStyle='#262729';for(let y=130;y<330;y+=32)x.fillRect(158,y,295,4);
   return canvas.toDataURL('image/png').split(',')[1];
  });
  await p.locator('#files').setInputFiles({name:'skewed-paper.png',mimeType:'image/png',buffer:Buffer.from(blob,'base64')});
  await p.getByRole('button',{name:'Suggest corners'}).click();
  await p.getByText(/Suggested corners are shown/).waitFor({timeout:12000});
  const tl=p.locator('#scan-fields fieldset').first();
  const x=Number(await tl.locator('input').first().inputValue());assert.ok(x>14&&x<22);
  await tl.locator('input').first().fill('18.5');
  await p.locator('#mode').selectOption('bw');await p.locator('#run').click();
  await p.locator('#result:visible').waitFor({timeout:15000});
  const png=await getDownload(p);
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.ok(png.readUInt32BE(16)>385&&png.readUInt32BE(16)<515);
  const ink=await p.evaluate(async ()=>{
   const img=document.querySelector('#detail img');await img.decode();
   const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);
   const a=x.getImageData(0,0,c.width,c.height).data;let black=0,white=0;
   for(let i=0;i<a.length;i+=4){if(a[i]===0)black++;if(a[i]===255)white++;}
   return {black,white};
  });
  assert.ok(ink.black>100&&ink.white>20000);
  await p.locator('#scanFormat').selectOption('pdf');await p.locator('#run').click();
  await p.locator('#result:visible').waitFor();const pdf=await getDownload(p);
  assert.match(pdf.toString('latin1'),/\/Count 1/);
  if(process.env.SCAN_QA){await fs.mkdir(process.env.SCAN_QA,{recursive:true});await fs.writeFile(path.join(process.env.SCAN_QA,'document-scan.pdf'),pdf);}
  console.log('Document Scanner: auto outline, manual adjustment, black and white PNG and one-page PDF export');

  for(const [slug,name,input,verify] of [
   ['json-format','nested.json','{"z":2,"a":5}',s=>assert.equal(s,'{\n  "a": 5,\n  "z": 2\n}\n')],
   ['json-csv','nested.json','[{"a":{"b":4},"note":"=1+2"}]',s=>assert.equal(s,"a.b,note\r\n4,'=1+2")],
   ['url-decode','url.txt','Fran%C3%A7ais+%26+More',s=>assert.equal(s,'Français & More')],
   ['csv-json','test.csv','country;value\r\n"France, EU";007',s=>assert.deepEqual(JSON.parse(s),[{country:'France, EU',value:'007'}])]
  ]){
   await p.goto(at('tools/'+slug+'/'));
   await p.locator('#files').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(input)});
   await p.locator('#run').click();await p.locator('#download').waitFor({timeout:12000});
   verify((await getDownload(p)).toString('utf8'));
  }
  console.log('Replaced JSON, URL and CSV code: downloads match expected contents on original URLs');
  await p.goto(at('tools/image-convert/'));
  await p.locator('#files').setInputFiles({name:'skewed-paper.png',mimeType:'image/png',buffer:Buffer.from(blob,'base64')});
  assert.equal(await p.locator('[name=maxEdge]').count(),1);
  await p.locator('[name=maxEdge]').fill('128');
  if(await p.locator('[name=resampling]').count())await p.locator('[name=resampling]').selectOption('quality');
  if(await p.locator('[name=format] option[value="image/png"]').count())await p.locator('[name=format]').selectOption('image/png');
  await p.locator('#run').click();await p.locator('#download').waitFor({timeout:20000});
  const resized=await getDownload(p);assert.ok(resized.length>0);
  const original=traffic.filter(([_,u])=>u.endsWith('/resampler.mjs'));assert.ok(original.length);
  assert.equal(traffic.some(([_,u])=>/pica|squoosh|data-adapted/.test(u)),false);
  assert.equal(traffic.some(([verb,url])=>verb!=='GET'||(url.startsWith('http')&&new URL(url).origin!==new URL(base).origin)),false);
  assert.deepEqual(assetErrors,[]);assert.deepEqual(pageErrors,[]);
  const res=await context.request.get(at('engine-provenance.json'));assert.equal(res.ok(),true);
  const inv=await res.json();assert.equal(inv.firstPartyOnly,false);assert.ok(inv.bundledPackages.includes('pdf-lib'));assert.equal(inv.bundledPackages.includes('papaparse'),false);
  console.log('Original resampler requested on existing resize route; no removed assets or outside requests; dependency inventory verified');
  const narrow=await browser.newContext({viewport:{width:320,height:820}}),m=await narrow.newPage();
  await m.goto(at('engine-studio/document-scan/'));await m.locator('#files').setInputFiles({name:'small.png',mimeType:'image/png',buffer:Buffer.from(blob,'base64')});
  await m.locator('#scan-guide').waitFor();assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),320);
  await narrow.close();await context.close();
  console.log('Scanner with editable corners fits a 320 px mobile viewport.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
