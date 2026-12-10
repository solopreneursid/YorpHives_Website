import {receiveFiles} from '../file-handoff.mjs';
const $=id=>document.getElementById(id),kind=document.body.dataset.advanced;
const csv=kind==='csv-reconcile',wav=kind==='wav-audio',image=kind==='batch-image-fit',pdf=kind==='pdf-compress',mb=1048576;
const fields=csv?['earlier','later']:['files'],form=$('options'),status=$('progress');
let files=[],staged=Object.create(null),inspect=null,job=null,urls=[];
const el=(tag,text,cls)=>{
 const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;
};
const clickable=(title,fn,aria)=>{const b=el('button',title);b.type='button';b.onclick=fn;if(aria)b.setAttribute('aria-label',aria);return b;};
const fmtBytes=x=>x<1024?x+' B':(x/1024).toLocaleString(undefined,{maximumFractionDigits:1})+' KiB';
function clearResult(){
 $('result').hidden=true;$('output-wave').hidden=true;$('listen').pause();$('listen').removeAttribute('src');$('listen').load();
 $('download').removeAttribute('href');$('report').removeAttribute('href');$('report').hidden=true;
 for(const u of urls)URL.revokeObjectURL(u);urls=[];
 $('overview').replaceChildren();$('details').replaceChildren();$('summary').textContent='';
}
function stop(){
 if(job){job.worker.terminate();clearTimeout(job.timer);job=null;}
 setControls();
}
function fileError(t){
 $('files-status').hidden=!t;$('files-status').textContent=t;
}
function setControls(){
 const locked=job?.kind==='run';
 for(const id of fields)$(id).disabled=locked;
 for(const item of form.elements)if(![ $('run'),$('cancel'),$('key') ].includes(item))item.disabled=locked;
 if(pdf)$('edge').disabled=locked||$('mode').value==='lossless';
 if(csv)$('key').disabled=locked||!inspect?.keys?.length;
 $('cancel').hidden=!locked;
 $('run').disabled=Boolean(job)||!files.length||(csv&&(!inspect?.keys?.length||!$('key').value))||(wav&&!inspect);
 for(const n of $('queue').querySelectorAll('button'))n.disabled=locked||n.dataset.edge==='true';
}
function renderQueue(){
 const q=$('queue');q.replaceChildren();
 for(const [i,file] of files.entries()){
  const label=csv?(i===0?'Earlier: ':'Later: '):(i+1)+'. ';
  const info=wav&&inspect?.details?.[i]?' · '+inspect.details[i].duration.toFixed(2)+' s':'';
  const li=el('li');li.append(el('strong',label+file.name+' · '+fmtBytes(file.size)+info));
  const commands=el('div',undefined,'es-actions');
  if(wav&&files.length>1){
   for(const [delta,text] of [[-1,'Up'],[1,'Down']]){
    const edge=i+delta<0||i+delta>=files.length;
    const b=clickable(text,()=>{const next=files.slice();[next[i],next[i+delta]]=[next[i+delta],next[i]];accept(next);},'Move '+file.name+' '+text.toLowerCase());
    b.dataset.edge=String(edge);commands.append(b);
   }
  }
  commands.append(clickable('Remove',()=>{
   if(csv){delete staged[i===0?'earlier':'later'];$(i===0?'earlier':'later').value='';updatePair();}
   else{ $('files').value='';accept(files.filter((_,j)=>i!==j));}
  },'Remove '+file.name));
  li.append(commands);q.append(li);
 }
 // A one-sided CSV selection is still visible in the drop label.
 for(const id of fields){
  const label=document.querySelector('[data-drop="'+id+'"] span');
  if(csv)label.textContent=staged[id]?.name||(id==='earlier'?'The original or previous export.':'The updated export to compare.');
 }
 setControls();
}
function resetKey(){
 if(!csv)return;
 $('key').replaceChildren(new Option('Add both files to see shared columns',''));
}
function showWave(id,info){
 const c=$(id),x=c.getContext('2d'),w=c.width,h=c.height;
 x.fillStyle='#ecf4ef';x.fillRect(0,0,w,h);x.strokeStyle='#b5cdbd';x.beginPath();x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke();
 x.strokeStyle='#216f52';x.lineWidth=1.4;x.beginPath();
 const bins=info.bins;
 for(let i=0;i<bins.length;i++){
  const xx=(i+.5)*w/bins.length,hi=h/2-bins[i][1]*(h/2-6),lo=h/2-bins[i][0]*(h/2-6);
  x.moveTo(xx,hi);x.lineTo(xx,Math.max(hi+.8,lo));
 }
 x.stroke();
}
function settings(){
 const d=new FormData(form),value=id=>String(d.get(id)||''),n=id=>Number(d.get(id)),t=id=>d.has(id),delim=id=>value(id)==='tab'?'\t':value(id);
 if(pdf)return {mode:value('mode'),edge:n('edge')};
 if(csv)return {key:value('key'),trim:t('trim'),beforeDelimiter:delim('beforeDelimiter'),afterDelimiter:delim('afterDelimiter')};
 if(wav)return {rate:n('rate'),crossfade:n('crossfade'),start:n('start'),end:value('end')===''?null:n('end'),fade:n('fade'),normalize:t('normalize'),noiseProfile:n('noiseProfile')};
 return {format:value('format'),target:n('target')*1024,maxEdge:n('maxEdge'),allowResize:t('allowResize'),includeOver:t('includeOver')};
}
function start(command,mode){
 stop();const options=settings();
 try{
  const worker=new Worker(new URL('./engine-worker.mjs',import.meta.url),{type:'module'}),handle={worker,kind:mode};
  job=handle;setControls();
  handle.timer=setTimeout(()=>{if(job===handle){stop();status.textContent='Processing took too long. Try a smaller selection.';}},mode==='run'?240000:30000);
  worker.onmessage=({data})=>{
   if(job!==handle)return;
   if(data.progress){status.textContent=data.progress;return;}
   stop();
   if(data.error){status.textContent=data.error;return;}
   if(mode==='run'){
    try{present(data.result);}catch(e){status.textContent=e.message;}
    return;
   }
   inspect=data.result;
   if(csv){
    $('key').replaceChildren(new Option(inspect.keys.length?'Choose a shared column':'No shared columns',''),...inspect.keys.map(o=>new Option(o.label,o.id)));
    const suggestions=['id','order id','order_id','email','sku'];
    const suggested=inspect.keys.find(k=>suggestions.includes(k.id));
    if(suggested||inspect.keys.length===1)$('key').value=(suggested||inspect.keys[0]).id;
    status.textContent=inspect.keys.length?inspect.counts[0]+' earlier and '+inspect.counts[1]+' later records. Review the matching column.':'No shared column. Choose other files or check their separators.';
   }else{
    showWave('source-canvas',inspect.overview);$('input-wave').hidden=false;
    $('source-info').textContent=inspect.details[0].rate.toLocaleString()+' Hz · '+inspect.details[0].duration.toFixed(2)+' s';
    status.textContent='Clips ready. Arrange them and choose the edit.';
   }
   renderQueue();
  };
  worker.onerror=()=>{if(job===handle){stop();status.textContent='Could not start the local engine.';}};
  status.textContent=mode==='run'?'Processing on this device…':'Inspecting your files…';
  worker.postMessage({tool:command,files,settings:options});
 }catch(e){stop();status.textContent=e.message;}
}
function accept(next){
 stop();clearResult();fileError('');inspect=null;resetKey();$('input-wave').hidden=true;
 const max=csv?2:wav?8:pdf?1:12,total=(csv?4:wav||pdf?24:48)*mb,each=(csv?2:wav||pdf?24:12)*mb;
 if(next.length>max||next.some(f=>!f.size||f.size>each)||next.reduce((n,f)=>n+f.size,0)>total){
  files=[];renderQueue();fileError('Too many files, an empty file, or a selection over the stated limit.');status.textContent='Adjust the file selection.';return false;
 }
 files=next;
 renderQueue();
 if(csv&&files.length===2)start('reconcile-inspect','inspect');
 else if(wav&&files.length)start('wav-inspect','inspect');
 else status.textContent=files.length?(pdf?'PDF ready. Choose a compression mode.':'Files ready. Choose the size limit and format.'):'Add files to get started.';
 return true;
}
function updatePair(){return accept(staged.earlier&&staged.later?[staged.earlier,staged.later]:[]);}
function chosen(id,next){if(csv){if(next.length){staged[id]=next[0];}else{delete staged[id];}return updatePair();}return accept(next);}
for(const id of fields){
 const input=$(id),zone=document.querySelector('[data-drop="'+id+'"]');
 input.onchange=()=>chosen(id,[...input.files]);
 zone.ondragover=e=>{e.preventDefault();if(!input.disabled)zone.dataset.over='true';};
 zone.ondragleave=()=>{delete zone.dataset.over;};
 zone.ondrop=e=>{e.preventDefault();delete zone.dataset.over;if(!input.disabled&&e.dataTransfer?.files.length)chosen(id,[...e.dataTransfer.files]);};
}
form.addEventListener('input',event=>{
 clearResult();
 if(csv&&files.length===2&&['beforeDelimiter','afterDelimiter'].includes(event.target.id)){
  inspect=null;resetKey();start('reconcile-inspect','inspect');
 }
 setControls();
});
$('cancel').onclick=()=>{stop();status.textContent='Cancelled. Your original files were not changed.';};
form.onsubmit=e=>{e.preventDefault();if(!$('run').disabled)start(kind,'run');};
function setDownload(node,blob,name){
 const url=URL.createObjectURL(blob);urls.push(url);node.href=url;node.download=name;node.hidden=false;return url;
}
function badges(...text){$('overview').append(...text.map(s=>el('span',s)));}
function table(title,head,rows){
 if(!rows.length)return;
 const section=el('section'),box=el('div',undefined,'aw-table'),grid=el('table'),thead=el('thead'),tbody=el('tbody'),tr=el('tr');
 for(const h of head){const th=el('th',h);th.scope='col';tr.append(th);}
 thead.append(tr);
 for(const row of rows){
  const line=el('tr');
  for(const [i,v] of row.entries()){const td=el('td',v==null?'—':String(v));if(image&&i===3)td.dataset.state=String(v);line.append(td);}
  tbody.append(line);
 }
 grid.append(thead,tbody);box.append(grid);section.append(el('h3',title),box);$('details').append(section);
}
function present(r){
 clearResult();
 if(pdf){
  $('result').hidden=false;
  const percent=r.smaller?((1-r.outputSize/r.inputSize)*100).toFixed(1):'0';
  badges('Original '+fmtBytes(r.inputSize),'Result '+fmtBytes(r.outputSize),percent+'% smaller');
  if(r.smaller){
   setDownload($('download'),r.blob,r.filename);$('download').textContent='Download compressed PDF';
   $('summary').textContent=r.reducedImages+' photo'+(r.reducedImages===1?'':'s')+' recompressed · '+r.compressedStreams+' page stream'+(r.compressedStreams===1?'':'s')+' losslessly compressed.';
  }else{
   $('download').hidden=true;
   $('summary').textContent='No smaller version was found. Keep the original PDF.';
  }
  if(r.mode!=='lossless'&&r.skippedImages)$('details').append(el('p',r.skippedImages+' image'+(r.skippedImages===1?' was':'s were')+' left untouched because the format, quality check, or size limit prevented a safe reduction.'));
  status.textContent=r.smaller?'Ready to download.':'Original unchanged.';
  return;
 }
 const report=r.report, url=setDownload($('download'),r.blob,r.filename);
 $('download').textContent=wav?'Download WAV':'Download ZIP';$('result').hidden=false;
 if(report)setDownload($('report'),new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),image?'image-fit-report.json':'reconciliation-summary.json');
 if(image){
  badges(report.within+' within limit',report.over+' over limit',report.failed+' failed');
  $('summary').textContent=report.included+' of '+report.count+' images included · '+fmtBytes(report.targetBytes)+' maximum per image. The ZIP also contains the report.';
  table('File results',['Image','Original','Result','Status','In ZIP'],report.rows.map(row=>[row.input,fmtBytes(row.inputBytes),row.outputBytes==null?'—':fmtBytes(row.outputBytes),row.state,row.archivePath?'Yes':row.reason||'No']));
  if(r.preview){
   const source=files[r.preview.index],section=el('section'),pair=el('div',undefined,'aw-samples');
   section.append(el('h3','Preview · '+source.name));
   for(const [caption,blob] of [['Original',source],['Fitted',r.preview.blob]]){
    const figure=el('figure'),img=el('img');img.alt=caption+' preview';
    img.src=URL.createObjectURL(blob);urls.push(img.src);figure.append(img,el('figcaption',caption+' · '+fmtBytes(blob.size)));pair.append(figure);
   }
   section.append(pair);$('details').append(section);
  }

 }else if(csv){
  badges(report.added+' added',report.removed+' removed',report.changed+' changed',report.unchanged+' unchanged',report.conflictRows+' conflict rows');
  $('summary').textContent='Matched on '+report.key+'. The ZIP contains the full added/removed rows, cell changes and key conflicts.';
  if(report.addedColumns.length||report.removedColumns.length)$('details').append(el('p','Columns added: '+(report.addedColumns.join(', ')||'none')+' · Removed: '+(report.removedColumns.join(', ')||'none')));
  table('Changed cells · first '+r.changes.length,['Key','Column','Earlier','Later'],r.changes);
  table('Key conflicts · first '+r.conflicts.length,['File','Record','Key','Reason'],r.conflicts);
 }else{
  badges(r.overview.duration.toFixed(2)+' seconds',r.overview.rate.toLocaleString()+' Hz',r.overview.channels===1?'Mono':'Stereo');
  $('summary').textContent=r.clipCount+' clip'+(r.clipCount===1?'':'s')+' · peak '+(r.overview.peak===null?'silent':r.overview.peak.toFixed(1)+' dBFS')+'.';
  showWave('output-canvas',r.overview);$('listen').src=url;$('output-wave').hidden=false;
 }
 status.textContent='Ready to review or download.';
}
receiveFiles(incoming=>{
 if(csv&&incoming.length===2){[staged.earlier,staged.later]=incoming;return updatePair();}
 if(!csv)return accept(incoming);
 return false;
});
window.addEventListener('pagehide',()=>{stop();for(const u of urls)URL.revokeObjectURL(u);});
setControls();
