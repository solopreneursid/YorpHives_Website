// Ownership and ads.txt behavior preserved. Add the founder-authorized public pilot only to root HTML.
// The independently qualified product catalog and all commercial launch gates remain unchanged.
const ADS_TXT='google.com, pub-9864775895222572, DIRECT, f08c47fec0942fa0\n';
const VERIFY_TAG='<meta name="google-adsense-account" content="ca-pub-9864775895222572">';
const PILOT="<article id=\"taxpulse-public-pilot\" class=\"empty-state\" aria-labelledby=\"taxpulse-pilot-title\"><span class=\"empty-state-mark\" aria-hidden=\"true\">↗</span><div><span class=\"section-kicker\">HQVENTURES · FREE PUBLIC PILOT</span><h3 id=\"taxpulse-pilot-title\">TaxPulse Global</h3><p>Understand your finances, compare job offers, model future cash flow, debt and savings goals in one private, browser-local workspace. No account or payment required.</p><p>Founder-authorized public pilot. Planning estimates only; verified statutory tax calculations, cloud synchronization and paid subscriptions are not available.</p><p><a class=\"venture-empty-link\" href=\"https://taxpulse.yorphives.com/\">Open TaxPulse Global →</a> · <a href=\"https://taxpulse-decision-lab.pages.dev/\">Alternate access</a></p></div></article>";
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/ads.txt'){
   if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{allow:'GET, HEAD'}});
   return new Response(request.method==='HEAD'?null:ADS_TXT,{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
  }
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
  const response=await env.YORPHIVES_LIVE.fetch(request);
  if(!response.ok||!(response.headers.get('content-type')||'').includes('text/html'))return response;
  const rewriter=new HTMLRewriter().on('head',{element(e){e.append(VERIFY_TAG,{html:true})}});
  if(url.pathname==='/'){
   let alreadyPresent=false;
   rewriter.on('#taxpulse-public-pilot',{element(){alreadyPresent=true}}).on('#venture-products',{element(e){if(!alreadyPresent)e.before(PILOT,{html:true})}});
  }
  return rewriter.transform(response);
 }
};
