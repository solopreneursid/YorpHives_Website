const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const base=process.env.REVIEW_URL||'http://127.0.0.1:8768/',url=s=>new URL(s,base).href;
const corrected=process.env.ACCURACY_FIXED==='1';
const csv=(name,text)=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function extract(file,kind,inside=''){
 const s=execFileSync('python3',['-c',`import csv,hashlib,io,json,sys,zipfile
p,kind,name=sys.argv[1:]
if kind=='csv':
 with open(p,encoding='utf-8-sig',newline='') as f: print(json.dumps(list(csv.DictReader(f))))
else:
 with zipfile.ZipFile(p) as a:
  assert a.testzip() is None
  if kind=='digest': print(json.dumps({x:hashlib.sha256(a.read(x)).hexdigest() for x in a.namelist()}))
  elif kind=='text': print(json.dumps(a.read(name).decode('utf-8-sig')))
  else: print(json.dumps(list(csv.DictReader(io.StringIO(a.read(name).decode('utf-8-sig'))))))
`,file,kind,inside],{encoding:'utf8'});
 return JSON.parse(s);
}
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yh-outcomes-'));
 const browser=await chromium.launch(process.env.PW_CHROMIUM_PATH?{executablePath:process.env.PW_CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
 const context=await browser.newContext({viewport:{width:1280,height:890},acceptDownloads:true}),page=await context.newPage();
 const outbound=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 context.on('request',r=>{if((!r.url().startsWith(base)&&!r.url().startsWith('blob:'))||r.method()!=='GET')outbound.push(r.url());});
 const open=slug=>page.goto(url('commercial/'+slug+'/'));
 const load=(slot,payload)=>page.locator('#file-'+slot).setInputFiles(payload);
 const fill=(field,v)=>page.locator('#field-'+field).fill(v);
 const sel=(field,v)=>page.locator('#field-'+field).selectOption(v);
 const metric=async name=>page.locator('.com-metric').filter({has:page.getByText(name,{exact:true})}).locator('dd').textContent();
 const run=async()=>{
  await page.locator('#com-run').click();
  await page.waitForFunction(()=>!document.querySelector('#com-result').hidden||!document.querySelector('#com-run').disabled,null,{timeout:15000});
  assert.ok(await page.locator('#com-result').isVisible(),await page.locator('#com-status').textContent());
 };
 const get=async name=>{
  const waiting=page.waitForEvent('download'),a=page.locator('#com-downloads a[download="'+name+'"]');
  await a.click();const d=await waiting,dest=path.join(dir,name);await d.saveAs(dest);return dest;
 };
 try{
  await open('shopify-payout-auditor');
  await load('payouts',csv('independent-payouts.csv','Payout Date,Status,Charges,Refunds,Adjustments,Fees,Total,Currency,Bank Reference\n2026-10-02,Deposited,128.76,-10,-3.25,-6.75,108.76,USD,BANK-A123\n2026-10-03,Deposited,26,0,0,-1,25,USD,\n'));
  await load('bank',csv('independent-bank.csv','Posting Date,Credit,Currency,Bank Reference,Description\n2026-10-03,108.76,USD,BANK-A123,Shopify credit\n2026-10-04,25,USD,,unnamed credit\n2026-10-05,25,USD,,unnamed credit\n2026-10-04,25,EUR,,different currency\n'));
  await run();assert.equal(await metric('Reference matches'),'1');assert.equal(await metric('Needs review'),'1');assert.equal(await metric('Unassigned credits'),'3');
  const bank=extract(await get('payout-audit.csv'),'csv');
  assert.equal(bank[0]['Payout total'],'108.76');assert.equal(bank[0]['Bank credit'],'108.76');assert.equal(bank[0]['Calendar-day lag'],'1');
  assert.equal(bank[0]['Shopify fees'],'-6.75');assert.equal(bank[1]['Bank CSV record'],'3 / 4');assert.equal(bank[1]['Bank credit'],'');assert.match(bank[1].Outcome,/Review/);
  console.log('Payout: exact 108.76 linked one day later; three other credits left unassigned.');
  await open('feed-change-auditor');
  const h='id,title,description,link,image_link,availability,price,gtin,availability_date\n';
  await load('earlier',csv('past.csv',h+'0007,,Desk mat,https://example.org/mat,https://example.org/mat.png,in_stock,50.00 USD,4006381333931,\n0008,Desk lamp,Lamp,https://example.org/lamp,https://example.org/lamp.png,in_stock,75.00 USD,4006381333931,\n'));
  await load('later',csv('current.csv',h+'0007,Desk mat,Desk mat,https://example.org/mat,https://example.org/mat.png,out_of_stock,51.25 USD,4006381333932,\n0008,Desk lamp,Lamp,https://example.org/lamp,https://example.org/lamp.png,preorder,75.00 ZZZ,4006381333931,not-a-date\n'));
  await run();assert.equal(await metric('New issues'),corrected?'3':'1');assert.equal(await metric('Resolved issues'),'1');
  const change=extract(await get('google-feed-change-fix-list.csv'),'csv');
  assert.ok(change.some(r=>r.Status==='Resolved issue'&&r['Product ID']==='0007'&&r.Field==='title'));
  assert.ok(change.some(r=>r.Status==='New issue'&&r['Product ID']==='0007'&&r.Field==='gtin'));
  assert.ok(change.some(r=>r['Product ID']==='0007'&&r['Earlier value']==='50.00 USD'&&r['Later value']==='51.25 USD'));
  assert.equal(change.some(r=>r.Status==='New issue'&&r['Product ID']==='0008'&&r.Field==='availability_date'),corrected);
  assert.equal(change.some(r=>r.Status==='New issue'&&r['Product ID']==='0008'&&r.Field==='price'),corrected);
  console.log('Feed: preserved zero-padded SKU, detected title/GTIN/price changes; date and currency '+(corrected?'rejected':'false negatives reproduced')+'.');
  await open('chargeback-evidence-pack');
  const facts='2026-11-03 — Customer received one item.\n2026-11-04 — Zoë requested a duplicate-charge review. Refund not confirmed.';
  await sel('reason','duplicate');await fill('orderRef','QA-D42');await fill('paymentDate','2026-11-03');
  await fill('deadline','2026-11-02');await fill('timeline',facts);
  const realReceipt=execFileSync('python3',['-c',`import io,sys
from reportlab.pdfgen.canvas import Canvas
f=io.BytesIO();c=Canvas(f);c.drawString(50,700,'INDEPENDENT QA FIXTURE - NOT REAL EVIDENCE');c.save();sys.stdout.buffer.write(f.getvalue())
`]);
  await load('purchase',{name:'qa-receipt.pdf',mimeType:'application/pdf',buffer:realReceipt});
  await run();assert.equal(await metric('Evidence files'),'1');assert.equal(await metric('Suggested types without a file'),'1');
  const evidence=await get('chargeback-evidence-pack.zip'),summary=extract(evidence,'text','01-review-draft.txt'),sha=extract(evidence,'digest');
  assert.ok(summary.includes(facts));assert.match(summary,/QA-D42/);assert.match(summary,/2026-11-02/);
  assert.equal((await page.locator('#com-warnings').textContent()).includes('earlier than the payment date'),corrected);
  assert.equal(summary.includes('earlier than the payment date'),corrected);
  assert.equal(sha['evidence/purchase/01-qa-receipt.pdf'],digest(realReceipt));
  assert.equal(Object.keys(sha).filter(k=>k.startsWith('evidence/')).length,1);
  console.log('Evidence: exact supplied text, deadline and receipt preserved; missing second proof flagged, none invented.');
  await open('shipping-bill-auditor');
  await load('invoice',csv('qa-invoice.csv','invoice_id,line_id,tracking_number,service,zone,charge_code,currency,charged_amount,billed_weight,expected_billed_weight\nINV-QA,1,0003,Ground,05,BASE,USD,20.01,8,7.5\nINV-QA,2,0004,Ground,05,CREDIT,USD,-2.10,,\n'));
  await load('rates',csv('qa-rates.csv','service,zone,charge_code,currency,expected_amount,min_billed_weight,max_billed_weight\nGround,05,BASE,USD,12.30,0,5\nGround,05,BASE,USD,18.50,5.000001,10\nGround,05,CREDIT,USD,-2.10,,\n'));
  await run();assert.equal(await metric('Different charges'),'1');assert.equal(await metric('Weight concerns'),'1');
  const invoice=extract(await get('shipping-bill-audit.csv'),'csv');
  assert.equal(invoice[0]['Tracking number'],'0003');assert.equal(invoice[0]['Expected amount at billed weight'],'18.50');
  assert.equal(invoice[0]['Charge variance (charged minus expected)'],'1.51');assert.equal(invoice[1]['Charge variance (charged minus expected)'],'0.00');
  console.log('Shipping: 20.01 less 18.50 = 1.51, 0.50 weight discrepancy, exact negative credit.');
  await open('stock-reorder-planner');
  await load('stock',csv('qa-stock.csv','sku,name,on_hand,on_order,lead_days,unit_cost,case_pack,moq,currency,sold_units\n000A,Fast,10,2,4,1.15,6,12,USD,80\n000B,Slow,1,0,3,2.00,4,8,USD,20\n'));
  await fill('history_days','20');await fill('safety_days','2');await fill('coverage_days','8');await fill('budget','60.00');
  await run();assert.equal(await metric('Planned spend'),'USD 58.50');assert.equal(await metric('Budget remaining'),'USD 1.50');
  const sku=extract(await get('stock-reorder-plan.zip'),'zipcsv','all-skus.csv');
  assert.equal(sku[0].sku,'000B');
  const a=sku.find(r=>r.sku==='000A'),b=sku.find(r=>r.sku==='000B');
  assert.equal(a.reorder_point,'24');assert.equal(a.target_units,'56');assert.equal(a.planned_units,'30');
  assert.equal(b.recommended_units,'12');assert.equal(b.planned_units,'12');
  // B runs out in 1 day against a lead time of 3 (slack −2); A has 3
  // days of stock with timely inbound and 4 days lead (slack −1).
  // B first: 12 × 2.00 = 24.00. 30 × 1.15 uses 34.50 of the 36.00 remaining.
  console.log('Stock: 12 priority units at 2.00 + 30 case-packed units at 1.15 = 58.50; 1.50 budget left.');
  await open('flooring-plan-to-quote');
  await page.getByRole('button',{name:'Add rectangular room'}).click();
  await page.getByLabel('Rectangular room 1 name',{exact:true}).fill('Independent room');
  await page.getByLabel('Rectangular room 1 length',{exact:true}).fill('12.5');
  await page.getByLabel('Rectangular room 1 width',{exact:true}).fill('9.2');
  await fill('waste','12');await fill('coverage','22');await fill('boxPrice','47.25');await fill('laborRate','2.15');
  await run();
  assert.equal(await metric('Measured area'),'115.000 ft²');assert.equal(await metric('With waste'),'128.800 ft²');assert.equal(await metric('Whole boxes'),'6');assert.equal(await metric('Estimated total'),'USD 530.75');
  const floor=extract(await get('flooring-plan-quote.csv'),'csv');
  assert.ok(floor.some(r=>r.Section==='Room'&&r.Item==='Independent room'&&r.Quantity==='115.000'));
  console.log('Flooring: 115 ft², 128.8 ft² after waste, 6 boxes, 530.75 for materials and labor.');
  await page.getByLabel('Rectangular room 1 length',{exact:true}).fill('10.001');
  await page.getByLabel('Rectangular room 1 width',{exact:true}).fill('2.499');
  await fill('waste','0');await fill('coverage','24.992');await fill('boxPrice','50.00');await fill('laborRate','20.00');
  await run();assert.equal(await metric('Whole boxes'),corrected?'2':'1');assert.equal(await metric('Estimated total'),corrected?'USD 599.85':'USD 549.84');
  console.log('Flooring boundary (24.992499 ft² at 24.992 ft² per box): '+(corrected?'2 boxes, 599.85 total':'v9 incorrectly returned 1 box, 549.84 total')+'.');
  assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
  console.log('Accuracy browser cases passed: independent custom inputs and checked files, no outgoing requests.');
 }finally{await browser.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
