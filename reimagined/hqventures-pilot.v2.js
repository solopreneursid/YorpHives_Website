// The pilot is separate from the independently qualified product catalog.
// The existing catalog renderer owns the verified count. Reflect that count
// without changing its policy or qualifying the pilot as a verified release.
const pilot=document.getElementById('taxpulse-public-pilot');
const count=document.getElementById('venture-hero-count');
const label=document.getElementById('venture-hero-label');
const total=document.getElementById('venture-total');
const host=document.getElementById('venture-products');
if(pilot&&count&&label&&total&&host){
 const set=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 const sync=()=>{
  const pilotCount=document.querySelectorAll('#venture-portfolio > [data-hqv-pilot]').length||1;
  const pilotSuffix=pilotCount===1?'pilot':'pilots';
  const hasVerified=!count.hidden&&/^[\d,]+$/.test(count.textContent.trim())&&Number(count.textContent.replaceAll(',',''))>0;
  set(label,hasVerified?' verified launch'+(count.textContent.trim()==='1'?'':'es')+' + '+pilotCount+' live '+pilotSuffix:pilotCount+' live public application'+(pilotCount===1?'':'s'));
  set(total,hasVerified?count.textContent.trim()+' verified + '+pilotCount+' live '+pilotSuffix:pilotCount+' live public '+pilotSuffix);
  const empty=host.children.length===1&&host.firstElementChild.classList.contains('empty-state');
  if(host.hidden!==empty)host.hidden=empty;
 };
 const observer=new MutationObserver(sync);
 for(const el of [count,label,total,host])observer.observe(el,{childList:true,subtree:true,characterData:true,...(el===count?{attributes:true,attributeFilter:['hidden']}:{})});
 sync();
}

// Keep the active HQventures hash route; the site router treats unknown hashes as home.
const portfolio=document.getElementById('venture-portfolio');
const portfolioLink=document.getElementById('venture-portfolio-link');
if(portfolio&&portfolioLink){
 portfolioLink.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  portfolio.focus({preventScroll:true});
  portfolio.scrollIntoView({block:'start',behavior:'auto'});
 });
}
