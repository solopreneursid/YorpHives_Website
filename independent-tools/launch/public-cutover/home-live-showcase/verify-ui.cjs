const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [dir,mode='candidate',...widthArgs]=process.argv.slice(2);
const root=path.resolve(dir),origin='https://yorphives.com',out=process.env.OUTPUT_DIR||process.cwd();
const type={html:'text/html; charset=utf-8',css:'text/css',mjs:'application/javascript',js:'application/javascript',json:'application/json',svg:'image/svg+xml',woff2:'font/woff2',avif:'image/avif',webp:'image/webp',png:'image/png',wasm:'application/wasm'};
const pilots=['https://globalgov.yorphives.com/','https://taxpulse.yorphives.com/'];
let browser;
async function context(width,options={}){
 const c=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',hasTouch:width<600,isMobile:width<600});
 await c.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin||u.pathname.startsWith('/api/'))return route.abort();
  if(options.failCatalog&&u.pathname==='/catalog.json')return route.fulfill({status:503,body:'unavailable'});
  if(mode==='live'){
   try{
    const r=await fetch(u,{signal:AbortSignal.timeout(14000)}),headers={};
    for(const key of ['content-type','content-security-policy','x-robots-tag'])if(r.headers.get(key))headers[key]=r.headers.get(key);
    return route.fulfill({status:r.status,body:Buffer.from(await r.arrayBuffer()),headers});
   }catch{return route.abort();}
  }
  if(options.futureRegistry&&u.pathname==='/tools/workbench/productivity-core.mjs')return route.fulfill({
    status:200,contentType:'application/javascript',body:'export const tools='+JSON.stringify(options.futureRegistry)+';'});
  const bare=u.pathname.slice(1);
  let f;
  if(!bare||bare==='index.html')f=root+'-transformed.html';
  else if(bare.startsWith('hqventures-pilot.v2.'))f=path.join(path.dirname(root),'public-pilot.'+path.extname(bare).slice(1));
  else f=['','index.html','.html','/index.html'].map(ext=>path.join(root,bare+ext)).find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
  if(!f||!fs.existsSync(f))return route.fulfill({status:404,body:'not found'});
  let body=fs.readFileSync(f);
  if(options.futureRegistry&&f===root+'-transformed.html'){
   body=body.toString().replace('<div class="venture-products" id="venture-products"',`<article data-hqv-pilot><span class="hqv-app-badge">Private · preview</span><h3>Do Not Publish</h3><p class="hqv-app-description">Private beta used as a negative test.</p><a class="hqv-app-open" href="https://future.yorphives.com/">Open</a></article><article data-hqv-pilot><span class="hqv-app-badge">Live · public pilot</span><h3>Wrong Domain</h3><p class="hqv-app-description">Unverified external link used as a negative test.</p><a class="hqv-app-open" href="https://example.org/">Open</a></article><div class="venture-products" id="venture-products"`);
  }
  return route.fulfill({status:200,body,headers:{'content-type':type[path.extname(f).slice(1)]||'application/octet-stream','content-security-policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:"}});
 });
 return c;
}
async function snapshot(page){
 return page.evaluate(()=>{
  const rail=document.querySelector('#featured-tools-grid'),section=rail.closest('section');
  const rect=n=>n.getBoundingClientRect();const header=rect(document.querySelector('.site-header')),outer=rect(section);
  return {window:innerWidth,doc:document.documentElement.scrollWidth,height:outer.height,
   footer:rect(section.nextElementSibling).top+scrollY,edges:[outer.left-header.left,outer.right-header.right],
   cards:[...rail.querySelectorAll('.home-pick')].map(a=>{
    const r=rect(a),p=rect(a.querySelector('p')),h=rect(a.querySelector('h3'));
    return {w:r.width,h:r.height,y:r.y,href:a.getAttribute('href'),kind:a.dataset.kind,
      title:a.querySelector('h3').textContent,fit:p.bottom<r.bottom-2&&h.right<r.right,pilot:a.querySelector('.home-pick-label').textContent};
   })};
 });
}
function shape(s,width){
 assert.equal(s.doc,s.window);assert.equal(s.window,width);
 assert.equal(s.cards.length,6);
 assert.equal(new Set(s.cards.map(a=>a.href)).size,6);
 assert.deepEqual(s.cards.filter(a=>a.kind==='app').map(a=>a.href).sort(),pilots);
 assert.ok(s.cards.filter(a=>a.kind==='app').every(a=>a.pilot.includes('Public')));
 assert.ok(s.cards.filter(a=>a.kind==='tool').every(a=>/^\/tools\/workbench\/(?:tools|engine-studio|commercial)\//.test(a.href)));
 for(const a of s.cards){assert.equal(a.h,s.cards[0].h);assert.equal(a.y,s.cards[0].y);assert.ok(Math.abs(a.w-s.cards[0].w)<1);assert.ok(a.fit,a.title+' clipped');}
 assert.ok(s.edges.every(edge=>Math.abs(edge)<2),JSON.stringify(s.edges)+' rail does not match header width at '+width);
}
async function verify(width){
 const c=await context(width);const p=await c.newPage();p.setDefaultTimeout(12000);let errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(origin+'/#live-showcase',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#featured-tools-grid a[data-kind=app]');
  await p.evaluate(()=>document.fonts.ready);
  const rail=p.locator('#featured-tools-grid'),section=p.locator('#live-showcase'),next=section.locator('[data-pick-next]'),prev=section.locator('[data-pick-prev]');
  const before=await snapshot(p);shape(before,width);
  assert.equal(await prev.getAttribute('aria-disabled'),'true');
  await next.click();await p.waitForFunction(()=>document.querySelector('#featured-tools-grid').scrollLeft>30);
  await rail.focus();await p.keyboard.press('End');await p.waitForFunction(()=>document.querySelector('[data-pick-next]').getAttribute('aria-disabled')==='true');
  await p.keyboard.press('Home');await p.waitForFunction(()=>document.querySelector('#featured-tools-grid').scrollLeft<3);
  const stable=()=>p.locator('#featured-tools-grid').evaluate(n=>Array.from(n.children,c=>c.href).join('|'));
  const first=await stable();
  await p.mouse.move(0,0);
  await p.waitForTimeout(2850);
  assert.equal(await stable(),first,'Cards changed by themselves while reading');
  let current=first;
  for(let i=0;i<(mode==='candidate'?12:2);i++){
   await section.getByRole('button',{name:'Shuffle picks'}).click();
   const next=await stable();assert.notEqual(next,current);current=next;
   const sampled=await snapshot(p);shape(sampled,width);assert.ok(Math.abs(sampled.height-before.height)<1,'section height changed after shuffle');
  }
  assert.match(await section.locator('[data-pick-status]').textContent(),/^Showing 6 picks/);
  if(width===390||width===1536){
   await rail.evaluate(e=>{e.scrollTo({left:0,behavior:'instant'});e.closest('section').scrollIntoView({block:'center'});});
   await p.waitForFunction(()=>document.querySelector('#featured-tools-grid').scrollLeft<4);
   await p.screenshot({path:path.join(out,mode+'-'+width+'.png')});
  }
  if(width===390){
   const session=await c.newCDPSession(p),r=await rail.boundingBox();const y=Math.round(r.y+r.height*.45),x=Math.round(r.x+r.width*.88);
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=8;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-i*24,y}]});await p.waitForTimeout(22);}
   await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await p.waitForFunction(()=>document.querySelector('#featured-tools-grid').scrollLeft>30);
   await session.detach();
  }
  await section.getByRole('link',{name:'All HQventures apps'}).click();
  await p.waitForSelector('#ventures:not([hidden]) article[data-hqv-pilot]');
  assert.equal(await p.locator('#ventures article[data-hqv-pilot]').count(),2);
  await p.goto(origin+'/#live-showcase',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#featured-tools-grid a[data-kind=tool]');
  const toolHref=await p.locator('#featured-tools-grid [data-kind=tool]').first().getAttribute('href');
  await p.locator('#featured-tools-grid [data-kind=tool]').first().click();
  assert.equal(new URL(p.url()).pathname,toolHref,'home opens real rebuilt tool');
  assert.deepEqual(errors,[]);
  return {width,card:[before.cards[0].w,before.cards[0].h],twoPublicApps:true,fourWorkbenchTools:true,swipes:width===390,arrows:true,keyboard:true,randomWithoutRepeatsPerDraw:true,stableHeight:true,realDestinations:true};
 }finally{await c.close();}
}
async function verifyAutomatic(){
 const future=[{path:'/tools/workbench/tools/future-test-tool/',title:'Future test tool',category:'Image',description:'Example of a newly published tool in the shared registry.'},
  {path:'/tools/workbench/tools/hidden-test-tool/',title:'Hidden test tool',category:'PDF',description:'Not published.',visibility:'private'},
  {path:'/tools/old-legacy/',title:'Old legacy tool',category:'PDF',description:'Old route.'}];
 const c=await context(390,{futureRegistry:future,failCatalog:true});const p=await c.newPage();
 try{
  await p.goto(origin+'/#live-showcase',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#featured-tools-grid [href="/tools/workbench/tools/future-test-tool/"]');
  const links=await p.locator('#featured-tools-grid a').evaluateAll(ns=>ns.map(n=>n.getAttribute('href')));
  assert.equal(links.length,3);assert.ok(pilots.every(x=>links.includes(x)));
  assert.ok(!links.some(s=>s.includes('legacy')||s.includes('hidden')||s.includes('example.org')||s.includes('future.yorphives')));
  return {futureRegistryAutomatic:true,privateAndLegacyExcluded:true,unverifiedPilotExcluded:true,worksWhenOldCatalogFails:true};
 }finally{await c.close();}
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const checks=[];
 try{
 for(const width of widthArgs.map(Number)){
  try{const r=await verify(width);checks.push(r);console.log(JSON.stringify(r));}catch(e){console.error(width,e.stack);checks.push({width,error:e.message});}
 }
 if(mode==='candidate'){
  try{const r=await verifyAutomatic();checks.push(r);console.log(JSON.stringify(r));}catch(e){console.error(e.stack);checks.push({error:e.message});}
 }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,mode+'-ui.json'),JSON.stringify(checks,null,2));
 if(checks.some(x=>x.error))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
