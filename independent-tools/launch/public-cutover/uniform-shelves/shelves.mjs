// Native swipe/trackpad scrolling with optional buttons; never intercept vertical gestures.
export function installShelves(root) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const rafs=new Set();
  let frame=0, searchKey;
  const schedule=(sync)=>{
    rafs.add(sync);
    if (!frame) frame=requestAnimationFrame(()=>{
      frame=0;
      for (const fn of rafs) fn();
      rafs.clear();
    });
  };
  const callbacks=new WeakMap();
  const observer=new ResizeObserver(entries=>{
    for(const entry of entries) schedule(callbacks.get(entry.target));
  });
  const rails=[];
  for (const track of root.querySelectorAll('[data-shelf-list]')) {
    const control=root.querySelector('[data-shelf-controls="'+track.id+'"]');
    const prev=control.querySelector('[data-sh-prev]'), next=control.querySelector('[data-sh-next]');
    const heading=control.closest('section').querySelector('h2');
    const label=heading.textContent.trim();
    const isCategory=track.dataset.shelfList==='category';
    const cards=()=>[...track.children].filter(card=>!card.hidden);
    const max=()=>Math.max(0,track.scrollWidth-track.clientWidth);
    const sync=()=>{
      const scrollable=track.clientWidth>0&&!track.hasAttribute('data-shelf-static')&&max()>3;
      if (!scrollable&&(control.contains(document.activeElement)||track===document.activeElement)) {
        const first=cards()[0];
        (first?.matches('a,button')?first:first?.querySelector('a,button'))?.focus({preventScroll:true});
      }
      control.hidden=!scrollable;
      if (scrollable) {
        // Keep edge buttons focusable so advancing to the end doesn't drop keyboard focus.
        prev.setAttribute('aria-disabled',String(track.scrollLeft<=2));
        next.setAttribute('aria-disabled',String(track.scrollLeft>=max()-2));
        track.tabIndex=0;
        track.setAttribute('role',track.tagName==='UL'?'list':'group');
        track.setAttribute('aria-label',label+', horizontally scrollable');
      } else {
        track.removeAttribute('tabindex');
        track.removeAttribute('role');
        track.removeAttribute('aria-label');
      }
    };
    const go=(direction)=>{
      const end=max(),x=track.scrollLeft,items=cards();
      const bound=track.getBoundingClientRect();
      const position=item=>Math.max(0,Math.min(end,item.getBoundingClientRect().left-bound.left+x-2));
      let goal;
      if(direction==='first'||direction==='last') goal=direction==='first'?0:end;
      else if(direction>0) goal=items.map(position).find(v=>v>x+4)??end;
      else goal=items.map(position).reverse().find(v=>v<x-4)??0;
      track.scrollTo({left:goal,behavior:reduced.matches?'instant':'smooth'});
    };
    prev.addEventListener('click',()=>{if(prev.getAttribute('aria-disabled')==='false')go(-1);});
    next.addEventListener('click',()=>{if(next.getAttribute('aria-disabled')==='false')go(1);});
    track.addEventListener('scroll',()=>schedule(sync),{passive:true});
    track.addEventListener('keydown',event=>{
      if(event.target!==track||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey) return;
      const movement={ArrowLeft:-1,ArrowRight:1,Home:'first',End:'last'}[event.key];
      if(!movement)return;
      event.preventDefault();
      go(movement);
    });
    callbacks.set(track,sync);
    observer.observe(track);
    rails.push({track,sync,isCategory});
  }
  return ({stack,key})=>{
    for (const {track,sync,isCategory} of rails) {
      if(isCategory){
        track.toggleAttribute('data-shelf-static',stack);
        if(key!==searchKey)track.scrollLeft=0;
      }
      schedule(sync);
    }
    searchKey=key;
  };
}
