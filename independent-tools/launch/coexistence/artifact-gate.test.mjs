import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyFirstWave,expectedFiles} from './artifact-gate.mjs';
import {firstWave} from '../coexistence-plan.mjs';
import policy from '../replay/verified-integrity-policy.json' with {type:'json'};
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'yh-wave-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'assets'));await mkdir(join(root,'pages'));
 const files={};
 for(const f of expectedFiles){
  const value=f.endsWith('.html')?'<meta name="robots" content="noindex,nofollow"><script src="/free-tools-next/assets/growth-ui.mjs"></script>':f==='assets/policy.mjs'?'export const policy=Object.freeze({centralAnalyticsEnabled:false,collector:"/api/insights/collect"});\n':'// fixture\n';
  await writeFile(join(root,f),value);files[f]=sha(value);
 }
 const manifest={schema:1,namespace:'/free-tools-next/',originalFingerprint:policy.assetFingerprint,files,firstWave,activationApproved:false,serviceWorkerEnabled:false};
 await writeFile(join(root,'manifest.json'),JSON.stringify(manifest));
 return {root,manifest};
}
test('strictly scoped first wave passes without authorizing release',async t=>{const {root}=await fixture(t);const result=await verifyFirstWave(root);assert.equal(result.verified,true);assert.equal(result.activationApproved,false);});
test('rejects unlisted binary even if manifest claims it',async t=>{const {root,manifest}=await fixture(t);await writeFile(join(root,'assets/extra.wasm'),'binary');manifest.files['assets/extra.wasm']=sha('binary');await writeFile(join(root,'manifest.json'),JSON.stringify(manifest));await assert.rejects(verifyFirstWave(root),/Unexpected or missing/);});
test('rejects drift and namespace escape even with recomputed hash',async t=>{const {root,manifest}=await fixture(t);const p='index.html',v='<meta content="noindex,nofollow"><script src="/legacy.js"></script>';await writeFile(join(root,p),v);await assert.rejects(verifyFirstWave(root),/digest mismatch/);manifest.files[p]=sha(v);await writeFile(join(root,'manifest.json'),JSON.stringify(manifest));await assert.rejects(verifyFirstWave(root),/Unscoped/);});
test('rejects symlinks and missing files',async t=>{const {root}=await fixture(t);await rm(join(root,'assets/ui.css'));await assert.rejects(verifyFirstWave(root),/Unexpected or missing/);await symlink('growth-ui.mjs',join(root,'assets/ui.css'));await assert.rejects(verifyFirstWave(root),/Nonregular/);});
test('rejects premature activation',async t=>{const {root,manifest}=await fixture(t);manifest.activationApproved=true;await writeFile(join(root,'manifest.json'),JSON.stringify(manifest));await assert.rejects(verifyFirstWave(root));});
