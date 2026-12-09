const assert=require('node:assert/strict'),{readFile,writeFile}=require('node:fs/promises'),{chromium,firefox,webkit}=require('playwright');
const base='http://127.0.0.1:8769/free-tools-next/',origin=new URL(base).origin;
(async()=>{const frozen=JSON.parse(await readFile(require('node:path').join(__dirname,'../preview-route-snapshot.json'),'utf8'));assert.equal(frozen.routes.length,74);
assert.equal((await fetch(origin+'/tools/')).status,404);assert.equal((await fetch(origin+'/offline-sw.js')).status,404);
const results=[];for(const [name,engine] of [['Chromium',chromium],['Firefox',firefox],['WebKit',webkit]]){const browser=await engine.launch();try{const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage(),bad=[],errors=[];
context.on('request',r=>{if(r.method()!=='GET'||(!r.url().startsWith(base)&&!r.url().startsWith('blob:'+origin+'/')))bad.push(r.method()+' '+r.url());});
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url());});
for(const {path} of frozen.routes){const r=await page.goto(base+path.slice(1));assert.ok(r.ok(),path);assert.equal(await page.locator('h1').first().count(),1,path);await page.waitForLoadState('networkidle');assert.deepEqual(errors,[],path);assert.deepEqual(bad,[],path);}
results.push({name,routes:74,networkIsolation:true});}finally{await browser.close();}}
await writeFile(process.argv[2],JSON.stringify({results,productionApproved:false,physicalDevices:false},null,2));console.log('NAMESPACE SMOKE',JSON.stringify(results));})().catch(e=>{console.error(e);process.exitCode=1;});
