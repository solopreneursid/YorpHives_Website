// Loopback rehearsal only; not a production worker and never forwards to live APIs.
import {createServer} from 'node:http';import {readFile,stat} from 'node:fs/promises';import {resolve,join,extname} from 'node:path';import {createHash} from 'node:crypto';
const [legacy,candidate,mode,port]=process.argv.slice(2);if(!['old','next'].includes(mode))throw Error('Explicit rehearsal mode required');
const a=resolve(legacy),b=resolve(candidate),manifest=JSON.parse(await readFile(join(b,'manifest.json'),'utf8')),ns='/free-tools-next/',selected=new Set(manifest.firstWave);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.xml':'application/xml','.txt':'text/plain'};
const server=createServer(async(req,res)=>{try{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}const raw=req.url.split('?')[0];if(!/^\/[a-zA-Z0-9_./-]*$/.test(raw)||raw.includes('..')||raw.includes('//')){res.writeHead(400).end();return;}
 const isNamespace=raw.startsWith(ns),replacement=mode==='next'&&selected.has(raw);let root=a,name=raw.endsWith('/')?raw.slice(1)+'index.html':raw.slice(1);
 if(isNamespace){root=b;name=raw.slice(ns.length)||'index.html';if(!Object.hasOwn(manifest.files,name)){res.writeHead(404).end();return;}}
 if(replacement){root=b;name='pages/'+raw.split('/')[2]+'.html';}
 const path=resolve(root,name);if(!path.startsWith(root+'/')||!(await stat(path)).isFile()){res.writeHead(404).end();return;}
 const data=await readFile(path);if(root===b&&createHash('sha256').update(data).digest('hex')!==manifest.files[name])throw Error('Candidate integrity error');
 res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob: data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",'X-Rehearsal-Source':root===b?'candidate':'legacy'});res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404).end();}});
server.listen(Number(port),'127.0.0.1');
