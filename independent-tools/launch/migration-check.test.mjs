import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {inspectMigration} from './migration-check.mjs';
const load=async n=>JSON.parse(await readFile(new URL(n,import.meta.url),'utf8'));
const a=await load('./production-catalog-snapshot.json'),b=await load('./preview-route-snapshot.json'),p=await load('./migration-inventory.json');
test('retain all legacy routes and separate unapproved additions',()=>{const r=inspectMigration(a,b,p);assert.equal(r.legacy,143);assert.equal(r.candidates,69);assert.equal(r.overlap+r.legacyOnly,143);});
test('fail closed on deleted routes, redirects or activation',()=>{for(const mutate of [x=>x.routes.shift(),x=>x.redirects.push({from:'/tools/foo/',to:'/tools/bar/'}),x=>x.activationApproved=true,x=>x.routes[0].disposition='replace']){const q=structuredClone(p);mutate(q);assert.throws(()=>inspectMigration(a,b,q));}});
