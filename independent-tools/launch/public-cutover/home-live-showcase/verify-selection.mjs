import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=path.resolve(process.argv[2]);
const imp=f=>import(pathToFileURL(path.join(dir,f)).href);
const {selectPicks,toolItems,launchedApps}=await imp('showcase-shelf-v2.mjs');
const {tools}=await imp('tools/workbench/productivity-core.mjs');
const registry=toolItems(tools),product={type:'product',published:true,visibility:'public',
 launchStatus:'launched',name:'Reviewed release',description:'A published product.',url:'reviewed-release/',date:'2026-11-01',
 headquartersReview:{status:'qualified',marketResearch:'passed',businessAnalysis:'passed',evidenceSha256:'f'.repeat(64)},
 founderApproval:{status:'approved',approvedOn:'2026-11-01'}};
assert.equal(launchedApps([product,{...product,visibility:'private'},{...product,founderApproval:{status:'pending'}}]).length,1);
assert.equal(selectPicks([]).length,0);
const appA=launchedApps([product])[0],appB={...appA,href:'/second-pilot/'};
const all=[...registry,appA,appB,appA];
const seen=new Set();
let seed=193;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let previous=[];
for(let i=0;i<1000;i++){
 const picks=selectPicks(all,{rng,previous});
 assert.equal(picks.length,6);assert.equal(new Set(picks.map(x=>x.href)).size,6);
 assert.equal(picks.filter(x=>x.kind==='app').length,2);
 assert.ok(picks.some(x=>x.commerce===true));
 for(const pick of picks)seen.add(pick.href);
 previous=picks;
}
assert.equal(seen.size,registry.length+2,'Every registered tool should be eligible across different draws');
console.log(JSON.stringify({shuffles:1000,registeredTools:registry.length,uniqueCards:6,publicApps:2,allToolsSelectable:true,privateLaunchesExcluded:true}));
