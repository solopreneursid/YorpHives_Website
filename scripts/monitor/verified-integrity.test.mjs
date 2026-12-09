import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {verifyManifest,verifyBytes} from './verified-integrity.mjs';const hash=x=>createHash('sha256').update(x).digest('hex');const assets={'index.html':hash('origin'),'tools/index.html':hash('tools')},assetFingerprint=hash(Object.entries(assets).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+':'+v+'\n').join(''));const m={schemaVersion:1,site:'YorpHives',target:'production',sourceSha:'a'.repeat(40),assetFingerprint,assets},p={sourceSha:m.sourceSha,assetFingerprint,originHomepage:assets['index.html'],transformedHomepage:hash('independently replayed')};
test('bound transformed homepage accepted, arbitrary origin or output drift rejected',()=>{verifyBytes(m,'index.html',Buffer.from('independently replayed'),p);verifyBytes(m,'tools/index.html',Buffer.from('tools'),p);assert.throws(()=>verifyBytes(m,'index.html',Buffer.from('origin'),p));assert.throws(()=>verifyBytes(m,'index.html',Buffer.from('independently replayed plus extra'),p));assert.throws(()=>verifyManifest({...m,sourceSha:'b'.repeat(40)},p));assert.throws(()=>verifyManifest({...m,assets:{...assets,'tools/index.html':hash('drift')}},p));});
// A valid homepage transformation must never authorize a different asset inventory.
test('rejects missing, additional, or traversal asset entries and changed release target',()=>{
 const {['tools/index.html']:removed,...remaining}=assets;
 assert.throws(()=>verifyManifest({...m,assets:remaining},p));
 assert.throws(()=>verifyManifest({...m,assets:{...assets,'extra.js':hash('extra')}},p));
 assert.throws(()=>verifyManifest({...m,assets:{...assets,'../escape':hash('extra')}},p));
 assert.throws(()=>verifyManifest({...m,target:'preview'},p));
 assert.throws(()=>verifyBytes(m,'tools/index.html',Buffer.from('altered'),p));
});
