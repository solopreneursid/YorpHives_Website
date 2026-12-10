const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
const url=p=>new URL(p,base).href;
const file=(name,mimeType,buffer)=>({name,mimeType,buffer:Buffer.from(buffer)});
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yh-studio-browser-'));
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}});
 const page=await context.newPage();const errors=[],outside=[];
 for(const p of [page])p.on('pageerror',e=>errors.push(e.message));
 context.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:')||r.method()!=='GET')outside.push(r.method()+' '+r.url());});
 const run=async p=>{
  await p.locator('#run').click();
  await p.waitForFunction(()=>!document.querySelector('#result').hidden||!document.querySelector('#run').disabled,null,{timeout:40000});
  if(!await p.locator('#result').isVisible())throw Error(await p.locator('#progress').textContent());
 };
 const download=async(p,name)=>{
  const d=p.waitForEvent('download');await p.locator('#download').click();const dest=path.join(dir,name);await (await d).saveAs(dest);return dest;
 };
 const usePy=(src,p)=>JSON.parse(execFileSync('python3',['-c',src,p],{encoding:'utf8'}));
 try{
  await page.goto(base);
  for(const [search,slug] of [['batch image fit','batch-image-fit'],['compare csv','csv-reconcile'],['trim wav','wav-audio']]){
   await page.locator('#ys-search').fill(search);
   await page.locator('[data-ft-result-list] a[href$="/'+slug+'/"]').waitFor();
  }
  await page.locator('#ys-search').fill('');
  const png=await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=320;c.height=210;const ctx=c.getContext('2d'),d=ctx.createImageData(c.width,c.height);
   let s=4717;for(let i=0;i<d.data.length;i+=4){for(let j=0;j<3;j++){s=(Math.imul(s,1664525)+1013904223)>>>0;d.data[i+j]=s>>>24;}d.data[i+3]=255;}
   ctx.putImageData(d,0,0);return c.toDataURL('image/png').split(',')[1];
  });
  const img=file('busy-photo.png','image/png',Buffer.from(png,'base64'));
  await page.locator('#yp-input').setInputFiles([img,img]);
  const [batch]=await Promise.all([context.waitForEvent('page'),page.getByRole('button',{name:'Batch Image Fit',exact:true}).click()]);
  batch.on('pageerror',e=>errors.push(e.message));
  await batch.waitForURL('**/batch-image-fit/');await batch.locator('#queue li').nth(1).waitFor();
  assert.equal(await batch.evaluate(()=>window.opener),null);
  await batch.locator('#format').selectOption('image/jpeg');await run(batch);
  assert.match(await batch.locator('#overview').textContent(),/2 within limit/);assert.equal(await batch.locator('.aw-samples img').count(),2);
  const fitted=await download(batch,'fit.zip');
  const verifyBatch=`import json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as ar:
 assert ar.testzip() is None
 r=json.loads(ar.read('image-fit-report.json'))
 for item in r['rows']:
  if item.get('archivePath'):
   assert len(ar.read(item['archivePath']))==item['outputBytes']
 print(json.dumps([r['within'],r['over'],r['included'],ar.namelist(),[r['rows'][0]['outputBytes'],r['rows'][0]['targetBytes']]]))`;
  const fit=usePy(verifyBatch,fitted);
  assert.deepEqual(fit.slice(0,3),[2,0,2]);assert.ok(fit[4][0]<=fit[4][1]);assert.ok(fit[3].includes('within-target/01-busy-photo.jpg'));
  await batch.locator('#format').selectOption('image/png');await batch.locator('#target').fill('1');await batch.locator('[name=allowResize]').uncheck();
  await run(batch);const strict=usePy(verifyBatch,await download(batch,'strict.zip'));
  assert.deepEqual(strict.slice(0,4),[0,2,0,['image-fit-report.json']]);
  await batch.locator('[name=includeOver]').check();await run(batch);
  const over=usePy(verifyBatch,await download(batch,'opt-in.zip'));assert.equal(over[2],2);assert.ok(over[3].includes('over-target/01-busy-photo.png'));
  await batch.close();
  const before=file('before.csv','text/csv','ID,Name,Amount\n01,A,12\n02,B,30\n03,C,40\n03,Duplicate,41\n04,Old,50\n');
  const after=file('after.tsv','text/tab-separated-values','id\tName\tAmount\n01\tA\t12\n02\tB\t=10+22\n03\tC\t40\n05\tNew\t55\n');
  await page.goto(url('engine-studio/csv-reconcile/'));
  await page.locator('#earlier').setInputFiles(before);await page.locator('#later').setInputFiles(after);
  await page.waitForFunction(()=>document.querySelector('#key').value==='id');await run(page);
  assert.match(await page.locator('#overview').textContent(),/1 added.*1 removed.*1 changed.*1 unchanged.*3 conflict rows/);
  const csvOut=await download(page,'reconcile.zip');
  assert.deepEqual(usePy(`import json,sys,zipfile,csv
with zipfile.ZipFile(sys.argv[1]) as ar:
 def rows(p): return list(csv.reader(ar.read(p).decode('utf-8-sig').splitlines()))
 print(json.dumps([rows('added.csv')[1][0],rows('removed.csv')[1][0],rows('changed-cells.csv')[1],len(rows('key-conflicts.csv'))-1]))`,csvOut),['05','04',['02','Amount','30',"'=10+22"],3]);
  const clips=path.join(dir,'clips');
  await fs.mkdir(clips);
  execFileSync('python3',['-c',`import sys,os,wave,struct
for name,s in [('positive',10000),('negative',-12000)]:
 with wave.open(os.path.join(sys.argv[1],name+'.wav'),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(struct.pack('<h',s)*8000)`,clips]);
  await page.goto(url('engine-studio/wav-audio/'));
  await page.locator('#files').setInputFiles(['positive.wav','negative.wav'].map(x=>path.join(clips,x)));
  await page.locator('#input-wave').waitFor();await page.getByRole('button',{name:'Move negative.wav up'}).click();
  await page.waitForFunction(()=>!document.querySelector('#run').disabled);
  await page.locator('#crossfade').fill('0.25');await page.locator('#start').fill('0.10');await page.locator('#end').fill('1.60');await page.locator('#fade').fill('0.05');await page.locator('[name=normalize]').check();
  await run(page);await page.locator('#listen').waitFor();
  assert.match(await page.locator('#overview').textContent(),/1\.50 seconds/);
  const audio=await download(page,'rendered.wav');
  const checks=usePy(`import json,sys,wave,struct
with wave.open(sys.argv[1],'rb') as w:
 n=w.getnframes(); s=struct.unpack('<'+'h'*n,w.readframes(n))
 print(json.dumps([w.getframerate(),w.getnchannels(),n,s[0],s[-1],min(s),max(s)]))`,audio);
  assert.deepEqual(checks,[8000,1,12000,0,0,-29204,24337]);
  for(const slug of ['batch-image-fit','csv-reconcile','wav-audio']){
   await page.setViewportSize({width:320,height:850});await page.goto(url('engine-studio/'+slug+'/'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  console.log('PASS: checked file handoff, exact ZIP sizes and over-limit policy, CSV reconciliation, WAV duration/crossfade/trimming, search and mobile; no outbound requests.');
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
