// Apply shared YorpHives chrome to an exact, previously approved production artifact.
// HTML outside the changed chrome is preserved at the byte level; no tool engines are built or replaced.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {join, resolve} = require('node:path');
const {createHash} = require('node:crypto');
const parse5 = require('parse5');
const postcss = require('postcss');
const manifestPath='.well-known/yorphives-release.json';
const sourceFingerprint='e42bef232e749a735b573ba54ee8d1171b5ab90398e7668cf6a19b659628fc32';
const cssFile='tools/yh-site-tools-v1.css', jsFile='tools/yh-site-tools-v1.mjs';
const exactNames = new Set('site-header brand brand-word brand-footer desktop-nav header-actions header-cta kofi-support menu-toggle mobile-menu mobile-dock site-footer footer-main footer-brand footer-links footer-bottom analytics-toggle shell skip-link menu-open'.split(' '));
const cssSource=['studio.css','hqconnect.css','hero-system.css','surfaces.css','showcase.css','interaction.css'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const fp=assets=>sha(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)).map(([a,b])=>a+':'+b+'\n').join(''));
const reName=s=>s.replace(/\.([\w-]+)/g,(s,n)=>exactNames.has(n)?'.yhui-'+n:s);
const classify=s=>s.replace(/class="([^"]*)"/g,(_,classes)=>'class="'+classes.split(/\s+/).map(n=>exactNames.has(n)?'yhui-'+n:n).join(' ')+'"');
const attr=(el,n)=>el?.attrs?.find(a=>a.name===n)?.value;
const has=(el,c)=>(attr(el,'class')||'').split(/\s+/).includes(c);
const all=(el,f)=>[...(f(el)?[el]:[]),...(el.childNodes||[]).flatMap(n=>all(n,f))];
const one=(tree,f,what)=>{const list=all(tree,f);assert.equal(list.length,1,what);return list[0];};
const parse=html=>parse5.parse(html,{sourceCodeLocationInfo:true});
const loc=e=>{const x=e.sourceCodeLocation;assert.ok(x&&Number.isInteger(x.startOffset)&&Number.isInteger(x.endOffset),e.nodeName);return x;};
const inner=(s,node)=>s.slice(loc(node).startOffset,loc(node).endOffset);
function apply(s,edits){
 let pos=s.length;
 for(const [start,end,html] of edits.sort(([a],[b])=>b-a)){
  assert.ok(end<=pos&&start<=end,'Overlapping document edits');
  s=s.slice(0,start)+html+s.slice(end);pos=start;
 }
 return s;
}
function sharedMarkup(home){
 const tree=parse(home);
 const get=c=>inner(home,one(tree,e=>has(e,c),c));
 const icons=get('svg-defs').replaceAll('id="i-','id="yhui-i-').replace('class="svg-defs"','class="yhui-icons"');
 const fix=s=>classify(s).replace(/href="#(home|ventures|hqconnect|contact)"/g,'href="/#$1"').replace(/href="#i-/g,'href="#yhui-i-').replace('data-nav="tools"', 'data-nav="tools" aria-current="page"');
 const header=fix(get('site-header')).replace('id="site-header"','id="yhui-top" data-yh-site-brand').replace('id="menu-toggle"','id="yhui-menu-toggle"').replace('aria-controls="mobile-menu"','aria-controls="yhui-mobile-menu"').replace('id="kofi-support"','id="yhui-support"');
 const menu=fix(get('mobile-menu')).replace('id="mobile-menu"','id="yhui-mobile-menu"');
 const dock=fix(get('mobile-dock'));
 const footer=fix(get('site-footer')).replace('<footer class="yhui-site-footer">','<footer class="yhui-site-footer" data-yh-site-footer>')
  .replace(/<span id="year">([^<]+)<\/span>/,'<span data-yhui-year>$1</span>')
  .replace('href="/#home">BACK TO TOP','href="#yhui-top">BACK TO TOP')
  .replace('>All tools A–Z</a>','>All Free Tools</a>');
 return {icons,header,menu,dock,footer};
}
function scopedChrome(sources){
 const root=postcss.root();
 for(const source of sources){
  const tree=postcss.parse(source);
  function selected(list,target){
   for(const node of list){
    if(node.type==='rule'){
     if(node.selector===':root'){target.append(node.clone({selector:'body[data-yh-site-tools]'}));continue;}
     const keep=node.selectors.filter(s=>s.trim()==='.shell'||[...s.matchAll(/\.([\w-]+)/g)].some(([,c])=>c!=='shell'&&exactNames.has(c)));
     if(keep.length===0)continue;
     target.append(node.clone({selector:keep.map(s=>reName(s.replace(/\.button(?![\w-])/g,'.yhui-button'))).join(',')}));
    }else if(node.type==='atrule'&&['media','supports'].includes(node.name)){
     const copy=node.clone({nodes:[]});selected(node.nodes||[],copy);if(copy.nodes.length)target.append(copy);
    }
   }
  }
  selected(tree.nodes,root);
 }
 return root.toString();
}
function page(html,path,shared){
 const tree=parse(html), body=one(tree,e=>e.tagName==='body',path+' body');
 const main=one(body,e=>e.tagName==='main',path+' main');
 const head=one(tree,e=>e.tagName==='head',path+' head');
 const children=body.childNodes.filter(e=>e.tagName);
 const header=one(body,e=>children.includes(e)&&e.tagName==='header',path+' header');
 const footer=one(body,e=>children.includes(e)&&e.tagName==='footer',path+' footer');
 let sharedFooter=shared.footer;
 const isLegacy=has(body,'tool-page'), isClassic=has(body,'directory-page'), isGallery=has(body,'ft-page');
 const prefs=all(footer,e=>attr(e,'id')==='anonymous-analytics-toggle');
 assert.ok(prefs.length<2,path);
 if(!prefs.length)sharedFooter=sharedFooter.replace(/<button\b[^>]*\bid="anonymous-analytics-toggle"[^>]*>[\s\S]*?<\/button>/,'<a class="yhui-analytics-toggle" href="/tools/workbench/tools/settings/">Privacy &amp; settings</a>');
 const edits=[];
 function change(el,replace=''){const o=loc(el);edits.push([o.startOffset,o.endOffset,replace]);}
 function start(el,update){const o=loc(el).startTag;edits.push([o.startOffset,o.endOffset,update(html.slice(o.startOffset,o.endOffset))]);}
 const mainID=attr(main,'id')??'yh-tool-main';
 assert.match(mainID,/^[a-zA-Z0-9_-]+$/);
 start(body,s=>s.slice(0,-1)+' data-yh-site-tools="'+(isLegacy?'legacy':isClassic?'classic':isGallery?'directory':'workbench')+'">');
 start(main,s=>s.slice(0,-1)+(attr(main,'id')?'':' id="'+mainID+'"')+(attr(main,'tabindex')?'':' tabindex="-1"')+'>');
 change(header,'<a class="yhui-skip-link" href="#'+mainID+'">Skip to content</a>'+shared.icons+shared.header+shared.menu);
 change(footer,sharedFooter+shared.dock);
 for(const el of children.filter(e=>e!==header&&e!==footer&&(has(e,'yhb-skip')||has(e,'skip-link')||has(e,'tool-skip')||has(e,'directory-skip')||has(e,'directory-dock')||has(e,'mobile-dock'))))change(el);
 const meta=all(head,e=>e.tagName==='meta'&&attr(e,'name')==='theme-color');
 for(const el of meta)start(el,s=>s.replace(/content="[^"]+"/,'content="#eaf0e8"'));
 const headEnd=loc(head).endTag.startOffset;
 edits.push([headEnd,headEnd,'\n<link rel="stylesheet" href="/'+cssFile+'"><script type="module" src="/'+jsFile+'"></script>\n']);
 if(isGallery){
  const rail=one(body,e=>has(e,'ft-rail'),path+' duplicate category navigation');change(rail);
  const crumb=one(main,e=>has(e,'yhb-breadcrumb'),path+' redundant directory breadcrumb');
  start(crumb,s=>s.slice(0,-1)+' hidden>');
  const filters=one(main,e=>has(e,'ft-mobile-nav'),path+' category navigation');
  start(filters,s=>s.replace('Tool workspaces on mobile','Free Tools categories'));
  const intro=one(main,e=>attr(e,'id')==='ft-title',path+' hero title');
  change(intro,inner(html,intro).replace('One less thing<br>to <em>figure out.</em>','One less thing<br><em>to figure out.</em>'));
 }
 // Resolve old main-site tabs directly without going through the homepage app.
 for(const a of all(main,e=>e.tagName==='a'&&/^(?:\.\.\/)*\/?#tools$/.test(attr(e,'href')||''))){
  start(a,s=>s.replace(/href="(?:\.\.\/)*\/?#tools"/,'href="/tools/"'));
 }
 const formed=apply(html,edits);
 assert.equal((formed.match(/data-yh-site-brand/g)||[]).length,1,path);
 assert.equal((formed.match(/data-yh-site-footer/g)||[]).length,1,path);
 return formed;
}
async function run(){
 const [baseArg,outArg]=process.argv.slice(2);assert.ok(baseArg&&outArg,'Usage: align.cjs VERIFIED_BASE NEW_CANDIDATE');
 const [base,out]=[baseArg,outArg].map(p=>resolve(p));assert.ok(out!==base&&!out.startsWith(base+'/')&&!base.startsWith(out+'/'));
 await assert.rejects(fs.lstat(out),{code:'ENOENT'});
 const manifest=JSON.parse(await fs.readFile(join(base,manifestPath),'utf8'));
 assert.equal(manifest.assetFingerprint,sourceFingerprint);assert.equal(fp(manifest.assets),sourceFingerprint);
 const files=[];
 for(const p of await fs.readdir(base,{recursive:true})){const st=await fs.lstat(join(base,p));assert.ok(st.isFile()||st.isDirectory(),p);if(st.isFile())files.push(p);}
 assert.deepEqual(files.sort(),[...Object.keys(manifest.assets),manifestPath].sort());
 for(const p of Object.keys(manifest.assets))assert.equal(sha(await fs.readFile(join(base,p))),manifest.assets[p],p);
 const selectors=p=>p==='tools/index.html'||/^tools\/[a-z0-9-]+\/index\.html$/.test(p)||(p.startsWith('tools/workbench/')&&p.endsWith('.html'));
 const destinations=Object.keys(manifest.assets).filter(selectors);
 assert.equal(destinations.length,230);
 await fs.cp(base,out,{recursive:true,errorOnExist:true,force:false});
 const shared=sharedMarkup(await fs.readFile(join(base,'index.html'),'utf8'));
 const sources=await Promise.all(cssSource.map(f=>fs.readFile(join(base,f),'utf8')));
 const generated={
  [cssFile]:scopedChrome(sources)+'\n'+await fs.readFile(join(__dirname,'tools-surfaces.css'),'utf8'),
  [jsFile]:await fs.readFile(join(__dirname,'tools-shell.mjs'),'utf8')
 };
 for(const [path,data] of Object.entries(generated)){await fs.writeFile(join(out,path),data);manifest.assets[path]=sha(data);}
 for(const path of destinations){
  const result=page(await fs.readFile(join(base,path),'utf8'),path,shared);
  await fs.writeFile(join(out,path),result);manifest.assets[path]=sha(result);
 }
 manifest.assets=Object.fromEntries(Object.entries(manifest.assets).sort(([a],[b])=>a.localeCompare(b)));
 manifest.assetFingerprint=fp(manifest.assets);
 manifest.toolsSiteAlignment={previousFingerprint:sourceFingerprint,pages:destinations.length,mode:'visual-only'};
 await fs.writeFile(join(out,manifestPath),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify({pages:destinations.length,fingerprint:manifest.assetFingerprint,toolPages:destinations.sort()}));
}
if(require.main===module)run().catch(e=>{console.error(e.stack||e);process.exit(1);});
