// Hosted UI audit: inspect every retained operation, both current primary and fallback.
const {chromium}=require('playwright');
const fs=require('node:fs/promises'), path=require('node:path');
const base='https://preview-borrowed-tool-integr.yorphives-v1-review.pages.dev';
const suffix='.yorphives-freemium-review.pages.dev';
const out=process.argv[2];
const brand=/\b(?:Bento\s?PDF|YorpHives PDF Lab|24Picture|Toolknit|Squoosh|CloakIMG|VERT|Offline Office Toolkit|IT[- ]Tools|OmniTools|Unzipify|Invoice PDF Solo|czQR|NeonSig|doc-scanner|Data Cleaner Tool|Dedupe-Local|pdfme|AamirTechs)\b/i;
const allowed=u=>u.origin===base||(u.protocol==='https:'&&u.hostname.endsWith(suffix)&&u.hostname.startsWith('review-'));
const entries=new Map();
function add(url,label){const u=new URL(url,base);if(!allowed(u))throw Error('Non-preview route '+u.href);const key=u.href;const item=entries.get(key)||{url:key,labels:[]};if(!item.labels.includes(label))item.labels.push(label);entries.set(key,item);}
async function main(){
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({headless:true});
 const data=await browser.newContext({serviceWorkers:'block'});
 try{
  const r=await data.request.get(base+'/freemium-preview/studio-manifest.json',{timeout:30000});
  if(!r.ok())throw Error('Directory manifest HTTP '+r.status());
  const m=await r.json();if(m.operationCount!==63||m.cardCount!==34)throw Error('Catalog coverage changed');
  for(const g of m.groups)for(const c of g.cards)for(const a of c.actions){add(a.href,a.label);if(a.original)add(a.original,a.label+' fallback');}
  for(const a of m.converter.actions)add(a.href,a.label);
  // Ensure a complete audit even when a candidate failed the directory availability gate.
  add(base+'/tools/','Free Tools directory');
  add(base+'/#tools','Homepage directory');
  for(const slug of ['image-compress','resize-image','batch-convert','crop-image','rotate-image','add-watermark','svg-to-png'])add(base+'/freemium-preview/'+slug+'.html','Image workspace '+slug);
  for(const app of ['bentopdf','vert','squoosh','toolkit','extra-invoice','extra-czqr','extra-checksum','extra-data-cleaner','extra-unzipify','extra-certificate','extra-renamer','extra-omnitools','extra-it-tools','extra-doc-scanner','extra-cloakimg'])add('https://review-'+app+suffix+'/','Application '+app);
  for(const p of ['file-converter','text-toolkit','sheet-cleaner','qr-barcode-maker','doc-generator','pdf-toolkit','image-tools'])add('https://review-toolkit'+suffix+'/tools/'+p+'/','Office '+p);
  add('https://review-toolkit'+suffix+'/neonsig/','File Inspector');
  add('https://review-extra-czqr'+suffix+'/reader.html','QR scanner');
  for(const p of ['/convert','/settings','/about'])add('https://review-vert'+suffix+p,'Converter '+p);
  const queue=[...entries.values()];const results=[];
  async function worker(){
   const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
   await context.route('**/*',r=>{try{const u=new URL(r.request().url());return allowed(u)||['blob:','data:'].includes(u.protocol)?r.continue():r.abort()}catch{return r.abort()}});
   const page=await context.newPage();
   try{while(queue.length){
    const item=queue.shift(),row={...item,issues:[],viewports:[]};
    try{
     for(const vp of [{width:1440,height:900},{width:390,height:844}]){
      await page.setViewportSize(vp);
      await page.goto('about:blank');
      const res=await page.goto(item.url,{waitUntil:'domcontentloaded',timeout:20000});
      if(!res?.ok()){row.issues.push({viewport:vp.width,kind:'HTTP',status:res?.status()});break;}
      await page.waitForTimeout(1400);
      const p=await page.evaluate(()=>{
       const isVisible=e=>{if(!e||e.closest('[hidden]'))return false;const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&e.getClientRects().length>0;};
       const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
       const fragments=[];let n;
       while(n=walker.nextNode())if(isVisible(n.parentElement)&&!n.parentElement.closest('script,style,textarea,input,[contenteditable]')&&n.textContent.trim())fragments.push(n.textContent.trim().slice(0,300));
       const images=[...document.images].filter(isVisible).map(e=>({alt:e.alt,src:e.getAttribute('src')||''}));
       const links=[...document.querySelectorAll('a[href]')].filter(isVisible).map(e=>({text:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,150),href:e.getAttribute('href')}));
       return {title:document.title,fragments,images,links,overflow:document.documentElement.scrollWidth>innerWidth+3,overflowElements:[...document.querySelectorAll('body *')].filter(e=>isVisible(e)&&e.getBoundingClientRect().right>innerWidth+3).slice(0,12).map(e=>({tag:e.tagName,id:e.id,classes:String(e.className).slice(0,120),right:Math.round(e.getBoundingClientRect().right)})),empty:document.body.innerText.trim().length<35};
      });
      const findings=[...new Set([p.title,...p.fragments,...p.images.map(x=>x.alt),...p.links.map(x=>x.text)].filter(x=>brand.test(x)))].slice(0,30);
      if(findings.length)row.issues.push({viewport:vp.width,kind:'visible upstream identity',findings});
      const promo=p.links.filter(x=>/discord\.gg|discord\.com\/invite|paypal\.com\/paypalme|github\.com\/(?:VERT-sh\/VERT|cyberzilla\/czQR|aamirtechs|Dinoosauro\/Unzipify)/i.test(x.href||''));
      if(promo.length)row.issues.push({viewport:vp.width,kind:'upstream navigation or promotional link',links:promo});
      if(p.overflow)row.issues.push({viewport:vp.width,kind:'horizontal overflow',elements:p.overflowElements});
      if(p.empty)row.issues.push({viewport:vp.width,kind:'empty page'});
      const i=results.length+Math.random().toString(36).slice(2,8);
      if(row.issues.length)await page.screenshot({path:path.join(out,'finding-'+i+'-'+vp.width+'.png'),fullPage:false,timeout:10000}).catch(()=>{});
      row.viewports.push(vp.width);
     }
    }catch(e){row.issues.push({kind:'navigation failure',error:String(e).slice(0,400)});}
    results.push(row);console.log('UI AUDIT',row.issues.length?'FINDINGS':'PASS',item.url,row.issues.length);if(row.issues.length)console.log('UI AUDIT DETAILS',JSON.stringify(row.issues));
   }}finally{await context.close();}
  }
  await Promise.all(Array.from({length:4},worker));
  const summary={routes:results.length,clean:results.filter(x=>!x.issues.length).length,findings:results.filter(x=>x.issues.length).length,results};
  await fs.writeFile(path.join(out,'audit.json'),JSON.stringify(summary,null,2));
  console.log('HOSTED UI AUDIT SUMMARY',JSON.stringify({routes:summary.routes,clean:summary.clean,findings:summary.findings}));
  if(summary.findings)process.exitCode=1;
 }finally{await data.close();await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
