 const bGroup=groups.find(g=>g.dataset.ysGroup==='business');
 const pager=bGroup?.querySelector('.st-business-page');
 const cards=bGroup?[...bGroup.querySelectorAll('[data-ys-card]')]:[];
 const prev=pager?.querySelector('[data-st-prev]'),next=pager?.querySelector('[data-st-next]'),pageStatus=pager?.querySelector('[data-st-page-status]');
 const limit=3;
 let pageIndex=0,lastKey=null;
 function updatePager(key=lastKey){
  if(!pager)return;
  if(key!==lastKey){lastKey=key;pageIndex=0;}
  const visible=cards.filter(c=>!c.hidden),pageCount=Math.ceil(visible.length/limit);
  const count=bGroup.querySelector(".ys-count");if(count)count.textContent=visible.length+" "+(visible.length===1?"tool":"tools");
  pageIndex=Math.min(pageIndex,Math.max(0,pageCount-1));
  let order=0;for(const c of cards){c.toggleAttribute('data-st-page-hidden',!c.hidden&&(Math.floor(order++/limit)!==pageIndex));}
  pager.hidden=pageCount<=1;
  prev.setAttribute('aria-disabled',String(pageIndex===0));
  next.setAttribute('aria-disabled',String(pageIndex+1>=pageCount));
  pageStatus.textContent=pageCount>0?(pageIndex*limit+1)+'–'+Math.min((pageIndex+1)*limit,visible.length)+' of '+visible.length:'';
 }
 prev?.addEventListener('click',()=>{if(prev.getAttribute('aria-disabled')==='false'){pageIndex--;updatePager();}});
 next?.addEventListener('click',()=>{if(next.getAttribute('aria-disabled')==='false'){pageIndex++;updatePager();}});
