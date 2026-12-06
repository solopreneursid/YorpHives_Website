const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),violations=[];
  page.on('pageerror',e=>violations.push(e.message));
  await page.goto('http://127.0.0.1:8771/');
  const result=await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#333';x.fillRect(0,0,640,480);x.fillStyle='white';x.beginPath();x.moveTo(90,70);x.lineTo(550,100);x.lineTo(520,410);x.lineTo(120,390);x.closePath();x.fill();
   const file=await new Promise(r=>c.toBlob(r,'image/png'));
   const {scanDocument}=await import('./scanner.mjs');const results=[];
   for(const options of [{mode:'gray'},{mode:'bw',corners:'14,15 86,21 81,85 19,81'}]){const result=await scanDocument(file,options);const b=await createImageBitmap(result.blob);results.push({width:b.width,height:b.height,type:result.blob.type});b.close();}
   return results;
  });
  assert.equal(result.length,2);for(const r of result){assert.equal(r.type,'image/png');assert.ok(r.width>350&&r.width<520&&r.height>260&&r.height<380);}
  assert.deepEqual(violations,[]);console.log('STRICT CSP SOURCE-BUILT OPENCV SCAN PASSED',JSON.stringify(result));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
