// Build the full scoped review overlay; never replace or write to the live site.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,cp,rm} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyReview} from '../../review/review-release-gate.mjs';
import {buildOffline} from '../../review/offline-build.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const args=process.argv.slice(2);assert.ok(args.length===2||args[2]==='--production-candidate'&&args.length===3,'Usage: namespace-build.mjs REVIEW_DIST EMPTY_OUTPUT [--production-candidate]');
const scope=args[2]?'/tools/workbench/':'/free-tools-next/';
const [source,out]=args.slice(0,2).map(x=>resolve(x));
assert.ok(source!==out&&!out.startsWith(source+'/')&&!source.startsWith(out+'/'),'Disjoint roots required');
await verifyReview(source);await mkdir(out);const root=join(out,scope.slice(1,-1));
await mkdir(join(root,'..'),{recursive:true});
await cp(source,root,{recursive:true,errorOnExist:true,force:false});
async function walk(dir){const list=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())list.push(...await walk(p));else if(e.isFile())list.push(p);else throw Error('Unexpected special file');}return list;}
const standaloneHeaders=await readFile(join(root,'_headers'),'utf8');
await rm(join(root,'_headers'));
const files=await walk(root),names=new Set(files.map(p=>relative(root,p).replaceAll('\\','/')));
// Some authored prefixes (for example, /engine-studio/) only have child pages.
const directories=new Set();
for(const name of names){
 const parts=name.split('/');parts.pop();let directory='';
 for(const part of parts){directory+=part+'/';directories.add(directory);}
}
const rootRef=value=>{
 if(!value.startsWith('/')||value.startsWith('//')||value.startsWith(scope))return value;
 const path=value.slice(1).split(/[?#]/)[0];
 if(!path||names.has(path)||directories.has(path)||names.has(path+'/index.html'))return scope.slice(0,-1)+value;
 return value;
};
const keys=['yh-local-projects-v1','yh-local-tool-counts-v1','yh-local-tool-counts-enabled-v1','yh-preview-language-v1','yorphives-recent-tools-v1','yorphives-recent-tools-enabled-v1','yorphives-studio-saved-v1'];
function fixObject(value){
 if(typeof value==='string')return rootRef(value);
 if(Array.isArray(value))return value.map(fixObject);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,fixObject(v)]));
 return value;
}
for(const p of files){
 const name=relative(root,p).replaceAll('\\','/');
 if(name.endsWith('.html')){
  let html=await readFile(p,'utf8');
  html=html.replace(/\b(href|src|action)=(["'])(\/[^"']*)\2/gi,(all,attr,q,value)=>attr+'='+q+rootRef(value)+q);
  await writeFile(p,html);
 }else if(name.endsWith('.css')){
  const css=await readFile(p,'utf8');
  await writeFile(p,css.replace(/url\((["']?)(\/[^)'"]+)\1\)/g,(all,q,value)=>'url('+q+rootRef(value)+q+')'));
 }else if(name.endsWith('.mjs')){
  let code=await readFile(p,'utf8');
  code=code.replace(/(["'\x60])(\/(?!\/)[a-zA-Z0-9_.\/-]*)(\1)/g,(all,q,value)=>q+(value==='/'?value:rootRef(value))+q);
  for(const key of keys)code=code.replaceAll(key,'next-'+key);
  if(name==='offline-client.mjs'){
   code=code.replace("const scope='/'","const scope='"+scope+"'").replaceAll('yh-preview-offline-','yh-next-offline-').replaceAll('/__yh_offline_disabled__',scope+'__yh_offline_disabled__');
  }
  await writeFile(p,code);
 }else if(name.endsWith('.json')&&name!=='release-manifest.json'){
  const data=JSON.parse(await readFile(p,'utf8'));
  await writeFile(p,JSON.stringify(fixObject(data),null,2));
 }
}
const pwa=JSON.parse(await readFile(join(root,'app.webmanifest'),'utf8'));
for(const k of ['id','start_url'])pwa[k]=rootRef(pwa[k]);
pwa.scope=scope;for(const icon of pwa.icons)icon.src=rootRef(icon.src);
await writeFile(join(root,'app.webmanifest'),JSON.stringify(pwa,null,2));
await writeFile(join(out,'_headers'),standaloneHeaders.replace(/^\/\*/m,scope+'*'));
if(!args[2])await buildOffline(root,{scope,cachePrefix:'yh-next-offline-'});
const previous=await readFile(join(root,'release-manifest.json'));
const m=JSON.parse(previous);
m.scope='namespaced rehearsal, not approved for production';m.namespace=scope;m.sourceReviewManifestSha256=hash(previous);m.productionApproved=false;
m.routes=[];m.files=[];
for(const p of await walk(root)){
 const path=relative(root,p).replaceAll('\\','/');if(path==='release-manifest.json')continue;
 const b=await readFile(p);assert.ok(b.length<=25*1024*1024);
 if(path.endsWith('.html')){
  const html=b.toString('utf8');
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/i,path);
  assert.match(html,/data-yh-site-brand/,path);
  for(const match of html.matchAll(/\b(?:href|src)=(["'])(\/(?!\/)[^"'#]*)\1/g)){
   const target=match[2].split(/[?#]/)[0];assert.ok(target.startsWith(scope),path+' points outside the bundle: '+target);
   const rel=target.slice(scope.length);assert.ok(names.has(rel)||names.has(rel+'index.html')||names.has(rel+'/index.html'),path+' has missing asset '+target);
  }
  m.routes.push(scope+(path==='index.html'?'':path.replace(/index\.html$/,'')));
 }
 m.files.push({path,bytes:b.length,sha256:hash(b)});
}
assert.ok(m.routes.includes(scope+'engine-studio/pdf-compress/')&&m.routes.includes(scope+'commercial/'));
await writeFile(join(root,'release-manifest.json'),JSON.stringify(m,null,2));
console.log('NAMESPACED REVIEW',JSON.stringify({routes:m.routes.length,files:m.files.length,scope,productionApproved:false}));
