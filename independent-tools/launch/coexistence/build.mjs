// Build an intentionally narrow first-wave bundle. No production files modified.
import {mkdir,writeFile,readFile,cp,readdir,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {growthPages} from '../../review/growth-pages.mjs';
import {firstWave} from '../coexistence-plan.mjs';
const root=new URL('../../review/',import.meta.url),here=new URL('./',import.meta.url);
const args=process.argv.slice(2);if(args.length!==3)throw Error('Separate candidate, original and output paths required');
const [candidate,legacy,out]=args.map(x=>resolve(x));
const overlaps=(a,b)=>a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
assert.ok(!overlaps(out,legacy)&&!overlaps(out,candidate)&&!overlaps(candidate,legacy),'Artifact roots must be disjoint');
await mkdir(out,{recursive:false});
const ns='/free-tools-next/',sha=b=>createHash('sha256').update(b).digest('hex'),read=p=>readFile(p,'utf8');
const baseline=JSON.parse(await read(join(legacy,'.well-known/yorphives-release.json')));
assert.equal(baseline.assetFingerprint,'c50f9a82fbff79d8130238af50594ff7ae738d6d16dc367b68616aed5977431b');
const all=JSON.parse(await readFile(new URL('../production-catalog-snapshot.json',import.meta.url),'utf8')).routes;
assert.equal(all.length,143);
for(const {path} of all){const name=path.slice(1)+'index.html';assert.equal(sha(await readFile(join(legacy,name))),baseline.assets[name],'Original route mismatch: '+path);}
await mkdir(join(out,'assets'),{recursive:true});await mkdir(join(out,'pages'),{recursive:true});
for(const f of ['growth-core.mjs','holiday-calendars.mjs','growth-ui.mjs'])await cp(join(candidate,f),join(out,'assets',f));
let metrics=await readFile(new URL('usage-metrics.mjs',root),'utf8');metrics=metrics.replace("import {tools} from './productivity-core.mjs';","").replace("...tools.map(t=>t.id),","").replaceAll('yh-local-tool-counts','yh-next-local-tool-counts');
assert.ok(!metrics.includes('productivity-core'));await writeFile(join(out,'assets','usage-metrics.mjs'),metrics);
for(const f of ['locale.mjs','ui.css','analytics-bridge.mjs'])await cp(new URL(f,here),join(out,'assets',f));
await cp(new URL('../analytics-adapter.mjs',import.meta.url),join(out,'assets','analytics-adapter.mjs'));
await writeFile(join(out,'assets','policy.mjs'),'export const policy=Object.freeze({centralAnalyticsEnabled:false,collector:"/api/insights/collect"});\n');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const p of growthPages){assert.ok(firstWave.includes('/tools/'+p.id+'/'));let h=await read(join(candidate,'tools',p.id,'index.html'));
 h=h.replace(/<link rel="(?:manifest|stylesheet)"[^>]*>/g,'').replace(/<script type="module"[^>]*><\/script>/g,'');
 h=h.replace('</head>','<link rel="stylesheet" href="'+ns+'assets/ui.css"><script type="module" src="'+ns+'assets/growth-ui.mjs"></script><script type="module" src="'+ns+'assets/locale.mjs"></script><script type="module" src="'+ns+'assets/analytics-bridge.mjs"></script></head>');
 h=h.replace('<body><main>','<body><a class="skip" href="#main">Skip to content</a><main id="main"><nav aria-label="Tool navigation"><a href="/tools/">Existing tool directory</a> · <a href="'+ns+'">Candidate directory</a></nav><label>Language<select id="next-lang"><option value="en">English</option><option value="hi">हिन्दी</option><option value="es">Español</option></select></label>');
 h=h.replace('href="/notices.html"','href="'+ns+'notices.html"').replace('</main>','<section aria-label="Optional analytics"><h2>Privacy settings</h2><p>Local counts are optional. No central analytics is enabled in this candidate.</p><label><input type="checkbox" id="next-local-counts"> Enable local counts</label><p>Central measurement is disabled pending approval.</p><label><input type="checkbox" id="next-central-consent" disabled> Allow optional central analytics</label><p id="next-consent-status" role="status"></p></section></main>');
 assert.ok(!h.includes('serviceWorker')&&!h.includes('app.webmanifest')&&!h.includes('/productivity.mjs'));await writeFile(join(out,'pages',p.id+'.html'),h);
}
await writeFile(join(out,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Free Tools candidate</title><link rel="stylesheet" href="'+ns+'assets/ui.css"></head><body><main><h1>Isolated first-wave utilities</h1><p>Local rehearsal only. Existing routes remain unchanged by default.</p><ul>'+growthPages.map(p=>'<li><a href="'+ns+'pages/'+p.id+'.html">'+esc(p.title)+'</a></li>').join('')+'</ul><a href="/tools/">Existing tool directory</a></main></body></html>');
await writeFile(join(out,'notices.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>First-wave notices</title></head><body><main><h1>First-wave notices</h1><p>Original browser utilities and published calendar dates. Calendar sources are linked from the calculator. No advanced third-party engine binaries are included in this bundle.</p><a href="'+ns+'">Return</a></main></body></html>');
const files={};async function walk(d,rel=''){for(const e of await readdir(d,{withFileTypes:true})){const p=join(d,e.name),name=rel+e.name;if(e.isDirectory())await walk(p,name+'/');else if(e.isFile())files[name]=sha(await readFile(p));else throw Error('Unexpected special file');}}await walk(out);
await writeFile(join(out,'manifest.json'),JSON.stringify({schema:1,namespace:ns,originalFingerprint:baseline.assetFingerprint,files,firstWave,activationApproved:false,serviceWorkerEnabled:false},null,2));
console.log('NAMESPACED FIRST WAVE',JSON.stringify({assets:Object.keys(files).length,originalRoutes:all.length,productionApproved:false}));
