// Generated into the review service worker. All assets must pass exact SHA-256 checks.
const PREFIX='yh-preview-offline-',CONTROL='yh-preview-offline-control',DISABLED='/__yh_offline_disabled__',CONCURRENCY=6,DEADLINE=95000,REQUEST_TIMEOUT=12000;
async function notify(type,message,extra={}){try{const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of clients)client.postMessage({source:'yh-offline-install',type,message,...extra});}catch{}}
function message(error){return String(error?.message||error).slice(0,500);}
async function readExactAsset(response,size){if(!Number.isSafeInteger(size)||size<0||size>25*1048576)throw Error('Invalid offline asset size.');if(!response.body){if(size===0)return new Uint8Array();throw Error('Missing asset body.');}const reader=response.body.getReader(),bytes=new Uint8Array(size);let offset=0;try{while(true){const {done,value}=await reader.read();if(done)break;if(value.length>size-offset)throw Error('Asset integrity mismatch (response exceeds expected '+size+' bytes)');bytes.set(value,offset);offset+=value.length;}if(offset!==size)throw Error('Asset integrity mismatch (expected '+size+' bytes, received '+offset+')');return bytes;}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}}
async function verifiedResponse(file,signal){
 let response,bytes;for(let attempt=0;attempt<2;attempt++){
  try{const request=new AbortController(),abort=()=>request.abort(signal.reason),timeout=setTimeout(()=>request.abort(Error('Asset request timed out')),REQUEST_TIMEOUT);if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});try{response=await fetch(file.path,{cache:'no-store',credentials:'same-origin',signal:request.signal});if(response.status===200)bytes=await readExactAsset(response,file.size);}finally{clearTimeout(timeout);signal.removeEventListener('abort',abort);}if(response.status===429||response.status>=500){await response.body?.cancel();throw Error('HTTP '+response.status);}break;}
  catch(e){if(signal.aborted||attempt===1)throw Error(file.path+': '+message(e));}
 }
 if(response.status!==200||new URL(response.url).origin!==self.location.origin)throw Error(file.path+': unexpected HTTP response '+response.status);
 // Reject unrelated redirects, including a fallback HTML response from a missing file.
 const finalPath=new URL(response.url).pathname;
 if(ALIASES.get(finalPath)!==file.path)throw Error(file.path+': unexpected redirect to '+finalPath);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(bytes.byteLength!==file.size||digest!==file.sha)throw Error(file.path+': asset integrity mismatch (expected '+file.size+' bytes, received '+bytes.byteLength+')');
 // A reconstructed response contains verified decoded bytes, not a redirected response or
 // transport-specific encoding/length/Vary headers. Retain CSP, noindex and other security headers.
 const headers=new Headers(response.headers);for(const key of ['content-encoding','content-length','transfer-encoding','vary','set-cookie','location','content-range'])headers.delete(key);
 return new Response(bytes,{status:200,headers});
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('Offline installation deadline exceeded')),DEADLINE);
 let cache,completed=0,next=0,failed=null;
 try{
  cache=await caches.open(CACHE);await notify('progress','Verifying application assets…',{completed,total:FILES.length});
  async function work(){while(!failed&&!controller.signal.aborted&&next<FILES.length){const file=FILES[next++];try{const response=await verifiedResponse(file,controller.signal);if(controller.signal.aborted)throw controller.signal.reason;await cache.put(file.path,response);completed++;if(completed%12===0||completed===FILES.length)await notify('progress','Verifying application assets…',{completed,total:FILES.length});}catch(e){if(!failed)failed=Error(file.path+': '+message(e));controller.abort(failed);}}}
  await Promise.all(Array.from({length:Math.min(CONCURRENCY,FILES.length)},work));
  if(failed)throw failed;if(controller.signal.aborted)throw controller.signal.reason;if(completed!==FILES.length)throw Error('Offline snapshot incomplete');
  await self.skipWaiting();
 }catch(e){await caches.delete(CACHE);console.error('OFFLINE INSTALL FAILED',message(e));await notify('error',message(e),{completed,total:FILES.length});throw e;}
 finally{clearTimeout(timer);}
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE&&k!==CONTROL)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.search||!ALIASES.has(u.pathname))return;e.respondWith((async()=>{if(await caches.match(DISABLED,{cacheName:CONTROL}))return fetch(e.request);const hit=await caches.match(ALIASES.get(u.pathname),{cacheName:CACHE});if(hit)return hit;return new Response('Offline snapshot asset missing. Re-enable offline support from Settings when connected.',{status:503,headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}});})());});
