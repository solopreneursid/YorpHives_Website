// Browser startup check of the compiled upstream. Not a claim of processing equivalence.
const {chromium}=require('playwright');
const fs=require('node:fs/promises'), path=require('node:path'), http=require('node:http');
const root=path.resolve(process.argv[2]); const name=process.argv[3];
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg','.webp':'image/webp'};
async function main(){
 const h=await fs.readFile(path.join(root,'_headers'),'utf8');
 const headers={};for(const line of h.split('\n')){if(/^\s+[\w-]+:/.test(line)){const i=line.indexOf(':');headers[line.slice(0,i).trim()]=line.slice(i+1).trim();}}
 const server=http.createServer(async(req,res)=>{try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let f=path.resolve(root,'.'+pathname);
  if(f!==root&&!f.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  let info=await fs.stat(f).catch(()=>null);if(info?.isDirectory()){f=path.join(f,'index.html');info=await fs.stat(f).catch(()=>null);}
  if(!info?.isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{...headers,'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(await fs.readFile(f));
 }catch(e){res.writeHead(500);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({headless:true}); const page=await browser.newPage({acceptDownloads:true,serviceWorkers:'block'});
  const errors=[],badAssets=[],external=new Set();
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&['script','stylesheet','document'].includes(r.request().resourceType()))badAssets.push(r.url()+' '+r.status());});
  await page.route('**/*',r=>{const url=r.request().url();if(url.startsWith(origin+'/')||url.startsWith('blob:')||url.startsWith('data:'))return r.continue();external.add(new URL(url).origin);return r.abort();});
  const response=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:30000});
  if(!response?.ok())throw Error('Entry page failed');
  await page.waitForFunction(()=>{const body=document.body?.innerText||'';return body.replace(/Preview · source & license/g,'').trim().length>60;},{},{timeout:20000});
  await page.waitForTimeout(1000);
  if(errors.length||badAssets.length)throw Error(JSON.stringify({errors,badAssets}));
  console.log('BROWSER STARTUP PASSED',name,'external origins blocked:',[...external]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
