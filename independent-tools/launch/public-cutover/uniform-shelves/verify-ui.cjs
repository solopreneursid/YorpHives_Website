const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.argv[2]),mode=process.argv[3]||'candidate';
const pages=JSON.parse(fs.readFileSync(path.join(root,'.well-known/yorphives-release.json'))).assets;
const widths=process.argv.slice(4).map(Number);
const out=process.env.OUTPUT_DIR||process.cwd();
const origin='https://yorphives.com';
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',mjs:'application/javascript',js:'application/javascript',json:'application/json',svg:'image/svg+xml',woff2:'font/woff2',webp:'image/webp',png:'image/png',wasm:'application/wasm'};
const browserArgs=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'];
let b;
const geturl=f=>'/'+f.replace(/index\.html$/,'');
const closeEnough=(values,tolerance=1)=>Math.max(...values)-Math.min(...values)<=tolerance;
async function context(width,config={}){
 const c=await b.newContext({viewport:{width,height:850},acceptDownloads:true,reducedMotion:'reduce',...config});
 await c.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin||/\/api\/(?:insights|analytics)/.test(u.pathname))return route.abort();
   if(mode==='live'){
    try{
     const r=await fetch(u,{signal:AbortSignal.timeout(12000)});const h={};
     for(const k of ['content-type','content-security-policy','x-robots-tag'])if(r.headers.get(k))h[k]=r.headers.get(k);
     return route.fulfill({status:r.status,headers:h,body:Buffer.from(await r.arrayBuffer())});
    }catch{return route.abort();}
   }
   const bare=u.pathname.slice(1), extensions=['','index.html','.html','/index.html'];
   const f=extensions.map(ext=>path.join(root,bare+ext)).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
   if(!f)return route.fulfill({status:404,body:'not found'});
   return route.fulfill({status:200,body:fs.readFileSync(f),headers:{'content-type':types[path.extname(f).slice(1)]||'application/octet-stream','content-security-policy':"default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:"}});
 });
 return c;
}
async function verifyDirectory(width){
 const c=await context(width,{hasTouch:width<600,isMobile:width<600});const p=await c.newPage();const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.goto(origin+'/tools/',{waitUntil:'domcontentloaded'});await p.waitForSelector('#st-business-cards[tabindex="0"]');
 await p.evaluate(()=>document.fonts.ready);
 const l=p.locator('#st-business-cards');const section=p.locator('[data-ys-group=business]');const next=section.locator('[data-sh-next]'),prev=section.locator('[data-sh-prev]');
 const stats=await p.evaluate(()=>{
  const rails=[...document.querySelectorAll('[data-shelf-list]')].filter(n=>n.clientWidth).map(n=>({id:n.id,
   viewport:n.clientWidth,scroll:n.scrollWidth,rows:[...n.children].map(c=>{const r=c.getBoundingClientRect();return {w:r.width,h:r.height,top:r.top,id:c.id};})}));
  const textFit=[...document.querySelectorAll('.ys-card,.ga-feature-card,.ft-engine-card,.fp-added [data-shelf-list]>a')].flatMap(c=>{
    const rect=c.getBoundingClientRect();
    return [...c.querySelectorAll(':scope :is(h3,p,strong,small)')].filter(n=>!n.closest('dialog')&&n.getClientRects().length).map(t=>{
      const r=t.getBoundingClientRect();
      return [t.textContent,r.bottom<=rect.bottom-3&&r.right<=rect.right+2];
    });
  });
  return {pageWidth:document.documentElement.scrollWidth,windowWidth:innerWidth,rails,textFit};
 });
 assert.ok(stats.pageWidth<=stats.windowWidth+1,'page overflows horizontally: '+JSON.stringify(stats).slice(0,200));
 for(const rail of stats.rails){
  assert.ok(closeEnough(rail.rows.map(r=>r.w)),rail.id+' uneven widths');
  assert.ok(closeEnough(rail.rows.map(r=>r.h)),rail.id+' uneven heights '+JSON.stringify(rail.rows));
  assert.ok(closeEnough(rail.rows.map(r=>r.top)),rail.id+' wrapped to a new row');
 }
 const major=stats.rails.filter(r=>r.id==='sh-feature'||r.id==='st-business-cards'||r.id.match(/^sh-(?:codes|pdf|text|data|files|images)$/)).flatMap(r=>r.rows);
 assert.ok(closeEnough(major.map(r=>r.h))&&closeEnough(major.map(r=>r.w)),'main card shapes differ across sections');
 const fails=stats.textFit.filter(([,ok])=>!ok).map(([t])=>t);assert.deepEqual(fails,[],'text clipped');
 assert.equal(await l.locator(':scope > article').count(),9);
 assert.equal(await l.locator(':scope > [hidden]').count(),0);
 assert.equal(await prev.getAttribute('aria-disabled'),'true');
 await section.scrollIntoViewIfNeeded();
 const dimensions=()=>section.evaluate(n=>({h:n.offsetHeight,next:n.nextElementSibling.getBoundingClientRect().top+scrollY}));
 const before=await dimensions();
 await next.click(); await p.waitForFunction(()=>document.querySelector('#st-business-cards').scrollLeft>40);
 await prev.click(); await p.waitForFunction(()=>document.querySelector('#st-business-cards').scrollLeft<3);
 await l.focus();
 await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>document.querySelector('#st-business-cards').scrollLeft>40);
 await p.keyboard.press('End');await p.waitForFunction(()=>document.querySelector('[aria-controls=st-business-cards][data-sh-next]').getAttribute('aria-disabled')==='true');
 assert.equal(await p.locator('#ys-flooring-plan-to-quote').evaluate(n=>n.getBoundingClientRect().right<=n.parentElement.getBoundingClientRect().right+3),true,'last card reachable');
 await p.keyboard.press('Home');await p.waitForFunction(()=>document.querySelector('#st-business-cards').scrollLeft<3);
 assert.deepEqual(await dimensions(),before,'shelf changes vertical layout while scrolling');
 if(width===390||width===1536){
   await p.locator('#ys-group-business').evaluate(h=>h.scrollIntoView({block:'center'}));await p.screenshot({path:path.join(out,mode+'-business-'+width+'.png')});
 }
 if(mode==='candidate'){
  const n=await l.evaluate(n=>{const x=n.lastElementChild.cloneNode(true);x.id='qa-future-card';n.append(x);return n.children.length;});
  assert.equal(n,10);
  await l.focus();await p.keyboard.press('End');await p.waitForFunction(()=>{const n=document.querySelector('#qa-future-card');return n.getBoundingClientRect().right<=n.parentNode.getBoundingClientRect().right+3;});
  assert.deepEqual(await dimensions(),before,'adding a tenth tool made the section grow');
  await l.locator('#qa-future-card').evaluate(n=>n.remove());
 }
 if(width<600){
  await l.evaluate(n=>{n.scrollTo({left:0,behavior:'instant'});n.scrollIntoView({block:'center'});});
  await p.waitForFunction(()=>document.querySelector('#st-business-cards').scrollLeft<3);
  const s=await c.newCDPSession(p);const r=await l.boundingBox();const y=Math.round(r.y+r.height*.45),x=Math.round(r.x+r.width*.9);
  await s.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=8;i++){await s.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-i*24,y}]});await new Promise(resolve=>setTimeout(resolve,25));}
  await s.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForFunction(()=>document.querySelector('#st-business-cards').scrollLeft>40);
  await s.detach();
 }
 assert.deepEqual(await dimensions(),before,'native swiping changed the shelf height');
 const input=p.locator('#ys-search');
 await input.fill('flooring');await p.waitForSelector('[data-ft-result-list] a[href*="flooring"]');
 assert.equal(await l.getAttribute('data-shelf-static'),'');
 assert.equal(await l.locator(':scope > :not([hidden])').count(),1);
 await input.fill('');await p.waitForFunction(()=>!document.querySelector('#st-business-cards').hasAttribute('data-shelf-static'));
 const thumbnail=p.locator('[data-shelf-list=new]');
 assert.equal(await thumbnail.locator('a').count(),6);
 const added=p.locator('[data-st-open=st-new]');
 await added.click();await p.waitForSelector('#st-new[open]');await p.keyboard.press('Escape');assert.equal(await p.locator('#st-new').getAttribute('open'),null);
 const add=p.locator('#ys-compress-pdf .ft-pin');await add.click();assert.equal(await add.getAttribute('aria-pressed'),'true');
 await p.locator('[data-st-open=st-favorites]').click();await p.waitForSelector('#st-favorites[open]');assert.match(await p.locator('#yp-favorites').innerText(),/Compress PDF/);await p.keyboard.press('Escape');
 await p.locator('#ys-convert-pdf [data-ys-open]').click();await p.waitForSelector('#ys-dialog-convert-pdf[open]');assert.equal(await p.locator('#ys-dialog-convert-pdf a[href*="images-to-pdf"]').isVisible(),true);await p.keyboard.press('Escape');
 assert.deepEqual(errors,[]);
 return {width,shelves:stats.rails.length,categoryAndShowcaseCards:major.length,card:[major[0].w,major[0].h],nineBusinessTools:true,swipe:width<600,arrows:true,keyboard:true,noHeightChanges:true,searchAndDialogs:true};
 }finally{await c.close();}
}
async function verifyIndividual(width=390){
 const c=await context(width,{hasTouch:width<=390,isMobile:width<=390});const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(origin+'/tools/workbench/tools/images-to-pdf/',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('main [data-st-existing-related] a[href*="pdf-compress"], main .st-related-grid a[href*="pdf-compress"]');
  const data=await p.evaluate(()=>{
   const links=[...document.querySelectorAll('main :is(.st-related-grid,[data-st-existing-related]) a')];
   return {w:document.documentElement.scrollWidth,h:links.map(n=>n.offsetHeight),count:links.length};
  });
  assert.ok(data.count>=2);assert.ok(closeEnough(data.h));assert.equal(data.w,width);
  const fixture=require(process.env.JPEG_MODULE||'jpeg-js').encode({data:Buffer.alloc(16*16*4,235),width:16,height:16},85).data;
  await p.locator('input[type=file]').first().setInputFiles({name:'fixture.jpg',mimeType:'image/jpeg',buffer:fixture});
  await p.locator('#run').click();
  const link=p.locator('#download');await link.waitFor({timeout:10000}).catch(async e=>{throw new Error(e.message+'; status: '+await p.locator('#status').innerText()+'; errors '+errors.join(','));});
  const promise=p.waitForEvent('download');await link.click();const file=await promise;
  assert.equal(fs.readFileSync(await file.path()).subarray(0,5).toString(),'%PDF-');
  assert.deepEqual(errors,[]);
  return {width,related:data.count,uniformHeights:true,realPdfDownload:true};
 }finally{await c.close();}
}
(async()=>{
 b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:browserArgs});
 const checks=[];
 for(const width of widths){try{const r=await verifyDirectory(width);checks.push(r);console.log(JSON.stringify(r));}catch(e){console.error('width '+width+' '+e.stack);checks.push({width,error:e.message});}}
 try{const r=await verifyIndividual();checks.push(r);console.log(JSON.stringify(r));}catch(e){checks.push({individualError:e.message});console.error(e.stack);}
 await b.close();fs.writeFileSync(path.join(out,mode+'-ui.json'),JSON.stringify(checks,null,2));
 if(checks.some(r=>r.error||r.individualError))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
