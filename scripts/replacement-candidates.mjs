// Preview-only reachability check. Never publish a candidate without exact source identity.
export async function availableCandidates(candidates){
 const results=await Promise.all(candidates.map(async c=>{
  const result={...c,available:false,reason:'Deployment not verified',routesReady:{}};
  if(process.env.CF_PAGES!=='1')return result;
  try{
   const get=async path=>fetch(new URL(path,c.origin),{redirect:'error',signal:AbortSignal.timeout(6000),headers:{'User-Agent':'YorpHives-Preview-Check/1'}});
   const res=await get('/replacement-source.json');
   if(!res.ok||!(res.headers.get('content-type')||'').includes('json'))return result;
   const data=await res.json();
   if(data.app!==c.id||data.source?.sha!==c.source.sha||data.source?.repository!==c.source.repository||data.productionApproved!==false)return result;
   const root=await get('/');
   if(!root.ok||!(root.headers.get('content-type')||'').includes('text/html'))return result;
   const page=await root.text();
   if(!page.includes('Preview · source &amp; license')||/Nothing is here yet/i.test(page))return result;
   result.available=true;
   result.reason='Hosted entry verified; processing tests pending';
   const paths=[...new Set(Object.values(c.routes))];
   const ready=await Promise.all(paths.map(async path=>{
    if(path==='/')return [path,true];
    try{const r=await get(path);return [path,r.ok&&(r.headers.get('content-type')||'').includes('text/html')&&!/Nothing is here yet/i.test(await r.text())];}catch{return [path,false];}
   }));
   result.routesReady=Object.fromEntries(ready);
  }catch(e){result.reason='Preview unavailable or source mismatch';}
  return result;
 }));
 return results;
}
