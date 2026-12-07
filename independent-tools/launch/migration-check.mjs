import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
export function inspectMigration(old,candidates,plan){
 function map(rows){const m=new Map();for(const x of rows){assert.ok(/^\/tools\/(?:[a-z0-9-]+\/){1,2}$/.test(x.path)&&x.title,'Invalid route: '+x.path);assert.ok(!m.has(x.path),'Duplicate route: '+x.path);m.set(x.path,x);}return m;}
 const a=map(old.routes),b=map(candidates.routes),p=map(plan.routes);
 assert.equal(plan.activationApproved,false);assert.equal(plan.preserveNonToolRoutes,true);assert.deepEqual(plan.redirects,[]);
 for(const [path] of a){assert.ok(p.has(path),'Existing URL lost: '+path);assert.equal(p.get(path).disposition,b.has(path)?'retain-existing-until-equivalence-approved':'retain-existing');}
 for(const [path] of b){assert.ok(p.has(path),'Candidate missing: '+path);if(!a.has(path))assert.equal(p.get(path).disposition,'candidate-addition-not-approved');}
 assert.equal(p.size,new Set([...a.keys(),...b.keys()]).size);
 const overlap=[...a.keys()].filter(x=>b.has(x)).length;const counts={legacy:a.size,candidates:b.size,overlap,legacyOnly:a.size-overlap,newOnly:b.size-overlap};assert.deepEqual(counts,plan.counts);return counts;
}
