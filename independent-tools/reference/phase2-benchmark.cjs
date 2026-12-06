const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {writeFile,mkdir}=require('node:fs/promises');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const base='http://127.0.0.1:8766/';
const hash=b=>createHash('sha256').update(b).digest('hex');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();await page.goto(base+'qualification.html');
  const report=await page.evaluate(async()=>{
   const {scanDocument:newScan}=await import('./scanner.mjs');
   const {scanDocument:oldScan}=await import('./legacy/wave6-scanner-core.mjs');
   const {comparePixels}=await import('./quality-metrics.mjs');
   const {compareEncoded}=await import('./smart-compress.mjs');
   const {searchableDocument}=await import('./documents.mjs');
   const {PDFDocument,rgb}=await import('./vendor/pdf-lib.mjs');
   const {qpdfProcess,advancedImage}=await import('./advanced.mjs');
   const {selectCompressedPdf,verifyCompressedPdf}=await import('./pdf-quality-gate.mjs');
   const {processPdf}=await import('./pdf.mjs');
   const rows=[],fixtures=[];
   const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
   const blob=c=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('PNG encoding failed')),'image/png'));
   const bytes=async b=>Array.from(new Uint8Array(await b.arrayBuffer()));
   const attempt=async(fn,measure)=>{const start=performance.now();try{const result=await fn();return {status:'ok',ms:Math.round(performance.now()-start),bytes:result.blob.size,...await measure(result)};}catch(e){return {status:'failed',ms:Math.round(performance.now()-start),reason:String(e?.message||e)};}};
   const normalize=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
   const distance=(a,b)=>{let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const cur=[i];for(let j=1;j<=b.length;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur;}return prev[b.length];};
   const truth='YORPHIVES TEST 123\nInvoice reference 456\nTotal amount 789';
   for(const kind of ['clean','low-contrast','small-text']){
    const c=canvas(900,300),x=c.getContext('2d');x.fillStyle=kind==='low-contrast'?'#dededb':'white';x.fillRect(0,0,c.width,c.height);x.fillStyle=kind==='low-contrast'?'#666':'#111';x.font=(kind==='small-text'?22:38)+'px sans-serif';truth.split('\n').forEach((line,i)=>x.fillText(line,30,60+i*70));
    const input=await blob(c);fixtures.push({name:'ocr-'+kind+'.png',bytes:await bytes(input),truth});
    const result=await attempt(()=>searchableDocument(input,{operation:'ocr-text'}),async r=>{const text=await r.blob.text(),a=normalize(truth),b=normalize(text);return {cer:distance([...a],[...b])/a.length,wer:distance(a.split(' '),b.split(' '))/a.split(' ').length,text};});
    rows.push({category:'ocr',fixture:kind,baseline:'literal ground truth (not a competitor)',result,accept:result.status==='ok'&&result.cer<=.10});
   }
   for(const kind of ['high-contrast','uneven-lighting','low-contrast']){
    const c=canvas(720,540),x=c.getContext('2d'),quad=[[100,80],[610,110],[590,460],[120,440]];
    x.fillStyle=kind==='low-contrast'?'#a3a3a3':'#333';x.fillRect(0,0,720,540);
    const g=x.createLinearGradient(0,0,720,540);g.addColorStop(0,kind==='low-contrast'?'#c8c8c8':'#fff');g.addColorStop(1,kind==='uneven-lighting'?'#999':'#eee');
    x.fillStyle=g;x.beginPath();quad.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();x.fillStyle='#333';x.font='28px sans-serif';for(let i=0;i<5;i++)x.fillText('YorpHives invoice '+(i+1),155,155+i*48);
    const input=await blob(c),corners=quad.map(([a,b])=>({x:a/719,y:b/539})),manual=corners.map(p=>p.x*100+','+p.y*100).join(' ');
    fixtures.push({name:'scanner-'+kind+'.png',bytes:await bytes(input),corners});
    const shape=async r=>{const b=await createImageBitmap(r.blob);try{const n=canvas(480,340),ctx=n.getContext('2d');ctx.drawImage(b,0,0,480,340);return {width:b.width,height:b.height,pixels:Array.from(ctx.getImageData(0,0,480,340).data)};}finally{b.close();}};
    const old=await attempt(()=>oldScan(input,{mode:'color',corners,format:'jpg'}),shape),current=await attempt(()=>newScan(input,{mode:'color',corners:manual}),shape),automatic=await attempt(()=>newScan(input,{mode:'color'}),shape);
    const compare=(a,b)=>a.pixels&&b.pixels?comparePixels({width:480,height:340,data:a.pixels},{width:480,height:340,data:b.pixels}):null;
    const manualSimilarity=compare(old,current),autoSimilarity=compare(current,automatic);for(const r of [old,current,automatic])delete r.pixels;
    // Different output resolutions and JPEG/PNG: size and elapsed time are descriptive, not equal-quality rankings.
    rows.push({category:'scanner',fixture:kind,baseline:'pinned earlier first-party manual scanner',old,current,automatic,manualSimilarity,autoSimilarity,accept:old.status==='ok'&&current.status==='ok'&&current.width>=450&&current.height>=300,autoAccept:automatic.status==='ok'&&automatic.width>=450&&automatic.width<=570&&automatic.height>=300&&automatic.height<=430});
   }
   for(const kind of ['digital','scanned','mixed']){
    const doc=await PDFDocument.create();
    if(kind!=='scanned'){const p=doc.addPage([600,800]);for(let i=0;i<25;i++)p.drawText('YORPHIVES DIGITAL '+i,{x:35,y:760-26*i,size:16,color:rgb(.1,.1,.1)});}
    if(kind!=='digital'){const c=canvas(800,1100),x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,800,1100);x.fillStyle='#333';x.font='26px sans-serif';for(let i=0;i<24;i++)x.fillText('Scanned document reference '+i,40,40+i*42);const image=await doc.embedPng(await (await blob(c)).arrayBuffer());doc.addPage([600,825]).drawImage(image,{x:0,y:0,width:600,height:825});}
    const input=new Blob([await doc.save({useObjectStreams:false})],{type:'application/pdf'});
    fixtures.push({name:'pdf-'+kind+'.pdf',bytes:await bytes(input)});
    const measure=async r=>({pages:(await PDFDocument.load(await r.blob.arrayBuffer())).getPageCount(),original:!!r.original,note:r.note||null,output:Array.from(new Uint8Array(await r.blob.arrayBuffer()))});
    const structural=await attempt(()=>processPdf([input],{operation:'optimize'}),measure);
    const advanced=await attempt(async()=>{const r=await qpdfProcess(input,{operation:'qpdf-compress',quality:75});return selectCompressedPdf(input,r.blob);},measure);
    for(const [name,result] of [['structural',structural],['advanced',advanced]]){if(result.output){fixtures.push({name:'pdf-'+kind+'-'+name+'.pdf',bytes:result.output});delete result.output;}}
    rows.push({category:'pdf',fixture:kind,inputBytes:input.size,baseline:'current structural pdf-lib optimization; native QPDF measured separately',structural,advanced,accept:advanced.status==='ok'&&advanced.pages===doc.getPageCount()&&advanced.bytes<=input.size&&advanced.bytes<=structural.bytes});
   }
   return {scope:'Deterministic generated fixtures, same Chromium runner. No direct commercial-service outputs.',rows,fixtures};
  });
  const dest=process.env.PHASE2_CORPUS;assert.ok(dest);await mkdir(dest,{recursive:true});report.inventory=[];
  for(const f of report.fixtures){const b=Buffer.from(f.bytes);await writeFile(join(dest,f.name),b);report.inventory.push({name:f.name,sha256:hash(b),bytes:b.length,...(f.truth?{truth:f.truth}:{}),...(f.corners?{corners:f.corners}:{})});}delete report.fixtures;
  const failures=report.rows.filter(r=>!r.accept),autoFailures=report.rows.filter(r=>r.category==='scanner'&&!r.autoAccept);
  report.summary={cases:report.rows.length,passed:report.rows.length-failures.length,failed:failures.length,automaticScannerFailures:autoFailures.map(r=>r.fixture),commercialComparisons:0};
  await writeFile(process.env.PHASE2_REPORT,JSON.stringify(report,null,2));
  console.log('PHASE TWO BENCHMARK',JSON.stringify(report.summary));
  for(const r of report.rows)console.log('PHASE TWO CASE',JSON.stringify(r));
  // Benchmark discrepancies are preserved as evidence, not suppressed or treated as release acceptance.
  if(failures.length||autoFailures.length)process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
