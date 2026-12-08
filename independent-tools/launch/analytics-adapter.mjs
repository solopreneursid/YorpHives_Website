// Staged adapter for existing production collector; no active preview integration.
const allowed=new Set(['business-days-calculator','word-frequency-counter','reverse-sales-tax-calculator','json-merge-patch','text-to-hex']);
const ORIGIN='https://yorphives.com',KEY='yh-growth-central-consent-v1';
export function createGrowthAnalytics({origin,policy,storage,session,privacy,fetcher,uuid,now=Date.now}){
 const permitted=()=>{try{return origin===ORIGIN&&policy?.centralAnalyticsEnabled===true&&policy?.collector==='/api/insights/collect'&&storage.getItem(KEY)==='allow'&&!privacy();}catch{return false;}};
 const buckets=new Map();let sid=null,sent=0;
 async function send(id,event){
  if(!allowed.has(id)||!['view','complete'].includes(event)||!permitted()||sent>=40)return false;
  const bucket=Math.floor(now()/(event==='view'?300000:60000)),key=id+'|'+event;
  if(buckets.get(key)===bucket)return false;
  try{sid=session.getItem('yh-growth-tab-v1');if(!/^[a-f0-9-]{36}$/i.test(sid||'')){sid=uuid();if(!/^[a-f0-9-]{36}$/i.test(sid))return false;session.setItem('yh-growth-tab-v1',sid);}}catch{return false;}
  if(!permitted())return false;buckets.set(key,bucket);sent++;
  const path='tools/'+id+'/',payload={sessionId:sid,event,consent:'analytics-v2',...(event==='view'?{route:path}:{url:path})};
  try{const r=await fetcher('/api/insights/collect',{method:'POST',mode:'same-origin',credentials:'omit',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});return r.ok;}catch{return false;}
 }
 function consent(allow){try{if(allow&&origin===ORIGIN&&policy?.centralAnalyticsEnabled===true&&!privacy())storage.setItem(KEY,'allow');else{storage.setItem(KEY,'deny');session.removeItem('yh-growth-tab-v1');sid=null;buckets.clear();}}catch{}}
 return {send,consent,enabled:permitted};
}
