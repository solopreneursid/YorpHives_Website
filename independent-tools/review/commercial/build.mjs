import {mkdir,writeFile,cp} from 'node:fs/promises';
import {join} from 'node:path';
import {loaders} from './tools-map.mjs';

export const specList=Object.freeze(await Promise.all(Object.entries(loaders).map(async([key,loader])=>{
 const {spec,sample,run}=await loader();
 if(!spec||spec.id!==key||typeof spec.title!=='string'||typeof spec.description!=='string'||typeof sample!=='function'||typeof run!=='function')throw Error('Invalid commercial tool: '+key);
 const hasBadForm=x=>!Array.isArray(x)||new Set(x.map(s=>s.id)).size!==x.length||x.some(f=>!/^[a-zA-Z][\w-]*$/.test(f.id??''));
 if(hasBadForm(spec.files??[])||hasBadForm(spec.fields??[]))throw Error('Invalid form contract: '+key);
 return Object.freeze({...spec,path:'/commercial/'+key+'/',newStudio:true,commerce:true});
})));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const symbol={Accounting:'$',Marketing:'FEED',Merchant:'CASE',Operations:'OPS',Estimating:'PLAN'};
const cards=(list=specList)=>list.map(t=>'<a class="com-card" href="'+t.path+'"><span class="com-symbol" aria-hidden="true">'+esc(symbol[t.category]||'TOOL')+'</span><span><small>'+esc(t.category)+'</small><strong>'+esc(t.title)+'</strong><span>'+esc(t.description)+'</span></span></a>').join('');

export function commercialCards(){
 return '<section class="ft-section ft-engines com-directory" data-ft-home aria-labelledby="com-directory-title"><div class="ft-section-header"><div><p class="ft-kicker">Free tools for business</p><h2 id="com-directory-title">Make the numbers add up</h2></div><a href="/commercial/">All six business tools</a></div><div class="com-grid">'+cards()+'</div></section>';
}
function document(title,body,{tool,assets=''}={}){
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#16392e"><title>'+esc(title)+' | YorpHives Free Tools</title><link rel="icon" href="/tools/brand-icon.webp" type="image/webp"><link rel="stylesheet" href="/engine-studio/studio.css"><link rel="stylesheet" href="/commercial/commercial.css">'+assets+'</head><body'+(tool?' data-commercial-tool="'+esc(tool)+'"':'')+'><a class="com-skip" href="#main">Skip to tool</a><header class="es-header"><div class="es-wrap es-header-inner"><a href="/tools/" class="es-brand"><img src="/tools/brand-icon.webp" width="36" height="36" alt="">Free Tools</a><nav class="com-nav" aria-label="Tool navigation"><a href="/commercial/">Business tools</a><a href="/tools/">All tools</a></nav><span>Private preview</span></div></header><main id="main" class="es-wrap com-main">'+body+'<footer class="com-footer"><span>YorpHives · Free Tools</span><a href="/engine-sources/">Engine sources</a><a href="/tools/">Back to directory</a></footer></main></body></html>';
}
const help=(id,value)=>value?'<p class="es-muted com-help" id="'+id+'-help">'+esc(value)+'</p>':'';
const labelled=(id,x)=>x.help?' aria-describedby="'+id+'-help"':'';
function upload(f){
 const id='file-'+f.id;
 const detail=[f.help,f.maxMiB?'Up to '+f.maxMiB+' MiB per file.':null].filter(Boolean).join(' ');
 return '<div class="com-file"><label class="es-drop com-drop" data-com-drop="'+esc(f.id)+'"><strong>'+esc(f.label)+(f.optional?' <small>Optional</small>':'')+'</strong><span>Drop '+(f.multiple?'files':'a file')+' or choose from your device</span><input type="file" id="'+id+'" accept="'+esc(f.accept)+'"'+(f.multiple?' multiple':'')+(detail?' aria-describedby="'+id+'-help"':'')+'></label>'+help(id,detail)+'<p class="com-filename" id="'+id+'-name" aria-live="polite">No file selected</p></div>';
}
function field(f){
 const id='field-'+f.id, required=f.required?' required':'',label='<label for="'+id+'">'+esc(f.label)+'</label>',by=labelled(id,f),name=' id="'+id+'" name="'+esc(f.id)+'"';
 const attrs=['min','max','step','maxlength'].map(k=>f[k]!=null?' '+k+'="'+esc(f[k])+'"':'').join(''),v=esc(f.value),placeholder=f.placeholder?' placeholder="'+esc(f.placeholder)+'"':'';
 let result;
 if(f.type==='checkbox'){
  result='<label class="es-check" for="'+id+'"><input type="checkbox"'+name+by+(f.value===true||f.value==='true'?' checked':'')+'> '+esc(f.label)+'</label>';
 }else if(f.type==='select'){
  result=label+'<select'+name+by+required+'>'+f.options.map(([a,b])=>'<option value="'+esc(a)+'"'+(String(a)===String(f.value)?' selected':'')+'>'+esc(b)+'</option>').join('')+'</select>';
 }else if(f.type==='textarea'){
  result=label+'<textarea'+name+by+placeholder+attrs+required+' rows="4">'+v+'</textarea>';
 }else{
  const type=['text','number','date'].includes(f.type)?f.type:'text';
  result=label+'<input type="'+type+'"'+name+by+attrs+required+placeholder+' value="'+v+'">';
 }
 return '<div class="com-field">'+result+help(id,f.help)+'</div>';
}
function page(t){
 const intro=Array.isArray(t.instructions)?t.instructions:t.instructions?[t.instructions]:[];
 const form='<form id="com-form" class="com-form" novalidate><div class="es-grid com-grid-work"><section class="es-panel com-input" aria-labelledby="com-input-title"><p class="es-kicker">Step 1</p><h2 id="com-input-title">'+(t.custom?'Add or trace a plan':'Choose your files')+'</h2><div class="com-files">'+(t.files??[]).map(upload).join('')+'</div>'+(t.custom?'<div id="com-custom"></div>':'')+'</section><section class="es-panel" aria-labelledby="com-options-title"><p class="es-kicker">Step 2</p><h2 id="com-options-title">Review your options</h2><div class="com-fields">'+(t.fields??[]).map(field).join('')+'</div><div class="es-actions com-buttons"><button class="es-primary" id="com-run" type="submit">'+esc(t.action||'Run report')+'</button><button id="com-cancel" type="button" hidden>Cancel</button><button id="com-clear" type="button">Reset</button></div><p id="com-status" role="status" aria-live="polite">Add your files or try the sample.</p></section></div></form>';
 const report='<section id="com-result" class="es-panel com-result" hidden aria-labelledby="com-result-title"><p class="es-kicker">Step 3</p><h2 id="com-result-title" tabindex="-1">Review and download</h2><div id="com-metrics" class="com-metrics"></div><p id="com-summary"></p><ul id="com-warnings" class="com-warnings"></ul><div id="com-table"></div><div class="es-actions com-downloads" id="com-downloads"></div></section>';
 const refs=(t.references??[]).filter(x=>Array.isArray(x)&&/^https:\/\//.test(x[1]??'')).map(([label,url])=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>');
 const more='<section class="com-more"><h2>More business tools</h2><div class="com-grid">'+cards(specList.filter(s=>s.id!==t.id).slice(0,3))+'</div></section>';
 const assets=(t.custom?'<link rel="stylesheet" href="/commercial/flooring-ui.css">':'')+'<script type="module" src="/commercial/ui.mjs"></script>';
 return document(t.title,'<section class="es-top com-hero"><p class="es-kicker">'+esc(t.category)+' · Business tools</p><h1>'+esc(t.title)+'</h1><p>'+esc(t.description)+'</p><div class="com-hero-actions"><span class="es-private">Uses your browser · No file uploads</span><button type="button" id="com-sample">Try a sample</button></div></section>'+
 '<section class="es-panel com-guide" aria-label="How to use this tool">'+intro.map(s=>'<p>'+esc(s)+'</p>').join('')+(refs.length?'<p class="com-references">'+refs.join(' <span>·</span> ')+'</p>':'')+'</section>'+form+report+more,{tool:t.id,assets});
}
export async function buildCommercial(root,out){
 const dest=join(out,'commercial');await mkdir(dest,{recursive:true});
 const source=join(root,'commercial');
 for(const f of ['tools-map.mjs','worker.mjs','ui.mjs','commercial.css','flooring-ui.mjs','flooring-ui.css',...Object.keys(loaders).map(id=>id+'.mjs')])await cp(join(source,f),join(dest,f));
 await writeFile(join(dest,'specs.mjs'),'export const commercial=Object.freeze('+JSON.stringify(specList)+');\n');
 for(const tool of specList){
  const dir=join(dest,tool.id);await mkdir(dir,{recursive:true});await writeFile(join(dir,'index.html'),page(tool));
 }
 await writeFile(join(dest,'index.html'),document('Free business tools','<section class="es-top com-hero"><p class="es-kicker">Business workbench</p><h1>Turn files into decisions.</h1><p>Check payouts, feeds, shipping bills, stock, disputes, and flooring estimates. Review the results and take the full report with you.</p><span class="es-private">Free downloads · Everything runs on your device</span></section><section class="com-grid" aria-label="Six business tools">'+cards()+'</section>'));
}
