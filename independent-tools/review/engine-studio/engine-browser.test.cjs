const assert=require('node:assert/strict');
const {mkdir,writeFile}=require('node:fs/promises');
const {join}=require('node:path');
const {chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
const visit=(page,slug)=>page.goto(new URL('engine-studio/'+slug+'/',base).href);
async function bytes(download){const chunks=[];for await(const c of await download.createReadStream())chunks.push(c);return Buffer.concat(chunks);}
async function download(page,id){const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#'+id).click()]);return bytes(file);}
async function photo(page,name,w,h,color){
 const data=await page.evaluate(({w,h,color})=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');
  if(color==='noise'){
   const d=ctx.createImageData(w,h);let s=43741;
   for(let i=0;i<d.data.length;i+=4){for(let j=0;j<3;j++){s=(Math.imul(s,1664525)+1013904223)>>>0;d.data[i+j]=s>>>24;}d.data[i+3]=i<d.data.length/4?0:255;}
   ctx.putImageData(d,0,0);
  }else{ctx.fillStyle=color;ctx.fillRect(0,0,w,h);}
  return c.toDataURL('image/png').split(',')[1];
 },{w,h,color});
 return {name,mimeType:'image/png',buffer:Buffer.from(data,'base64')};
}
(async()=>{
 const b=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 try{
  const context=await b.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
  const pages=await context.newPage(),errors=[],writes=[];
  pages.on('pageerror',error=>errors.push(error.message));
  const localOrigin=new URL(base).origin;
  context.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||(/^https?:/.test(r.url())&&new URL(r.url()).origin!==localOrigin))writes.push(r.url());});
  await pages.goto(base);
  assert.equal(await pages.locator('#engine-studio :is(.ft-engine-card,.ga-feature-card)').count(),8);
  await pages.locator('#ys-search').fill('Image Fit');await pages.locator('[data-ft-result-list] a[href$="/engine-studio/image-fit/"]').first().waitFor();
  await pages.locator('[data-ft-result-list] a[href$="/engine-studio/image-fit/"]').first().click();
  await pages.getByRole('heading',{name:'Image Fit',exact:true}).waitFor();
  const noise=await photo(pages,'transparent-noise.png',300,220,'noise');
  await pages.locator('#files').setInputFiles(noise);await pages.locator('#target').fill('12');
  await pages.locator('#run').click();await pages.locator('#result:visible').waitFor({timeout:30000});
  assert.match(await pages.locator('#result-title').textContent(),/Ready/);
  const webp=await download(pages,'download');
  assert.equal(webp.subarray(8,12).toString(),'WEBP');assert.ok(webp.length<=12*1024);
  const transparent=await pages.evaluate(async ()=>{
   // Use the Blob-backed preview already presented by the engine rather than network.
   const img=document.querySelector('#detail img');await img.decode();
   const s=document.createElement('canvas');s.width=img.naturalWidth;s.height=img.naturalHeight;
   const c=s.getContext('2d');c.drawImage(img,0,0);return c.getImageData(0,0,1,1).data[3];
  });
  assert.equal(transparent,0);
  await pages.locator('#format').selectOption('image/png');
  await pages.locator('#target').fill('1');
  await pages.getByRole('checkbox',{name:'Resize if needed to meet the limit'}).uncheck();
  await pages.locator('#run').click();await pages.locator('#result:visible').waitFor({timeout:30000});
  assert.match(await pages.locator('#result-title').textContent(),/not met/);
  console.log('Image Fit: WebP '+webp.length+' bytes <= 12 KiB, alpha preserved; explicit PNG over-budget state passed');

  await visit(pages,'photo-pdf');
  const red=await photo(pages,'red-portrait.png',140,280,'#ed2626'),blue=await photo(pages,'blue-landscape.png',300,140,'#1646e2');
  await pages.locator('#files').setInputFiles([red,blue]);
  await pages.getByRole('button',{name:'Move page 2 up',exact:true}).click();
  assert.match(await pages.locator('#queue li').first().textContent(),/blue-landscape/);
  await pages.locator('#run').click();await pages.locator('#result:visible').waitFor({timeout:30000});
  const pdf=await download(pages,'download');
  assert.match(pdf.toString('latin1',0,1200),/%PDF-1\.4/);assert.match(pdf.toString('latin1'),/\/Count 2/);
  assert.match(pdf.toString('latin1'),/\/MediaBox \[0 0 841\.89 595\.28\]/);
  assert.match(pdf.toString('latin1'),/\/MediaBox \[0 0 595\.28 841\.89\]/);
  if(process.env.ENGINE_QA){await mkdir(process.env.ENGINE_QA,{recursive:true});await writeFile(join(process.env.ENGINE_QA,'photos.pdf'),pdf);}
  console.log('Photo to PDF: downloaded '+pdf.length+' bytes in selected page order with mixed orientations');

  await visit(pages,'data-clean');
  await pages.locator('#files').setInputFiles({name:'qa.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Amount\r\n Alice , -12.5\r\nAlice,-12.5\r\n,\r\n"=1+2",00123\r\n')});
  await pages.locator('#run').click();await pages.locator('#result:visible').waitFor();
  const csv=(await download(pages,'download')).toString('utf8');
  assert.equal(csv,'\uFEFFName,Amount\r\nAlice,-12.5\r\n\'=1+2,00123\r\n');
  const report=JSON.parse((await download(pages,'report')).toString());
  assert.equal(report.outputRows,2);assert.equal(report.duplicatesRemoved,1);assert.equal(report.protectedCells,1);
  assert.equal(report.blankRemoved,1);assert.equal(report.columns[1].uniqueNonblank,2);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log('CSV Cleanroom: cleaned output and profile verified, no file uploads or external requests');

  const phone=await b.newContext({viewport:{width:320,height:850}}),mobile=await phone.newPage();
  for(const slug of ['image-fit','photo-pdf','data-clean','document-scan']){
   await visit(mobile,slug);
   await mobile.locator('#drop').waitFor();
   assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  await phone.close();await context.close();
  console.log('All four workspaces fit a 320 px mobile viewport.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
