import assert from 'node:assert/strict';
class Elem{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.events={};this.dataset={};this.value='';this.validity={valid:true};this.hidden=true;this.textContent='';}
 addEventListener(n,fn){(this.events[n]??=[]).push(fn);}
 emit(n,e={preventDefault(){}}){for(const fn of this.events[n]??[])fn(e);}
 append(...e){this.children.push(...e);}
 setAttribute(a,b){this[a]=b;}
 removeAttribute(a){delete this[a];}
 replaceChildren(...e){this.children=e;}
 querySelectorAll(sel){if(sel==='input')return this.children.flatMap(x=>x.tagName==='INPUT'?[x]:x.querySelectorAll('input'));return [];}
 reportValidity(){return true;}
}
const els=new Map(),get=(k)=>{if(!els.has(k))els.set(k,new Elem());return els.get(k);};
globalThis.document={body:{dataset:{studio:'document-scan'}},getElementById:get,createElement:t=>new Elem(t)};
globalThis.window=new Elem();
globalThis.FormData=class{get(k){return {mode:'gray',limit:'1200',scanFormat:'png'}[k];}};
const workers=[];
globalThis.Worker=class{constructor(){workers.push(this);} postMessage(msg){this.payload=msg;} terminate(){this.terminated=true;}};
await import('./studio.mjs');
get('files').files=[new File(['real normal generated scanner fixture'],'scan.png',{type:'image/png'})];
get('files').emit('change');
get('scan-auto').emit('click');
const autodetect=workers.at(-1);
assert.equal(autodetect.payload.tool,'scan-detect');
assert.equal(get('run').disabled,true,'cannot run while automatic corners are being proposed');
const firstCorner=get('scan-fields').querySelectorAll('input')[0];
firstCorner.value='10';firstCorner.emit('input');
assert.equal(autodetect.terminated,true,'manual adjustment supersedes detector');
assert.equal(get('run').disabled,false,'scan now ready to run');
autodetect.onmessage({data:{result:{corners:[{x:.2,y:.2},{x:.8,y:.2},{x:.8,y:.8},{x:.2,y:.8}]}}});
get('options').emit('submit');
const scan=workers.at(-1);
assert.equal(scan.payload.tool,'document-scan');
assert.equal(scan.payload.settings.corners[0].x,.1,'late detector did not overwrite the manual angle');
get('scan-reset').emit('click');
assert.equal(scan.terminated,true,'reset aborts a scan for old corners');
scan.onmessage({data:{result:{blob:new Blob(['stale']),preview:new Blob(['stale'])}}});
assert.equal(get('result').hidden,true,'late scan could not publish stale output');
console.log('Verified detector and render cancellation, late messages ignored, manual selection preserved.');
