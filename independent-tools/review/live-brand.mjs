// Shared first-party chrome, based on the verified production YorpHives A–Z and tool styles.
import {cp,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {galleryPage} from './gallery.mjs';
export const brandProfile=Object.freeze({
 origin:'https://yorphives.com',
 sourceSha:'08c982fc025e3836992b9c2b7cde63b3db16927f',
 assetFingerprint:'c50f9a82fbff79d8130238af50594ff7ae738d6d16dc367b68616aed5977431b',
 directorySha256:'0e8021f92d80773ebe550b5d1666002b9de51849339c4a8f65c5bac98507a136',
 directoryCssSha256:'149e64567d3b74a7c33b4c3e5b4c41ae5ebdaad45227aa886633819c85a37647',
 toolCssSha256:'dd1ca932d4ec9ace3b324c9286021c373f5f4eb3fda0faa0ff0d20dd7bc1baae',
 logoSha256:'a64be75da6e649adf15325c3c5f2fb26ad88fc7c6d357d875dbdd21c686d27e6'
});
const home=brandProfile.origin+'/#home',ventures=brandProfile.origin+'/#ventures',connect=brandProfile.origin+'/#hqconnect',privacy=brandProfile.origin+'/privacy/';
const logo='<img src="/tools/brand-icon.webp" width="38" height="38" alt=""><span class="yhb-word">yorp<span>Hives</span><small>MAKE IDEAS USEFUL</small></span>';
const nav=()=>'<a href="'+home+'">Home</a><a href="'+ventures+'">HQventures</a><a href="/tools/" aria-current="page">Free tools</a>';
const a=(url,text)=>'<a href="'+url+'">'+text+'</a>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function header(id){
 return '<a class="yhb-skip" href="#'+esc(id)+'">Skip to content</a><header class="yhb-header" data-yh-site-brand><div class="yhb-header-inner"><a class="yhb-brand" href="'+home+'" aria-label="YorpHives home">'+logo+'</a><nav class="yhb-nav" aria-label="Main navigation">'+nav()+'</nav><a class="yhb-cta" href="'+connect+'">HQconnect</a><span class="yhb-preview">Private preview</span><details class="yhb-mobile"><summary>Menu</summary><nav aria-label="Mobile navigation">'+nav()+a(connect,'HQconnect')+'</nav></details></div></header>';
}
function footer(id){
 const body='<div><strong>Explore</strong>'+a(home,'Home')+a(ventures,'HQventures')+a('/tools/','Free tools')+a('/tools/?category=business#ys-group-business','Business tools')+'</div><div><strong>Connect</strong>'+a(connect,'HQconnect')+a(brandProfile.origin+'/#contact','Contact')+a(privacy,'Privacy policy')+'</div>';
 return '<footer class="yhb-footer" data-yh-site-footer><div class="yhb-footer-main"><a class="yhb-brand" href="'+home+'" aria-label="YorpHives home">'+logo+'</a><div class="yhb-footer-links">'+body+'</div></div><div class="yhb-footer-bottom"><span>© 2026 YorpHives</span><span>Useful things, made simple.</span><a href="#'+esc(id)+'">Back to top</a></div></footer>';
}
function breadcrumb(name,{business=false}={}){
 return '<nav class="yhb-breadcrumb" aria-label="Breadcrumb">'+a(home,'Home')+'<span aria-hidden="true">/</span>'+a('/tools/','Free tools')+'<span aria-hidden="true">/</span>'+(business?a('/tools/?category=business#ys-group-business','Business Studio')+'<span aria-hidden="true">/</span>':'')+'<strong aria-current="page">'+name+'</strong></nav>';
}
const cleanTitle=s=>s.replace(/\s*[|·–-]\s*YorpHives[\s\S]*$/i,'').trim().slice(0,140);
function brandPage(html,path){
 if(!/<body(?:\s|>)/i.test(html)){
  const at=html.search(/<main(?:\s|>)/i);
  if(at<0)throw Error('Missing a page body: '+path);
  const head=html.slice(0,at).replace(/<!doctype html>/i,'');
  html='<!doctype html><html lang="en"><head>'+head+'</head><body>'+html.slice(at)+'</body></html>';
 }
 const title=path==='index.html'||path==='tools/index.html'||path==='freemium-preview/replacements.html'?'All tools':cleanTitle(html.match(/<title>([^<]+)<\/title>/i)?.[1]??'Tool');
 html=galleryPage(html,path);
 const first=html.match(/<main\b[^>]*>/i);
 if(!first)throw Error('Branding needs a main landmark: '+path);
 const main=first[0],id=main.match(/\bid=["']([\w-]+)["']/i)?.[1]??'yh-main';
 const mainAttrs=(/\sid\s*=/i.test(main)?'':' id="yh-main"')+(/\stabindex\s*=/i.test(main)?'':' tabindex="-1"');
 const mainTag=main.slice(0,-1)+mainAttrs+'>';
 let before=html.slice(0,first.index),after=html.slice(first.index+main.length);
 const bodyMatch=before.match(/<body\b[^>]*>/i);
 if(!bodyMatch)throw Error('Missing page body before main: '+path);
 const at=bodyMatch.index+bodyMatch[0].length;
 const body=bodyMatch[0].replace(/class=(["'])([^"']*)\1/i,(_,q,x)=>'class='+q+x+' yh-brand'+q);
 let head=before.slice(0,bodyMatch.index)+(body===bodyMatch[0]?body.slice(0,-1)+' class="yh-brand">':body);
 const themeTag='<meta name="theme-color" content="#081b29">';
 head=/<meta name="theme-color" content="[^"]+">/i.test(head)
  ?head.replace(/<meta name="theme-color" content="[^"]+">/i,themeTag)
  :head.replace(/<\/head>/i,themeTag+'</head>');
 if(!/<\/head>/i.test(head))throw Error('Missing page head: '+path);
 head=head.replace(/<\/head>/i,'<link rel="stylesheet" href="/live-brand.css"><link rel="stylesheet" href="/gallery.css"></head>');
 before=before.slice(at).replace(/<header\b[^>]*>[\s\S]*?<\/header>/i,'').replace(/<a\b(?=[^>]*\bclass=["'](?:skip|skip-link|com-skip)["'])[^>]*>[\s\S]*?<\/a>/gi,'');
 // The shared site footer owns navigation and credits. Older workspace
 // templates have a second link strip inside main; do not render it.
 const endMain=after.search(/<\/main\s*>/i);
 if(endMain<0)throw Error('Missing main end tag: '+path);
 const workspace=after.slice(0,endMain).replace(/<footer\b[^>]*>[\s\S]*?<\/footer\s*>/gi,'');
 after=workspace+after.slice(endMain).replace(/<\/body>/i,footer(id)+'</body>');
 return head+header(id)+before+mainTag+breadcrumb(title,{business:/^commercial\/[a-z0-9-]+\/index\.html$/.test(path)})+after;
}
export async function applyLiveBrand(source,out){
 const path=join(out,'tools','brand-icon.webp'),logoBytes=await readFile(path);
 if(createHash('sha256').update(logoBytes).digest('hex')!==brandProfile.logoSha256)throw Error('Production YorpHives mark differs from the bundled mark.');
 for(const name of ['live-brand.css','gallery.css'])await cp(join(source,name),join(out,name));
 let count=0;
 async function walk(dir){
  for(const f of await readdir(dir,{withFileTypes:true})){
   const p=join(dir,f.name);
   if(f.isDirectory())await walk(p);
   else if(f.name.endsWith('.html')){
    const loc=relative(out,p);
    await writeFile(p,brandPage(await readFile(p,'utf8'),loc));count++;
   }
  }
 }
 await walk(out);
 await writeFile(join(out,'live-brand-profile.json'),JSON.stringify({...brandProfile,styledPages:count,theme:'harbor-v1',metricsEnabled:false},null,2)+'\n');
 return count;
}
