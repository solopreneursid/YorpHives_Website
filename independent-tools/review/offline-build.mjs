import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
export async function buildOffline(root,{scope='/',cachePrefix='yh-preview-offline-'}={}){
 if(!['/','/free-tools-next/'].includes(scope)||!['yh-preview-offline-','yh-next-offline-'].includes(cachePrefix))throw Error('Unsupported offline scope');
 const files=[];async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(e.isFile()&&!['_headers','_redirects','offline-sw.js','release-manifest.json'].includes(e.name)){const b=await readFile(p),path=scope+relative(root,p).replaceAll('\\','/');files.push({path:path.endsWith('/index.html')?path.slice(0,-10):path,sha:createHash('sha256').update(b).digest('hex'),size:b.length});}}}await walk(root);files.sort((a,b)=>a.path.localeCompare(b.path));if(files.reduce((n,f)=>n+f.size,0)>40*1048576)throw Error('Offline asset budget exceeds 40 MB');
 const aliases=new Map();for(const f of files){const paths=[f.path];if(f.path.endsWith('/'))paths.push(f.path+'index.html',...(f.path===scope?[]:[f.path.slice(0,-1)]));else if(f.path.endsWith('.html'))paths.push(f.path.slice(0,-5));for(const p of paths){if(aliases.has(p)&&aliases.get(p)!==f.path)throw Error('Offline route collision: '+p);aliases.set(p,f.path);}}
 const runtime=(await readFile(new URL('./offline-runtime.js',import.meta.url),'utf8')).replaceAll('yh-preview-offline-',cachePrefix).replaceAll('/__yh_offline_disabled__',scope+'__yh_offline_disabled__');
 const id=createHash('sha256').update(JSON.stringify(files)).update(runtime).digest('hex').slice(0,20);
 const source='const FILES='+JSON.stringify(files)+',CACHE="'+cachePrefix+id+'",ALIASES=new Map('+JSON.stringify([...aliases])+');\n'+runtime;
 await writeFile(join(root,'offline-sw.js'),source);
}
