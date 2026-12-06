// Local qualification only: PDF.js page preview for visual redaction.
export async function attachRedaction(host,form,file,valid){
 const {previewRedactionPage}=await import('./qualified-pdf-redaction.mjs');
 const areas=form.elements.namedItem('areas');if(!areas||!valid())return;
 let current=1,total=1,sequence=0,start=null;const canvas=document.createElement('canvas'),base=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const hint=document.createElement('p');hint.className='ws-hint';hint.textContent='Draw rectangles over information to remove. Review every page and the downloaded result.';
 const selector=document.createElement('select');selector.setAttribute('aria-label','Redaction page');
 const undo=document.createElement('button');undo.type='button';undo.className='ws-secondary';undo.textContent='Undo last rectangle';
 const clear=document.createElement('button');clear.type='button';clear.className='ws-secondary';clear.textContent='Clear all rectangles';
 const message=document.createElement('p');message.setAttribute('aria-live','polite');message.className='ws-hint';
 const read=()=>{try{const a=JSON.parse(areas.value||'[]');return Array.isArray(a)?a:[];}catch{return [];}};
 const write=a=>{areas.value=JSON.stringify(a);areas.dispatchEvent(new Event('change',{bubbles:true}));draw();};
 function draw(){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(base,0,0);ctx.fillStyle='#000';for(const r of read())if(r.page===current)ctx.fillRect(r.x*canvas.width,r.y*canvas.height,r.w*canvas.width,r.h*canvas.height);}
 async function load(page){const id=++sequence;message.textContent='Loading page…';canvas.hidden=true;try{const r=await previewRedactionPage(file,page);if(!valid()||id!==sequence)return;const b=await createImageBitmap(r.blob);try{if(!valid()||id!==sequence)return;total=r.pageCount;current=page;base.width=canvas.width=b.width;base.height=canvas.height=b.height;base.getContext('2d').drawImage(b,0,0);selector.replaceChildren(...Array.from({length:total},(_,i)=>new Option('Page '+(i+1),i+1)));selector.value=String(page);draw();canvas.hidden=false;message.textContent='Page '+page+' of '+total;}finally{b.close();}}catch(e){if(valid()&&id===sequence)message.textContent=String(e.message||e);}}
 const point=e=>{const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
 canvas.className='ws-draw';canvas.setAttribute('aria-label','Draw redaction rectangles on the selected PDF page');
 canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;start=point(e);canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!start)return;const p=point(e);draw();ctx.strokeStyle='#e6aa20';ctx.lineWidth=3;ctx.strokeRect(start.x*canvas.width,start.y*canvas.height,(p.x-start.x)*canvas.width,(p.y-start.y)*canvas.height);});
 canvas.addEventListener('pointerup',e=>{if(!start)return;const p=point(e),a=start;start=null;const x=Math.min(p.x,a.x),y=Math.min(p.y,a.y),w=Math.abs(p.x-a.x),h=Math.abs(p.y-a.y),all=read();if(w>=.008&&h>=.008&&all.length<50)write([...all,{page:current,x,y,w,h}]);draw();});
 canvas.addEventListener('pointercancel',()=>{start=null;draw();});
 selector.addEventListener('change',()=>load(Number(selector.value)));undo.addEventListener('click',()=>write(read().slice(0,-1)));clear.addEventListener('click',()=>write([]));areas.addEventListener('input',()=>{if(valid()&&!canvas.hidden)draw();});
 host.append(hint,selector,canvas,undo,clear,message);host.hidden=false;await load(1);
}
