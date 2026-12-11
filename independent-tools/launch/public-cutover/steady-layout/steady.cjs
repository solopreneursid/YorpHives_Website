const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),p=require('parse5');
const [base,out]=process.argv.slice(2),mf='.well-known/yorphives-release.json',name='tools/yh-tool-steady-v3';
const sha=b=>createHash('sha256').update(b).digest('hex');
const fp=a=>sha(Object.entries(a).sort(([x],[y])=>x.localeCompare(y)).map(([x,y])=>x+':'+y+'\n').join(''));
const read=f=>fs.readFileSync(path.join(base,f),'utf8');
const manifest=JSON.parse(read(mf));
assert.equal(manifest.assetFingerprint,'768314f742c930172c62a29e07f8cb429f66ae769555e075eb4511a8d1301aeb');
assert.equal(fp(manifest.assets),manifest.assetFingerprint);
for(const [f,h] of Object.entries(manifest.assets))assert.equal(sha(fs.readFileSync(path.join(base,f))),h,f);
assert.ok(!fs.existsSync(out));fs.cpSync(base,out,{recursive:true});
const write=(f,s)=>fs.writeFileSync(path.join(out,f),s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const parse=s=>p.parse(s,{sourceCodeLocationInfo:true});
const attr=(e,k)=>e?.attrs?.find(x=>x.name===k)?.value;
const cls=(e,c)=>attr(e,'class')?.split(/\s+/).includes(c);
const tag=(e,t)=>e?.tagName===t;
const all=(n,test)=>!n?[]:[...(test(n)?[n]:[]),...(n.childNodes||[]).flatMap(c=>all(c,test))];
const find=(n,f)=>all(n,f)[0];
const byId=(n,id)=>find(n,e=>attr(e,'id')===id);
const txt=e=>e.nodeName==='#text'?e.value:(e.childNodes||[]).map(txt).join('');
const inner=e=>p.serialize(e),outer=e=>p.serializeOuter(e),fragment=s=>p.parseFragment(s);
function replace(e,s){assert.ok(e,'missing node');const par=e.parentNode,i=par.childNodes.indexOf(e);assert.ok(i>=0);const ns=fragment(s).childNodes;for(const a of ns)a.parentNode=par;par.childNodes.splice(i,1,...ns);}
function content(e,s){assert.ok(e,'missing node');e.childNodes=fragment(s).childNodes;for(const a of e.childNodes)a.parentNode=e;}
const t=id=>'/tools/workbench/tools/'+id+'/',e=id=>'/tools/workbench/engine-studio/'+id+'/',b=id=>'/tools/workbench/commercial/'+id+'/',l=id=>'/tools/'+id+'/';
const rows=[
 [t('images-to-pdf'),e('pdf-compress'),e('document-scan'),e('photo-pdf')],
 [t('still-video'),t('image-convert'),t('image-cropper'),t('photo-workspace')],
 [e('pdf-compress'),t('images-to-pdf'),e('document-scan'),l('pdf-merge')],
 [e('document-scan'),t('images-to-pdf'),e('pdf-compress'),e('photo-pdf')],
 [e('photo-pdf'),e('pdf-compress'),e('document-scan'),t('images-to-pdf')],
 [e('batch-image-fit'),t('batch-image-converter'),e('image-fit'),t('photo-workspace')],
 [e('image-fit'),e('batch-image-fit'),t('photo-workspace'),t('image-convert')],
 [e('data-clean'),e('csv-reconcile'),t('spreadsheet-merger'),l('csv-to-json')],
 [e('csv-reconcile'),e('data-clean'),t('spreadsheet-merger'),l('csv-to-json')],
 [e('wav-audio'),l('audio-trimmer'),l('audio-merger'),l('audio-volume-adjuster')],
 [t('photo-workspace'),e('image-fit'),e('batch-image-fit'),t('image-watermark')],
 [t('file-workflows'),t('converter'),t('zip-inspect'),t('sha256')],
 [t('converter'),t('file-workflows'),t('batch-image-converter'),l('csv-to-json')],
 [t('business-days-calculator'),l('date-calculator'),t('reverse-sales-tax-calculator'),b('stock-reorder-planner')],
 [t('reverse-sales-tax-calculator'),t('invoice-generator'),l('discount-calculator'),l('break-even-calculator')],
 [t('json-merge-patch'),t('json-format'),l('json-validator'),l('csv-to-json')],
 [t('text-to-hex'),l('base64-tool'),t('sha256'),l('html-entities')],
 [t('word-frequency-counter'),t('word-counter'),l('duplicate-line-remover'),t('text-diff')],
 [l('word-counter'),t('word-frequency-counter'),l('case-converter'),l('duplicate-line-remover')],
 [l('ai-background-remover'),t('photo-workspace'),e('image-fit'),t('image-watermark')],
 [l('image-resizer'),e('batch-image-fit'),t('photo-workspace'),t('image-convert')],
 [l('pdf-compressor'),l('pdf-merge'),t('images-to-pdf'),e('document-scan')],
 [l('pdf-merge'),e('pdf-compress'),t('images-to-pdf'),e('document-scan')],
 [b('shopify-payout-auditor'),e('csv-reconcile'),b('chargeback-evidence-pack'),e('data-clean')],
 [b('feed-change-auditor'),e('data-clean'),e('csv-reconcile'),b('stock-reorder-planner')],
 [b('chargeback-evidence-pack'),b('shopify-payout-auditor'),l('pdf-merge'),e('pdf-compress')],
 [b('shipping-bill-auditor'),e('csv-reconcile'),b('stock-reorder-planner'),e('data-clean')],
 [b('stock-reorder-planner'),e('data-clean'),b('shipping-bill-auditor'),t('business-days-calculator')],
 [b('flooring-plan-to-quote'),t('quotation-generator'),t('business-days-calculator'),l('percentage-calculator')]
];
for(const route of ['jpg-to-png','jpg-to-webp','png-to-jpg','png-to-webp','webp-to-jpg','webp-to-png'])rows.push([t('converter/'+route),t('converter'),e('image-fit'),t('photo-workspace')]);
const relMap=new Map(rows.map(([from,...links])=>[from,links]));
const pageFiles=Object.keys(manifest.assets).filter(f=>f.startsWith('tools/')&&f.endsWith('.html')&&read(f).includes('data-yh-site-tools='));
assert.equal(pageFiles.length,230);
const routeFile=href=>href.endsWith('/')?href.slice(1)+'index.html':href.slice(1);
const route=f=>'/'+f.replace(/\/index\.html$/,'/');
const mainOf=doc=>find(doc,e=>tag(e,'main'));
const docs=new Map(pageFiles.map(f=>[f,parse(read(f))]));
const titles=new Map(pageFiles.map(f=>[route(f),find(mainOf(docs.get(f)),e=>tag(e,'h1'))]).filter(([,e])=>e).map(([url,e])=>[url,txt(e).trim().replace(/\.$/,'')]));
const onlyValid=urls=>[...new Set(urls)].filter(h=>manifest.assets[routeFile(h)]&&titles.has(h));
const business={
 'ys-invoice-quotation':['Documents','Create clean invoices and quotations.'],
 'ys-certificate':['Documents','Create printable certificates.'],
 'ys-business-proposal':['Documents','Make a proposal for a client.'],
 'ys-shopify-payout-auditor':['Accounting','Match Shopify payouts to bank deposits.'],
 'ys-feed-change-auditor':['Commerce','Compare changes between two product feeds.'],
 'ys-chargeback-evidence-pack':['Commerce','Organize evidence for a chargeback response.'],
 'ys-shipping-bill-auditor':['Operations','Check carrier invoices against agreed rates.'],
 'ys-stock-reorder-planner':['Operations','Plan how much stock to reorder and when.'],
 'ys-flooring-plan-to-quote':['Estimating','Turn room measurements into a flooring quote.']
};
const close='<button type="button" class="st-close" data-st-close aria-label="Close">×</button>';
const dialog=(id,title,copy,body)=>'<dialog class="st-drawer" id="'+id+'" aria-labelledby="'+id+'-title"><div class="st-drawer-header"><div><h2 id="'+id+'-title" tabindex="-1">'+title+'</h2><p>'+copy+'</p></div>'+close+'</div><div class="st-drawer-body">'+body+'</div></dialog>';
const trigger=(id,icon,label,count='')=>'<button type="button" class="st-trigger" aria-haspopup="dialog" aria-controls="'+id+'" data-st-open="'+id+'"><span class="fp-icon" aria-hidden="true">'+icon+'</span><strong>'+label+'</strong>'+count+'<span class="st-chevron" aria-hidden="true">→</span></button>';
const relLinks=links=>'<ul class="st-related-grid">'+links.map(h=>'<li><a href="'+h+'"><span>'+esc(titles.get(h))+'</span><span aria-hidden="true">→</span></a></li>').join('')+'</ul>';
let dirs=0,addedRelated=0,repairedRelated=0,linksRemoved=0;
function directory(doc){
 dirs++;
 const root=find(doc,x=>attr(x,'data-yh-studios')!==undefined),dash=byId(root,'yp-dashboard');
 const detected=byId(dash,'yp-detected'),actions=byId(dash,'yp-actions'),status=byId(dash,'yp-status'),clear=byId(dash,'yp-clear');
 const fileDialog=dialog('st-file','Tools for these files','Files are checked on your device. Choose a tool to continue in a new tab.',outer(status)+outer(detected)+outer(actions)+'<div class="st-drawer-actions">'+outer(clear)+'</div>');
 for(const n of [detected,actions,status,clear])replace(n,'');
 content(dash,inner(dash)+'<button class="st-file-trigger" type="button" disabled aria-haspopup="dialog" aria-controls="st-file" data-st-open="st-file">View file suggestions <span aria-hidden="true">→</span></button>');
 const personal=find(root,x=>cls(x,'fp-personal')),fav=byId(personal,'yp-favorites'),recent=byId(personal,'yp-recent'),favFilter=find(personal,x=>attr(x,'data-ys-filter')==='saved');
 const settings=find(personal,x=>tag(x,'a'));assert.ok(fav&&recent&&favFilter&&settings);
 const count=id=>'<span class="fp-count" data-fp-count="'+id+'" hidden></span>';
 const personalNew='<div class="fp-personal st-personal" aria-label="Your tools">'+trigger('st-favorites','☆','Favorites',count('yp-favorites'))+trigger('st-history','◷','Recently opened',count('yp-recent'))+'</div>';
 const personDialog=dialog('st-favorites','Favorites','Saved on this device. Use the star beside a tool to save or remove it.',outer(fav)+'<div class="st-drawer-actions">'+outer(favFilter)+'</div>')+
 dialog('st-history','Recently opened','Local history is optional. Files and inputs are never kept in this list.',outer(recent)+'<div class="st-drawer-actions">'+outer(settings)+'</div>');
 replace(personal,personalNew);
 const added=find(root,x=>cls(x,'fp-added'));
 assert.ok(added);
 const addedGrid=find(added,x=>cls(x,'fp-added-grid')),newLinks=all(addedGrid,x=>tag(x,'a'));
 const label='<button type="button" class="st-all-new" data-st-open="st-new" aria-haspopup="dialog" aria-controls="st-new">See all new tools <span aria-hidden="true">→</span></button>';
 const newDialog=dialog('st-new','Recently added','The newest tools in the directory.',outer(addedGrid));
 content(addedGrid,newLinks.slice(0,3).map(outer).join(''));
 const addHeader=find(added,x=>cls(x,'ft-section-header'));
 content(addHeader,inner(addHeader)+label);
 const group=find(root,x=>attr(x,'data-ys-group')==='business'),grid=find(group,x=>cls(x,'ys-grid'));assert.ok(grid);
 grid.attrs.push({name:'id',value:'st-business-cards'});
 const cards=all(grid,x=>attr(x,'data-ys-card')!==undefined);
 for(const card of cards){
  const id=attr(card,'id'),m=find(card,x=>cls(x,'ys-card-copy'));assert.ok(m,id);
  let choice=business[id];
  if(!choice){
   if(id==='ys-invoice')choice=business['ys-invoice-quotation'];
   else if(id==='ys-certificate-maker')choice=business['ys-certificate'];
   else if(id==='ys-proposal-maker')choice=business['ys-business-proposal'];
  }
  if(!choice)continue; // New cards keep their original category and copy by default.
  const heading=find(m,x=>tag(x,'h3'));
  content(m,'<span class="st-family">'+esc(choice[0])+'</span>'+outer(heading)+'<p>'+esc(choice[1])+'</p>');
 }
 const header=find(group,x=>cls(x,'ys-group-header'));
 replace(header,outer(header)+'<nav class="st-business-page" aria-label="Business tools pages" hidden><button type="button" data-st-prev aria-controls="st-business-cards" aria-label="Previous business tools page">←</button><span role="status" data-st-page-status></span><button type="button" data-st-next aria-controls="st-business-cards" aria-label="Next business tools page">→</button></nav>');
 content(root,inner(root)+fileDialog+personDialog+newDialog);
}
function related(doc,file){
 const main=mainOf(doc),body=find(doc,x=>tag(x,'body')),kind=attr(body,'data-yh-site-tools');
 if(!main||!['legacy','workbench'].includes(kind)||attr(body,'data-gallery')==='reference')return;
 const native=find(main,x=>tag(x,'section')&&(attr(x,'aria-label')==='Related tools'||cls(x,'tool-related')));
 const existing=all(native,x=>tag(x,'a')).map(a=>attr(a,'href')).filter(Boolean);
 const from=route(file),alternatives=onlyValid((relMap.get(from)||[]).filter(u=>u!==from));
 if(native&&existing.length){
   // Existing curated labels, destinations and help content are preserved.
   const p=find(native,x=>tag(x,'ul')||cls(x,'related-links'));
   if(p&&all(p,x=>tag(x,'a')).length){p.attrs.push({name:'data-st-existing-related',value:''});}
   return;
 }
 if(!alternatives.length&&!native)return;
 assert.ok(alternatives.length>=2,from+' has too few verified suggestions');
 const region='<section class="st-related" aria-label="Related tools"><h2>Related tools</h2>'+relLinks(alternatives)+'</section>';
 if(native){replace(native,region);repairedRelated++;}
 else{
  // Leave legacy help sections and privacy controls alone. Put the new links after the workspace.
  const discover=find(main,x=>cls(x,'yh-tool-discover'));
  if(discover){replace(discover,region+outer(discover));}
  else content(main,inner(main)+region);
  addedRelated++;
 }
}
for(const f of pageFiles){
 const d=docs.get(f),s=read(f),body=find(d,x=>tag(x,'body'));
 if(attr(body,'data-yh-site-tools')==='directory')directory(d);else related(d,f);
 const next=p.serialize(d).replace('</head>','<link rel="stylesheet" href="/'+name+'.css"></head>')
 .replace('src="/tools/yh-tool-polish-directory-v2.mjs"','src="/tools/yh-tool-steady-directory-v3.mjs"');
 const updated=attr(body,'data-yh-site-tools')==='directory'?next.replace('</head>','<script type="module" src="/'+name+'.mjs"></script></head>'):next;
 assert.ok(updated.includes('data-yh-site-tools='),f);write(f,updated);
}
assert.equal(dirs,5);assert.equal(repairedRelated,2);assert.ok(addedRelated>=28);
let discovery=read('tools/yh-tool-polish-directory-v2.mjs');
function patch(old,next){assert.ok(discovery.includes(old),old);discovery=discovery.replace(old,next);}
const paging=fs.readFileSync(path.join(__dirname,'pager.inc'),'utf8');
patch(" let filter=params.get('saved')",paging+"\n let filter=params.get('saved')");
patch(" function update(){"," function update(){");
patch("  let hits=[];","  updatePager(input.value+'|'+filter);\n  let hits=[];");
patch("b.closest('.fp-personal')){b.closest('details').open=false;","b.closest('#st-favorites')){b.closest('dialog').close();");
patch(" const target=groups.find(g=>g.dataset.ysGroup===filter&&!g.hidden)||directory;"," const target=groups.find(g=>g.dataset.ysGroup===filter&&!g.hidden)||directory;");
write('tools/yh-tool-steady-directory-v3.mjs',discovery);
for(const ext of ['css','mjs'])write(name+'.'+ext,fs.readFileSync(path.join(__dirname,'steady.'+ext)));
const assets={...manifest.assets};
for(const f of [...pageFiles,name+'.css',name+'.mjs','tools/yh-tool-steady-directory-v3.mjs'])assets[f]=sha(fs.readFileSync(path.join(out,f)));
assert.equal(Object.keys(assets).filter(f=>assets[f]!==manifest.assets[f]).length,233);
const next={...manifest,assetFingerprint:fp(assets),assets:Object.fromEntries(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)))};
write(mf,JSON.stringify(next,null,2)+'\n');
console.log(JSON.stringify({pages:pageFiles.length,dirs,addedRelated,repairedRelated,fingerprint:next.assetFingerprint}));
