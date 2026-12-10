const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
const vectors=[
 ['EAN13','590123412345','5901234123457'],
 ['CODE39','yard-75','YARD-75'],
 ['CODE39','ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-. $/+%','ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-. $/+%'],
 ['CODE128','Yorp12345678Hives','Yorp12345678Hives'],
 ['CODE128','1234567890123456789','1234567890123456789'],
 ['CODE128',Array.from({length:95},(_,i)=>String.fromCharCode(32+i)).join(''),Array.from({length:95},(_,i)=>String.fromCharCode(32+i)).join('')]
];
(async()=>{
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 try{
  const context=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:850}}),page=await context.newPage(),requests=[];
  context.on('request',r=>requests.push([r.method(),r.url()]));
  await page.goto(new URL('tools/barcode-generator/',base).href);
  const folder=process.env.BARCODE_QA;if(folder)await fs.mkdir(folder,{recursive:true});
  for(const [i,[format,raw]] of vectors.entries()){
   await page.locator('[name=barcodeFormat]').selectOption(format);await page.locator('[name=text]').fill(raw);
   await page.locator('#run').click();const link=page.locator('#download');await link.waitFor({timeout:15000});
   const [d]=await Promise.all([page.waitForEvent('download'),link.click()]);
   const parts=[];for await(const bytes of await d.createReadStream())parts.push(bytes);
   const png=Buffer.concat(parts);assert.equal(png.subarray(1,4).toString(),'PNG');
   if(folder)await fs.writeFile(path.join(folder,i+'.png'),png);
  }
  await page.locator('[name=barcodeFormat]').selectOption('EAN13');await page.locator('[name=text]').fill('5901234123456');
  await page.locator('#run').click();await page.getByText(/check digit is incorrect/).waitFor();
  assert.equal(await page.locator('#download').isVisible(),false);
  assert.equal(requests.some(([ver,u])=>ver!=='GET'||/jsbarcode|\/assets\/(?:data|office)\.mjs/.test(u)),false);
  if(folder)await fs.writeFile(path.join(folder,'expected.json'),JSON.stringify(vectors));
  console.log('Generated six PNGs from the existing barcode page, check-digit rejection passed, no retired vendor assets loaded.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
