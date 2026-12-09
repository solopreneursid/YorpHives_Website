// Create a complete same-origin namespace rehearsal, not a production release.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,cp,lstat} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyReview} from '../../review/review-release-gate.mjs';
import {buildOffline} from '../../review/offline-build.mjs';
const scope='/free-tools-next/',hash=b=>createHash('sha256').update(b).digest('hex');
const args=process.argv.slice(2);assert.equal(args.length,2,'Usage: namespace-build.mjs REVIEW_DIST EMPTY_OUTPUT');
const [source,out]=args.map(x=>resolve(x));
assert.ok(source!==out&&!out.startsWith(source+'/')&&!source.startsWith(out+'/'),'Disjoint roots required');
await verifyReview(source);await mkdir(out);const root=join(out,scope.slice(1,-1));
await cp(source,root,{recursive:true,errorOnExist:true,force:false});
async function walk(dir){const list=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())list.push(...await walk(p));else if(e.isFile())list.push(p);else throw Error('Unexpected special file');}return list;}
const files=await walk(root),paths=new Set(files.map(p=>relative(root,p).replaceAll('\\','/')));
const rootRef=value=>{
 if(!value.startsWith('/')||value.startsWith('//')||value.startsWith(scope))return value;
 const path=value.slice(1).split(/[?#]/)[0];
 if(path===''||paths.has(path)||paths.has(path+'index.html')||path==='tools/'||path.startsWith('tools/'))return scope.slice(0,-1)+value;
 return value;
};
const keys=['yh-local-projects-v1','yh-local-tool-counts-v1','yh-local-tool-counts-enabled-v1','yh-preview-language-v1','yorphives-recent-tools-v1','yorphives-recent-tools-enabled-v1','yorphives-studio-saved-v1'];
for(const p of files){
 const name=relative(root,p).replaceAll('\\','/');
 if(name.endsWith('.html')){
  let html=await readFile(p,'utf8');
  html=html.replace(/\b(href|src|action)=(["'])(\/[^"']*)\2/gi,(all,attr,q,value)=>attr+'='+q+rootRef(value)+q);
  await writeFile(p,html);
 }else if(name.endsWith('.css')&&!name.startsWith('notices/')){
  const css=await readFile(p,'utf8');
  await writeFile(p,css.replace(/url\((["']?)(\/[^)'"]+)\1\)/g,(all,q,value)=>'url('+q+rootRef(value)+q+')'));
 }else if(name.endsWith('.mjs')&&!/^(?:assets|vendor|notices|upstream)\//.test(name)){
  let code=await readFile(p,'utf8');
  // Only complete known absolute URL literals and the authored /tools/ route prefix.
  code=code.replace(/(["'`])(\/(?!\/)[a-zA-Z0-9_.\/-]*)(\1)/g,(all,q,value)=>q+(value==='/'?value:rootRef(value))+q);
  code=code.replaceAll('^\\/tools\\/','^\\/free-tools-next\\/tools\\/');
  for(const key of keys)code=code.replaceAll(key,'next-'+key);
  if(name==='freemium-preview/studios.mjs')code=code.replace('pathname.slice(1)','pathname.slice('+scope.length+')');
  if(name==='offline-client.mjs'){
   code=code.replace("const scope='/'","const scope='"+scope+"'").replaceAll('yh-preview-offline-','yh-next-offline-').replaceAll('/__yh_offline_disabled__',scope+'__yh_offline_disabled__');
  }
  await writeFile(p,code);
 }
}
const pwa=JSON.parse(await readFile(join(root,'app.webmanifest'),'utf8'));
for(const k of ['id','start_url'])pwa[k]=rootRef(pwa[k]);
pwa.scope=scope;for(const icon of pwa.icons)icon.src=rootRef(icon.src);
await writeFile(join(root,'app.webmanifest'),JSON.stringify(pwa,null,2));
await buildOffline(root,{scope,cachePrefix:'yh-next-offline-'});
const m=JSON.parse(await readFile(join(root,'release-manifest.json'),'utf8'));
const previous=hash(await readFile(join(root,'release-manifest.json')));
m.scope='namespaced rehearsal, not approved for production';m.namespace=scope;m.sourceReviewManifestSha256=previous;
m.files=[];
for(const p of await walk(root)){const path=relative(root,p).replaceAll('\\','/');if(path==='release-manifest.json')continue;const b=await readFile(p);assert.ok(b.length<=25*1024*1024);m.files.push({path,bytes:b.length,sha256:hash(b)});}
await writeFile(join(root,'release-manifest.json'),JSON.stringify(m,null,2));
const frozen=JSON.parse(await readFile(new URL('../preview-route-snapshot.json',import.meta.url),'utf8'));
assert.equal(frozen.routes.length,74);for(const {path} of frozen.routes)assert.ok((await lstat(join(root,path.slice(1),'index.html'))).isFile());
console.log('NAMESPACED REVIEW',JSON.stringify({routes:frozen.routes.length,files:m.files.length,scope,productionApproved:false}));
