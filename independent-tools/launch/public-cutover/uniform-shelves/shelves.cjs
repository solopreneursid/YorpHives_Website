const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),p=require('parse5');
const [base,out]=process.argv.slice(2),mf='.well-known/yorphives-release.json',asset='yh-tool-shelves-v4';
const sha=b=>createHash('sha256').update(b).digest('hex');
const fingerprint=assets=>sha(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)).map(([file,hash])=>file+':'+hash+'\n').join(''));
const old=JSON.parse(fs.readFileSync(path.join(base,mf),'utf8'));
assert.equal(old.assetFingerprint,'a44ad1332c6aeb4eae6bc49988f7b7ab6f014e1a90f220a6780ec299113b742d');
assert.equal(fingerprint(old.assets),old.assetFingerprint);
for(const [f,hash] of Object.entries(old.assets))assert.equal(sha(fs.readFileSync(path.join(base,f))),hash,f);
assert.ok(!fs.existsSync(out));fs.cpSync(base,out,{recursive:true});
const assets={...old.assets};
const write=(f,s)=>{fs.writeFileSync(path.join(out,f),s);assets[f]=sha(s);};
const read=f=>fs.readFileSync(path.join(base,f),'utf8');
const src=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const el=(n,k)=>n?.attrs?.find(x=>x.name===k)?.value;
const cls=(n,c)=>el(n,'class')?.split(/\s+/).includes(c);
const all=(n,test)=>[...(test(n)?[n]:[]),...(n.childNodes||[]).flatMap(e=>all(e,test))];
const one=(n,test)=>{const m=all(n,test);assert.equal(m.length,1);return m[0];};
const id=(d,id)=>one(d,n=>el(n,'id')===id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const parse=s=>p.parse(s,{sourceCodeLocationInfo:true});
const icons={prev:'M15 18l-6-6 6-6',next:'M9 6l6 6-6 6'};
const arrows=(key,label)=>'<div class="sh-controls" data-shelf-controls="'+key+'" hidden>'+['prev','next'].map((dir,i)=>'<button type="button" data-sh-'+dir+' aria-disabled="'+(i===0)+'" aria-controls="'+key+'" aria-label="'+(i===0?'Previous in ':'Next in ')+esc(label)+'"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[dir]+'"/></svg></button>').join('')+'</div>';
function directory(html){
 const doc=parse(html);
 const changes=[];
 const remove=(n)=>{const {startOffset,endOffset}=n.sourceCodeLocation;changes.push([startOffset,endOffset,'']);};
 const insert=(i,s)=>changes.push([i,i,s]);
 const attrs=(n,attr)=>insert(n.sourceCodeLocation.startTag.endOffset-1,attr);
 const insertBeforeEnd=(n,s)=>insert(n.sourceCodeLocation.endTag.startOffset,s);
 const mark=(list,key,label,head,type,hasId=false,embedded=true)=>{
  attrs(list,(hasId?'':' id="'+key+'"')+' data-shelf-list="'+type+'"');
  if(embedded){attrs(head,' data-shelf-head');insertBeforeEnd(head,arrows(key,label));}
  else insert(head.sourceCodeLocation.endOffset,arrows(key,label));
 };
 for(const g of all(doc,n=>el(n,'data-ys-group'))){
  const slug=el(g,'data-ys-group'),head=one(g,n=>cls(n,'ys-group-header')),title=one(head,n=>n.tagName==='h2');
  const label=title.childNodes.map(n=>n.value).join('');
  const list=one(g,n=>cls(n,'ys-grid')),existing=el(list,'id');
  mark(list,existing||'sh-'+slug,label,head,'category',Boolean(existing));
  attrs(g,' data-shelf-category');
 }
 remove(one(doc,n=>cls(n,'st-business-page')));
 const quick=id(doc,'ft-quick-title').parentNode.parentNode.parentNode;
 mark(one(quick,n=>cls(n,'ft-shortcuts')),'sh-quick','Quick actions',one(quick,n=>cls(n,'ft-section-header')),'shortcut');
 const built=id(doc,'engine-studio');
 const showcase=one(built,n=>cls(n,'ga-feature-grid')),engine=one(built,n=>cls(n,'ft-engine-grid'));
 assert.equal(engine.sourceCodeLocation.startOffset,showcase.sourceCodeLocation.endOffset);
 changes.push([showcase.sourceCodeLocation.endTag.startOffset,engine.sourceCodeLocation.startTag.endOffset,'']);
 mark(showcase,'sh-feature','Built for bigger jobs',one(built,n=>cls(n,'ft-section-header')),'showcase');
 const recent=one(doc,n=>cls(n,'fp-added'));
 const newList=one(recent,n=>cls(n,'fp-added-grid'));
 const newAll=one(id(doc,'st-new'),n=>cls(n,'fp-added-grid'));
 const head=one(recent,n=>cls(n,'ft-section-header'));
 changes.push([newList.sourceCodeLocation.startTag.endOffset,newList.sourceCodeLocation.endTag.startOffset,html.slice(newAll.sourceCodeLocation.startTag.endOffset,newAll.sourceCodeLocation.endTag.startOffset)]);
 mark(newList,'sh-new','Recently added',head,'new');
 const button=one(head,n=>el(n,'data-st-open')==='st-new');
 const buttonText=button.childNodes.find(n=>n.nodeName==='#text');
 changes.push([buttonText.sourceCodeLocation.startOffset,buttonText.sourceCodeLocation.endOffset,'View list ']);
 const everyday=one(doc,n=>cls(n,'ga-link-section'));
 attrs(everyday,' data-shelf-simple');
 mark(one(everyday,n=>cls(n,'ga-link-grid')),'sh-everyday','Everyday calculators and utilities',one(everyday,n=>n.tagName==='h2'),'shortcut',false,false);
 // Restore every old href, ID, and same-page dialog; only replace the redundant Business pager.
 const addCss='<link rel="stylesheet" href="/tools/'+asset+'.css">';
 insert(one(doc,n=>n.tagName==='head').sourceCodeLocation.endTag.startOffset,addCss);
 const oldModule=one(doc,n=>el(n,'src')==='/tools/yh-tool-steady-directory-v3.mjs');
 changes.push([oldModule.sourceCodeLocation.startOffset,oldModule.sourceCodeLocation.endOffset,'<script type="module" src="/tools/'+asset+'-directory.mjs"></script>']);
 for(const [a,b,value] of changes.sort((x,y)=>y[0]-x[0]))html=html.slice(0,a)+value+html.slice(b);
 const updated=parse(html),links=new Set(all(updated,n=>n.tagName==='a').map(n=>el(n,'href')));
 for(const n of all(doc,n=>n.tagName==='a'))assert.ok(links.has(el(n,'href')),el(n,'href'));
 const ids=all(updated,n=>el(n,'id')).map(n=>el(n,'id'));assert.equal(ids.length,new Set(ids).size);
 assert.equal(all(updated,n=>el(n,'data-shelf-list')).length,11);
 return html;
}
const pages=Object.keys(old.assets).filter(f=>f==='tools/index.html'||/^tools\/[a-z0-9-]+\/index\.html$/.test(f)||(f.startsWith('tools/workbench/')&&f.endsWith('.html')));
assert.equal(pages.length,230);
for(const f of pages){
 const html=read(f);
 if(f==='tools/index.html')write(f,directory(html));
 else {
  assert.equal(html.split('</head>').length,2,f);
  write(f,html.replace('</head>','<link rel="stylesheet" href="/tools/'+asset+'.css"></head>'));
 }
}
const original=read('tools/yh-tool-steady-directory-v3.mjs'),start=original.indexOf(' const bGroup='),end=original.indexOf(' let filter=',start);
assert.ok(start>0&&end>start);
const changed=original.slice(0,start)+' const refreshShelves=installShelves(root);\n'+original.slice(end);
assert.ok(changed.includes('  updatePager(input.value+'));
write('tools/'+asset+'-directory.mjs',"import {installShelves} from '/tools/"+asset+".mjs';\n"+
 changed.replace("  updatePager(input.value+'|'+filter);","  for(const group of groups){\n   const count=group.querySelector('.ys-count');\n   const visible=group.querySelectorAll('[data-ys-card]:not([hidden])').length;\n   if(count)count.textContent=visible+' '+(visible===1?'task':'tasks');\n  }")
  .replace("  clear.hidden=!input.value;","  refreshShelves({stack:query.length>0||filter==='saved',key:query.join(' ')+'|'+filter});\n  clear.hidden=!input.value;"));
write('tools/'+asset+'.mjs',src('shelves.mjs'));
write('tools/'+asset+'.css',src('shelves.css'));
const next={...old,assetFingerprint:fingerprint(assets),assets:Object.fromEntries(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)))};
fs.writeFileSync(path.join(out,mf),JSON.stringify(next,null,2)+'\n');
console.log(JSON.stringify({pages:pages.length,shelves:11,fingerprint:next.assetFingerprint}));
