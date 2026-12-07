// Local-only, explicit opt-in pilot. Never transmits events or reads file properties.
import {tools} from './productivity-core.mjs';
const KEY='yh-local-tool-counts-v1',OPT='yh-local-tool-counts-enabled-v1';
const ids=new Set([...tools.map(t=>t.id),'business-days-calculator','word-frequency-counter','reverse-sales-tax-calculator','json-merge-patch','text-to-hex']),events=new Set(['attempt','success','failure','download-click']),MAX=1000000;
function store(){try{return globalThis.localStorage;}catch{return null;}}
function clean(value){const out=Object.create(null);for(const id of ids){const source=value?.[id];if(!source||typeof source!=='object')continue;const counts=Object.create(null);for(const event of events){const n=source[event];if(Number.isSafeInteger(n)&&n>0)counts[event]=Math.min(n,MAX);}if(Object.keys(counts).length)out[id]=counts;}return out;}
export function readCounts(s=store()){try{return clean(JSON.parse(s?.getItem(KEY)||'{}'));}catch{return Object.create(null);}}
export function enabled(s=store()){try{return s?.getItem(OPT)==='1';}catch{return false;}}
export function setEnabled(on,s=store()){if(!s)throw Error('Local storage unavailable.');if(on===true)s.setItem(OPT,'1');else{s.removeItem(OPT);s.removeItem(KEY);}}
export function clearCounts(s=store()){if(!s)throw Error('Local storage unavailable.');s.removeItem(KEY);}
export function countEvent(id,event,s=store()){if(!ids.has(id)||!events.has(event)||!enabled(s))return false;try{const data=readCounts(s);const row=data[id]??(data[id]=Object.create(null));row[event]=Math.min(MAX,(row[event]||0)+1);s.setItem(KEY,JSON.stringify(data));return true;}catch{return false;}}
export function bindDownload(anchor,getId){anchor.addEventListener('click',()=>{if(!anchor.hidden&&anchor.hasAttribute('href')&&anchor.hasAttribute('download'))countEvent(getId(),'download-click');});}
