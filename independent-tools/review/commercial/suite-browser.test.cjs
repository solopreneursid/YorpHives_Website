const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/',url=p=>new URL(p,base).href;
const cases=[
 ['shopify-payout-auditor',/5 payout row/,/Reference matches\s*1/,['shopify-payout-audit.zip','payout-audit.csv']],
 ['feed-change-auditor',/2 new and 1 resolved/,/Ambiguous records\s*4/,['google-feed-change-fix-list.csv']],
 ['chargeback-evidence-pack',/SAMPLE-1042.*nothing was submitted/,/Evidence files\s*2/,['chargeback-evidence-pack.zip','chargeback-review-draft.txt']],
 ['shipping-bill-auditor',/5 of 7 invoice lines need review/,/Different charges\s*1/,['shipping-bill-audit.csv','shipping-bill-exceptions.csv','shipping-bill-totals-by-currency.csv']],
 ['stock-reorder-planner',/USD 99\.00.*USD 1\.00 remains/,/SKUs with funded units\s*2/,['stock-reorder-plan.zip','purchase-list.csv']],
 ['flooring-plan-to-quote',/11 whole boxes.*USD 1294\.50/,/Measured area\s*200\.000/,['flooring-plan-quote.csv']]
];
const verifyFile=(slug,filename,ext)=>execFileSync('python3',['-c',`import csv,json,os,sys,zipfile
slug,p,ext=sys.argv[1:]
if ext=='zip':
 with zipfile.ZipFile(p) as ar:
  assert ar.testzip() is None
  assert all(not n.startswith('/') and '..' not in n.split('/') for n in ar.namelist())
  assert len(ar.namelist())>=4
  if slug=='chargeback-evidence-pack':
   assert '01-review-draft.txt' in ar.namelist()
   assert any(x.startswith('evidence/') and x.endswith('.pdf') for x in ar.namelist())
  if slug=='stock-reorder-planner':
   a=list(csv.reader(ar.read('purchase-list.csv').decode('utf-8-sig').splitlines()))
   assert len(a)==3,a
   assert {'A-100','C-300'}=={r[0] for r in a[1:]},a
elif ext=='csv':
 with open(p,encoding='utf-8-sig',newline='') as f: rows=list(csv.reader(f))
 assert len(rows)>=2
 if slug=='feed-change-auditor':
  assert any(r[0]=='New issue' and r[2]=='002' and r[3]=='gtin' for r in rows)
 if slug=='shipping-bill-auditor' and p.endswith('shipping-bill-audit.csv'):
  assert len(rows)==8
  assert any(r[0]=='4' and r[10]=='1.50' for r in rows)
 if slug=='flooring-plan-to-quote':
  assert any(r[0]=='Room' and r[3]=='100.000' for r in rows)
else:
 with open(p,encoding='utf-8-sig') as f: assert len(f.read())>40
`,slug,filename,ext],{encoding:'utf8'});

(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yh-commerce-suite-'));
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:940}});
 const page=await context.newPage(),errors=[],outside=[],failed=[];
 page.on('pageerror',e=>errors.push(e.message));
 context.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('blob:'))||r.method()!=='GET')outside.push(r.method()+' '+r.url());});
 context.on('response',r=>{if(r.status()>=400)failed.push(r.status()+' '+r.url());});
 try{
  await page.goto(base);
  const category=page.locator('[data-ys-group=business]');
  assert.equal(await category.locator('[data-ys-card]').count(),9);
  assert.equal(await page.locator('.com-directory').count(),0);
  await page.locator('[data-ft-filter=business]').click();
  assert.equal(await page.locator('[data-ys-group]:visible').count(),1);
  await page.locator('#ys-search').fill('shopify payout');
  const hit=page.locator('[data-ft-result-list] a[href$="/shopify-payout-auditor/"]');
  await hit.waitFor();
  assert.equal(await hit.count(),1);
  await page.goto(url('commercial/'));
  await page.locator('[data-ft-filter=business][aria-pressed=true]').waitFor();
  assert.equal(await page.locator('[data-ys-group]:visible').count(),1);
  assert.equal(await page.locator('[data-ys-group=business] [data-ys-card]:visible').count(),9);
  let count=0;
  for(const [slug,summary,metric,names] of cases){
   await page.goto(url('commercial/'+slug+'/'));
   const go=async()=>{
    await page.locator('#com-sample').click();
    await page.waitForFunction(()=>!document.querySelector('#com-result').hidden||!document.querySelector('#com-sample').disabled,null,{timeout:20000});
    assert.equal(await page.locator('#com-result').isVisible(),true,slug+': '+await page.locator('#com-status').textContent());
    assert.match(await page.locator('#com-summary').textContent(),/^Sample data only\./);
    assert.match(await page.locator('#com-summary').textContent(),summary);
    assert.match(await page.locator('#com-metrics').innerText(),metric);
   };
   if(slug==='shopify-payout-auditor'){
    await page.locator('#com-run').click();
    assert.match(await page.locator('#com-status').textContent(),/Choose a file/);
   }
   await go();
   const links=page.locator('#com-downloads a');
   assert.equal(await links.count(),names.length);
   for(const [i,name] of names.entries()){
    const d=page.waitForEvent('download');await links.nth(i).click();const item=await d;
    assert.equal(item.suggestedFilename(),'sample-'+name);
    const out=path.join(dir,item.suggestedFilename());await item.saveAs(out);
    verifyFile(slug,out,name.split('.').at(-1));count++;
   }
   if(slug==='shopify-payout-auditor'){
    await page.locator('#file-payouts').setInputFiles({name:'my-payouts.csv',mimeType:'text/csv',buffer:Buffer.from('Payout Date,Amount,Currency,Status\n2026-11-01,30.00,USD,paid\n')});
    await page.locator('#file-payouts-name').getByText('my-payouts.csv').waitFor();
    assert.match(await page.locator('#file-bank-name').textContent(),/No file selected/);
    assert.equal(await page.locator('#com-result').isVisible(),false);
   }
   await page.setViewportSize({width:320,height:860});await page.reload();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320,slug+' mobile');
   await page.setViewportSize({width:1440,height:940});
  }
  assert.deepEqual(failed,[]);
  assert.deepEqual(outside,[]);
  assert.deepEqual(errors,[]);
  console.log('Verified all six business workspaces, '+count+' downloaded files, sample isolation, search, mobile layout, and no file uploads.');
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
