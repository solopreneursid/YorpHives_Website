// Selective migration plan; never produces a production deployable site.
import {readFile,writeFile,mkdir} from 'node:fs/promises';import {resolve,join} from 'node:path';import assert from 'node:assert/strict';
const home=new URL('./',import.meta.url),load=async n=>JSON.parse(await readFile(new URL(n,home),'utf8'));
export const firstWave=Object.freeze(['business-days-calculator','word-frequency-counter','reverse-sales-tax-calculator','json-merge-patch','text-to-hex'].map(x=>'/tools/'+x+'/'));
export function routingPlan(legacy,candidates){
 const old=new Set(legacy.routes.map(x=>x.path)),fresh=new Set(candidates.routes.map(x=>x.path));
 assert.equal(old.size,143);assert.equal(fresh.size,74);for(const path of firstWave)assert.ok(old.has(path)&&fresh.has(path));
 return {version:1,activationApproved:false,default:'current-production',namespace:'/free-tools-next/',phaseOne:{candidatePaths:firstWave,routeSwitchEnabled:false},retainedPaths:[...old].sort(),unapprovedAdditions:[...fresh].filter(p=>!old.has(p)).sort(),blocked:['exact production artifact backup','homepage origin and transformation verification','scoped asset and service worker integration','full route functional equivalence','founder approval'],rollback:{mode:'restore previous verified worker deployment and routes',rehearsedOnLive:false}};
}
export function routeFor(path,plan,enabled=false){if(!enabled)return 'current-production';if(plan.phaseOne.candidatePaths.includes(path))return 'candidate';return 'current-production';}
export async function main(out){const plan=routingPlan(await load('production-catalog-snapshot.json'),await load('preview-route-snapshot.json'));await mkdir(out,{recursive:true});await writeFile(join(out,'coexistence-plan.json'),JSON.stringify(plan,null,2));console.log('COEXISTENCE PLAN',JSON.stringify({retained:plan.retainedPaths.length,firstWave:plan.phaseOne.candidatePaths.length,unapprovedAdditions:plan.unapprovedAdditions.length,activation:false}));}
if(process.argv[1]&&resolve(process.argv[1])===resolve(new URL(import.meta.url).pathname))await main(resolve(process.argv[2]));
