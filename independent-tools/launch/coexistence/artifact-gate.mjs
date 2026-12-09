// Independent fail-closed first-wave artifact verification. Never deploys.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {firstWave} from '../coexistence-plan.mjs';
import policy from '../replay/verified-integrity-policy.json' with {type:'json'};

const sha=b=>createHash('sha256').update(b).digest('hex');
const assets=['growth-core.mjs','holiday-calendars.mjs','growth-ui.mjs','usage-metrics.mjs','locale.mjs','ui.css','analytics-bridge.mjs','analytics-adapter.mjs','policy.mjs'];
export const expectedFiles=Object.freeze([...assets.map(x=>'assets/'+x),...firstWave.map(x=>'pages/'+x.split('/')[2]+'.html'),'index.html','notices.html'].sort());
const MAX_FILE=2*1024*1024,MAX_TOTAL=8*1024*1024;
export async function verifyFirstWave(directory){
  const root=resolve(directory);
  assert.ok((await lstat(root)).isDirectory(),'Expected a real bundle directory');
  const actual=[];
  async function walk(dir,prefix=''){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const name=prefix+entry.name;
      assert.match(name,/^[a-z0-9][a-z0-9._/-]*$/,'Invalid bundle path');
      if(entry.isDirectory()){
        assert.ok(['assets','pages'].includes(name),'Unexpected bundle directory: '+name);
        await walk(join(dir,entry.name),name+'/');
      }else{
        assert.ok(entry.isFile(),'Nonregular bundle file: '+name);
        actual.push(name);
      }
    }
  }
  await walk(root);
  assert.deepEqual(actual.sort(),[...expectedFiles,'manifest.json'].sort(),'Unexpected or missing bundle file');
  const manifestPath=join(root,'manifest.json');
  assert.ok((await lstat(manifestPath)).size<=MAX_FILE,'Oversized manifest');
  const m=JSON.parse(await readFile(manifestPath,'utf8'));
  assert.equal(m.schema,1);
  assert.equal(m.namespace,'/free-tools-next/');
  assert.equal(m.originalFingerprint,policy.assetFingerprint);
  assert.deepEqual(m.firstWave,firstWave);
  assert.equal(m.activationApproved,false);
  assert.equal(m.serviceWorkerEnabled,false);
  assert.ok(m.files&&typeof m.files==='object'&&!Array.isArray(m.files));
  assert.deepEqual(Object.keys(m.files).sort(),expectedFiles,'Manifest inventory mismatch');
  let total=0;
  for(const file of expectedFiles){
    const p=join(root,file),size=(await lstat(p)).size;
    assert.ok(size>0&&size<=MAX_FILE,'Invalid file size: '+file);
    total+=size;assert.ok(total<=MAX_TOTAL,'Bundle exceeds size budget');
    const bytes=await readFile(p);
    assert.equal(sha(bytes),m.files[file],'Artifact digest mismatch: '+file);
    if(file.endsWith('.html')){
      const html=bytes.toString('utf8');
      assert.match(html,/noindex,nofollow/,'Missing preview indexing restriction');
      assert.doesNotMatch(html,/<base\b|<iframe\b|<object\b|<embed\b|serviceWorker|app\.webmanifest/i);
      for(const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi)){
        assert.ok(match[1].startsWith(m.namespace+'assets/'),'Unscoped executable/style reference: '+match[1]);
        assert.ok(expectedFiles.includes(match[1].slice(m.namespace.length)),'Unknown executable/style reference');
      }
    }
  }
  assert.equal(await readFile(join(root,'assets/policy.mjs'),'utf8'),'export const policy=Object.freeze({centralAnalyticsEnabled:false,collector:"/api/insights/collect"});\n');
  return {verified:true,files:expectedFiles.length,totalBytes:total,namespace:m.namespace,firstWave:m.firstWave,originalFingerprint:m.originalFingerprint,activationApproved:false,advancedEnginesIncluded:false,physicalDeviceAcceptance:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error('Usage: node artifact-gate.mjs BUNDLE');
  console.log('FIRST WAVE ARTIFACT GATE',JSON.stringify(await verifyFirstWave(process.argv[2])));
}
