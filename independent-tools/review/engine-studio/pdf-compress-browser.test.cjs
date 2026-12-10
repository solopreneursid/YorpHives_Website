const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const fixtures=process.env.PDF_QA,base=process.env.REVIEW_URL||'http://127.0.0.1:8768/';
const url=p=>new URL(p,base).href;
const read=(name,p)=>execFileSync(name,p,{encoding:'utf8'});
const file=name=>path.join(fixtures,name+'.pdf');
function inspectIndependent(src,dest,outputMode){
 const text=x=>read('pdftotext',['-layout',x,'-']);
 assert.equal(text(src),text(dest));assert.match(text(dest),/SELECTABLE TEXT - PAGE 2/);
 const out=JSON.parse(read('python3',['-c',`import fitz, json, sys
def inspect(path):
 with fitz.open(path) as d:
  def render(p):
   x=p.get_pixmap(matrix=fitz.Matrix(.45,.45))
   return [sum(x.samples[j::3])//(x.width*x.height) for j in range(3)]
  return [len(d),[list(p.rect) for p in d],d.get_toc(),[[z.get('uri') for z in p.get_links()] for p in d],d.metadata['title'],[render(p) for p in d]]
print(json.dumps([inspect(x) for x in sys.argv[1:]]))`,src,dest]));
 assert.deepEqual(out[0].slice(0,5),out[1].slice(0,5),'layout, bookmarks, links and title must survive');
 for(const [i,c] of out[0][5].entries())for(const [j,v] of c.entries())assert.ok(Math.abs(v-out[1][5][i][j])<=3,'unexpected color shift');
 const before=read('pdfimages',['-list',src]),after=read('pdfimages',['-list',dest]);
 assert.match(before,/2200\s+1550/);
 if(outputMode==='lossless'){
  assert.match(after,/2200\s+1550/);
  const result=read('python3',['-c',`import fitz,hashlib,json,sys
def pix(p):
 with fitz.open(p) as d:return [hashlib.sha256(x.get_pixmap().samples).hexdigest() for x in d]
print(json.dumps(pix(sys.argv[1])==pix(sys.argv[2])))`,src,dest]);
  assert.equal(JSON.parse(result),true,'lossless output renders pixel-identically');
 } else {
  const row=after.split('\n').find(l=>l.trim().startsWith('1 '));
  const w=Number(row?.trim().split(/\s+/)[3]);assert.ok(w>0&&w<=1800,'image really downsized inside the PDF');
 }
}
(async()=>{
 assert.ok(fixtures,'Set PDF_QA to the directory created by pdf-qa-fixtures.py');
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}});
 const page=await context.newPage(),errors=[],outside=[];
 context.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('blob:'))||r.method()!=='GET')outside.push(r.method()+' '+r.url());});
 context.on('page',pg=>pg.on('pageerror',e=>errors.push(e.message)));
 page.on('pageerror',e=>errors.push(e.message));
 const goto=pg=>pg.goto(url('engine-studio/pdf-compress/'));
 async function compress(pg,input,mode,{handoff=false}={}){
  if(!handoff){await goto(pg);await pg.locator('#files').setInputFiles(file(input));}
  await pg.locator('#mode').selectOption(mode);
  await pg.locator('#run').click();
  await pg.waitForFunction(()=>!document.querySelector('#result').hidden||!document.querySelector('#run').disabled,null,{timeout:75000});
  assert.ok(await pg.locator('#result').isVisible(),await pg.locator('#progress').textContent());
  assert.ok(await pg.locator('#download').isVisible(),await pg.locator('#summary').textContent());
  const d=pg.waitForEvent('download');await pg.locator('#download').click();const output=file(input+'-'+mode+'-browser');await(await d).saveAs(output);
  const [old,n]=await Promise.all([fs.stat(file(input)),fs.stat(output)]);assert.ok(n.size<old.size);
  if(mode!=='lossless'){assert.ok(n.size<old.size*.45,'photo-heavy fixture should compress substantially');assert.match(await pg.locator('#summary').textContent(),/2 photos recompressed/);}
  inspectIndependent(file(input),output,mode);
  console.log('Verified with Poppler and MuPDF:',input,mode,old.size,'→',n.size,'bytes');
  return [old.size,n.size];
 }
 try{
  await page.goto(base);await page.locator('#ys-search').fill('compress pdf');
  await page.locator('[data-ft-result-list] a[href$="/pdf-compress/"]').waitFor();await page.locator('#ys-search').fill('');
  await page.locator('#yp-input').setInputFiles(file('mixed-classic'));
  const [tab]=await Promise.all([context.waitForEvent('page'),page.getByRole('button',{name:'Compress PDF',exact:true}).click()]);
  await tab.waitForURL('**/pdf-compress/');await tab.locator('#queue li').waitFor();assert.equal(await tab.evaluate(()=>window.opener),null);
  await compress(tab,'mixed-classic','balanced',{handoff:true});await tab.close();
  await compress(page,'mixed-streams','smaller');
  await compress(page,'mixed-classic','lossless');
  for(const [name,err] of [['encrypted',/encrypted/],['incremental',/incremental/],['signable',/signature/]]){
   await goto(page);await page.locator('#files').setInputFiles(file(name));await page.locator('#run').click();
   await page.waitForFunction(()=>!document.querySelector('#run').disabled);
   assert.match(await page.locator('#progress').textContent(),err);
   assert.equal(await page.locator('#result').isVisible(),false);
  }
  await goto(page);await page.locator('#files').setInputFiles(file('compact'));await page.locator('#run').click();await page.locator('#result').waitFor();
  assert.match(await page.locator('#summary').textContent(),/Keep the original/);
  assert.equal(await page.locator('#download').isVisible(),false);
  await page.setViewportSize({width:320,height:800});await goto(page);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  console.log('PDF browser checks passed: protected inputs unchanged, no larger output, no file uploads, 320 px mobile layout.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
