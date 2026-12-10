// Local Cloudflare Workers simulator. Never deploys, tunnels, or calls production APIs.
const {Miniflare,convertV4MiniflareOptions}=require('miniflare');
const {resolve,join}=require('node:path');
const assert=require('node:assert/strict');
const {buildSync}=require('esbuild');
const [source,assets]=process.argv.slice(2).map(x=>resolve(x));
assert.ok(source&&assets,'Use ORIGINAL_SOURCE LOCAL_COEXISTENCE_DIST');
const script=buildSync({entryPoints:[join(source,'edge','worker.mjs')],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false}).outputFiles[0].text;
const mf=new Miniflare(convertV4MiniflareOptions({
 host:'127.0.0.1',port:8769,workers:[{
 name:'yorphives-legacy-compatibility',
 compatibilityDate:'2026-11-17',modules:true,script,
 assets:{directory:assets,binding:'ASSETS',run_worker_first:['/api/*'],assetConfig:{not_found_handling:'404-page'}}
 }]
}));
mf.ready.then(url=>console.log('Local Worker fixture ready at',url.href)).catch(async e=>{console.error(e.stack||e);await mf.dispose().catch(()=>{});process.exit(1);});
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>void mf.dispose().finally(()=>process.exit()));
