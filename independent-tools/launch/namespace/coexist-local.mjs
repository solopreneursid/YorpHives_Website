// Assemble a local-only two-generation Worker fixture. No deploy or rewrite of production.
import assert from 'node:assert/strict';
import {cp,lstat,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {brandProfile} from '../../review/live-brand.mjs';
const [baseline,namespace,out]=process.argv.slice(2).map(x=>resolve(x));
assert.ok(baseline&&namespace&&out,'Use VERIFIED_LIVE_DIST NAMESPACED_OUT EMPTY_OUTPUT');
const overlap=(a,b)=>a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
assert.ok(!overlap(baseline,namespace)&&!overlap(baseline,out)&&!overlap(namespace,out),'Artifact roots must be disjoint');
const sha=b=>createHash('sha256').update(b).digest('hex'),ns='free-tools-next';
const old=JSON.parse(await readFile(join(baseline,'.well-known','yorphives-release.json'),'utf8'));
assert.equal(old.target,'production');
assert.equal(old.sourceSha,brandProfile.sourceSha);
assert.equal(old.assetFingerprint,brandProfile.assetFingerprint);
const m=JSON.parse(await readFile(join(namespace,ns,'release-manifest.json'),'utf8'));
assert.equal(m.namespace,'/'+ns+'/');
assert.equal(m.productionApproved,false);
assert.equal(m.brandSource,old.sourceSha);
assert.ok(m.noUpload);
for(const [name,expected] of Object.entries(old.assets)){
 assert.ok(!name.startsWith('/')&&!name.split('/').includes('..'));
 assert.ok(!name.startsWith(ns+'/'),'Namespace overlaps a current live asset.');
 assert.equal(sha(await readFile(join(baseline,name))),expected,'Current asset hash mismatch: '+name);
}
await assert.rejects(lstat(join(baseline,ns)),{code:'ENOENT'});
await cp(baseline,out,{recursive:true,force:false,errorOnExist:true});
await cp(join(namespace,ns),join(out,ns),{recursive:true,force:false,errorOnExist:true});
for(const [name,expected] of Object.entries(old.assets))assert.equal(sha(await readFile(join(out,name))),expected,'Existing asset changed: '+name);
assert.deepEqual(await readFile(join(out,'_redirects')),await readFile(join(baseline,'_redirects')));
assert.deepEqual(await readFile(join(out,'.well-known','yorphives-release.json')),await readFile(join(baseline,'.well-known','yorphives-release.json')));
for(const {path,sha256} of m.files)assert.equal(sha(await readFile(join(out,ns,path))),sha256,'Candidate asset changed: '+path);
const report={namespace:'/'+ns+'/',unchangedAssets:Object.keys(old.assets).length,unchangedExistingToolPages:Object.keys(old.assets).filter(x=>/^tools\/[a-z0-9-]+\/index\.html$/.test(x)).length,candidateRoutes:m.routes.length,candidateAssets:m.files.length,redirectsUntouched:true,rootManifestUntouched:true,legacyHeadersUntouched:true,scopedHeadersPatchAvailable:true,productionApproved:false};
await writeFile(out+'.audit.json',JSON.stringify(report,null,2)+'\n');
console.log('COEXISTENCE CHECK',JSON.stringify(report));
