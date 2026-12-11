const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [rootArg,oldArg,mode='candidate',...widthArgs]=process.argv.slice(2),root=path.resolve(rootArg),old=path.resolve(oldArg);
const origin='https://yorphives.com',out=process.env.OUTPUT_DIR||process.cwd();
const share=path.dirname(root);
const ext={html:'text/html; charset=utf-8',css:'text/css',mjs:'application/javascript',js:'application/javascript',json:'application/json',svg:'image/svg+xml',woff2:'font/woff2',avif:'image/avif',webp:'image/webp',png:'image/png',wasm:'application/wasm'};
const origins=['https://globalgov.yorphives.com/','https://taxpulse.yorphives.com/'];
const headers={"content-security-policy":"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:"};
const currentPaths=['/','/studio-tools-nav-v3.mjs','/showcase-classic-v3.mjs','/showcase-classic-v3.css','/showcase.css'];
const hash=b=>createHash('sha256').update(b).digest('hex');
let browser,verified=new Map();
async function preloadLive(){
 const manifest=JSON.parse(fs.readFileSync(root+'/.well-known/yorphives-release.json'));
 await Promise.all(currentPaths.map(async url=>{
  const r=await fetch(origin+url,{signal:AbortSignal.timeout(19000)});assert.equal(r.status,200,url);
  const bytes=Buffer.from(await r.arrayBuffer()), type=r.headers.get('content-type');
  assert.equal(hash(bytes),url==='/'?hash(fs.readFileSync(root+'-transformed.html')):manifest.assets[url.slice(1)],url);
  assert.match(type,url==='/'?/^text\/html/:url.endsWith('.css')?/^text\/css/:/^application\/javascript/);
  verified.set(url,{body:bytes,headers:{...headers,'content-security-policy':r.headers.get('content-security-policy')??headers['content-security-policy'],'content-type':type}});
 }));
}
async function context(width,{baseline=false,animated=false,future=false}={}){
 const c=await browser.newContext({viewport:{width,height:900},reducedMotion:animated?'no-preference':'reduce',hasTouch:width<650,isMobile:width<650});
 await c.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin||u.pathname.startsWith('/api/'))return route.abort();
  if(mode==='live'&&!baseline&&!future&&verified.has(u.pathname))return route.fulfill({status:200,...verified.get(u.pathname)});
  if(future&&u.pathname==='/catalog.json')return route.fulfill({status:503,body:'not used for current tools'});
  if(future&&u.pathname==='/tools/workbench/productivity-core.mjs'){
   const tool={path:'/tools/workbench/tools/future-test-tool/',title:'Future test tool',category:'Image',description:'A newly published tool that joins based on the workbench entry.'};
   return route.fulfill({status:200,contentType:'application/javascript',body:'export const tools='+JSON.stringify([tool,{...tool,path:'/tools/workbench/tools/private-test/',visibility:'private'}, {...tool,path:'/tools/classic-tool/'}])+';'});
  }
  const raw=u.pathname.slice(1),src=baseline?old:root;
  const paths=raw?['','index.html','.html','/index.html'].map(s=>path.join(src,raw+s)):[baseline?old+'/index.html':root+'-transformed.html'];
  if(raw.startsWith('hqventures-pilot.v2.'))paths.unshift(path.join(share,'public-pilot.'+path.extname(raw).slice(1)));
  const f=paths.find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
  if(!f)return route.fulfill({status:404,body:'not found'});
  const bytes=fs.readFileSync(f);
  return route.fulfill({status:200,body:bytes,headers:{...headers,'content-type':ext[path.extname(f).slice(1)]||'application/octet-stream'}});
 });
 return c;
}
async function launch(c,baseline=false){
 const p=await c.newPage();p.setDefaultTimeout(13000);
 await p.goto(origin+(baseline?'#home':'#live-showcase'),{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#featured-tools-grid .showcase-slot');
 await p.evaluate(()=>document.fonts.ready);
 return p;
}
const active='#featured-tools-grid .showcase-face:not([inert])';
async function shape(p){
 return p.evaluate(()=>{
  const grid=document.querySelector('#featured-tools-grid'),s=grid.closest('section'),shell=s.querySelector('.shell');
  const dim=n=>{const r=n.getBoundingClientRect();return [r.width,r.height];};
  return {shell:dimshell(),heading:getComputedStyle(s.querySelector('h2')).fontSize,surface:getComputedStyle(s).backgroundImage,
    grid:getComputedStyle(grid).display,
    dims:[...grid.children].map(dim),rows:[...new Set([...grid.children].map(x=>x.offsetTop))].length,
    controls:[...s.querySelectorAll('.showcase-controls :is(a,button)')].map(n=>n.textContent.trim()),
    h:document.documentElement.scrollWidth, viewport:innerWidth};
  function dimshell(){return shell.getBoundingClientRect().width}
 });
}
async function content(p){
 return p.locator(active).evaluateAll(ns=>ns.map(n=>({href:n.getAttribute('href'),kind:n.dataset.kind,label:n.querySelector('.featured-tool-category').textContent,title:n.querySelector('h3').textContent})));
}
function verifyContent(rows){
 assert.equal(rows.length,6);
 assert.equal(new Set(rows.map(n=>n.href)).size,6);
 const apps=rows.filter(n=>n.kind==='app');assert.deepEqual(apps.map(n=>n.href).sort(),origins);
 assert.ok(apps.every(n=>/PUBLIC (PILOT|BETA)/.test(n.label)));
 const tools=rows.filter(n=>n.kind==='tool');assert.equal(tools.length,4);
 for(const t of tools)assert.match(t.href,/^\/tools\/workbench\/(?:tools|commercial|engine-studio)\/[a-z0-9-]+\/$/);
}
async function visual(width){
 const [base,c]=await Promise.all([context(width,{baseline:true}),context(width)]);
 try{
  const [a,b]=await Promise.all([launch(base,true),launch(c)]);
  verifyContent(await content(b));
  assert.deepEqual(await shape(b),await shape(a),'Grid, background or controls differ from the original at '+width);
  const original=await shape(a);assert.equal(original.viewport,original.h);
  if(width>=1024)assert.equal(original.rows,2);
  assert.equal(await b.locator('#showcase-pause').getAttribute('aria-pressed'),'true');
  assert.equal(await b.getByRole('button',{name:'Resume flips'}).count(),1);
  assert.equal(await b.locator('#live-showcase .showcase-controls a').getAttribute('href'),'/tools/');
  assert.deepEqual(await b.locator('#featured-tools-grid .showcase-face[inert]').evaluateAll(ns=>ns.map(n=>getComputedStyle(n).visibility)),Array(6).fill('hidden'),'inactive faces must not cover the reduced-motion grid');
  if(width===390||width>=1536){
   const consent=b.getByRole('button',{name:'Decline analytics'});if(await consent.isVisible())await consent.click();
   await b.locator('#live-showcase').evaluate(n=>n.scrollIntoView({block:'center'}));
   await b.screenshot({path:path.join(out,mode+'-'+width+'.png')});
  }
  return {width,matchedOriginalLayout:true,cssAndOriginalControls:true,rows:original.rows,newTools:4,publicApps:2,reducedMotionPaused:true};
 } finally {await Promise.all([base.close(),c.close()]);}
}
async function flip(){
 const c=await context(1536,{animated:true});
 try{
  const p=await launch(c);
  const consent=p.getByRole('button',{name:'Decline analytics'});if(await consent.isVisible())await consent.click();
  await p.locator('#live-showcase').evaluate(n=>n.scrollIntoView({block:'center'}));
  const b=p.locator('#showcase-pause');
  assert.equal(await b.textContent(),'Pause flips');
  await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');assert.equal(await b.textContent(),'Resume flips');
  await p.mouse.move(2,2);
  const before=await content(p);verifyContent(before);
  await p.waitForTimeout(3000);
  assert.deepEqual(await content(p),before,'card flipped while paused');
  await b.click();assert.equal(await b.getAttribute('aria-pressed'),'false');
  await p.mouse.move(2,2);await p.waitForSelector('#featured-tools-grid .showcase-slot.is-flipped');
  await p.waitForTimeout(390);
  const after=await content(p);verifyContent(after);assert.notDeepEqual(after,before,'card did not change after resuming');
  const target=p.locator(active+'[data-kind=tool]').first();const url=await target.getAttribute('href');
  await target.click();assert.equal(new URL(p.url()).pathname,url);
  return {originalAutomaticFlip:true,pauseStopsChanges:true,resumeWorks:true,noDuplicateCards:true,bothPublicAppsRetained:true,rebuiltLinkOpens:true};
 } finally {await c.close();}
}
async function future(){
 const c=await context(390,{future:true});
 try{
  const p=await launch(c);const rows=await content(p);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.filter(x=>x.kind==='app').map(x=>x.href).sort(),origins);
  assert.deepEqual(rows.filter(x=>x.kind==='tool').map(x=>x.href),['/tools/workbench/tools/future-test-tool/']);
  return {automaticFutureTool:true,privateAndLegacyExcluded:true,independentOfLegacyCatalog:true};
 } finally {await c.close();}
}
(async()=>{
 if(mode==='live')await preloadLive();
 browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const widths=widthArgs.map(Number),checks=[];
 try{
  for(const run of [...widths.map(w=>()=>visual(w)),flip,...(mode==='candidate'?[future]:[])]){
   try{const x=await run();checks.push(x);console.log(JSON.stringify(x));}catch(e){console.error(e.stack);checks.push({error:e.message});}
  }
 } finally {await browser.close();}
 fs.writeFileSync(path.join(out,mode+'-ui.json'),JSON.stringify(checks,null,2));
 if(checks.some(x=>x.error))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
