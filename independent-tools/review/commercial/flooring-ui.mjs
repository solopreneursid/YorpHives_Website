import {staticImageHeader} from '../core.mjs';
import {limits,point,polygonArea,traceScale} from './flooring-plan-to-quote.mjs';

const el=(tag,text,klass)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(klass)node.className=klass;
 return node;
};
const btn=(text,fn)=>{
 const node=el('button',text,'fp-btn');node.type='button';node.addEventListener('click',fn);return node;
};
const clamp=n=>Math.min(1,Math.max(0,n));
const numeric=(label,placeholder,max)=>{
 const input=el('input');input.type='number';input.inputMode='decimal';input.step='0.001';input.min='0.001';input.max=String(max);input.placeholder=placeholder;input.setAttribute('aria-label',label);return input;
};
const txt=(label,placeholder)=>{
 const node=el('input');node.type='text';node.maxLength=70;node.placeholder=placeholder;node.setAttribute('aria-label',label);return node;
};
const labelInput=(label,node)=>{
 const wrap=el('label',undefined,'fp-field');wrap.append(el('span',label),node);return wrap;
};

export function mountFlooring(root,{onChange=()=>{}}={}){
 const section=el('section',undefined,'fp-workspace');
 const title=el('h3','Measure your rooms');
 const intro=el('p','Use a plan image to trace room outlines or enter measured rectangles below. Only count each area once.','fp-help');
 const msg=el('p','Add a plan image above or start with manual room dimensions.','fp-message');
 msg.id='fp-status';msg.setAttribute('role','status');
 const editor=el('div',undefined,'fp-editor');editor.hidden=true;
 const caption=el('p','Mark both ends of one known line, then outline each room. Using the keyboard? Focus the plan, move with arrow keys (Shift to move faster), and press Enter to place a point.','fp-help');caption.id='fp-help';
 const frame=el('div',undefined,'fp-frame');
 const canvas=el('canvas',undefined,'fp-canvas');canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Interactive flooring plan and room outlines');canvas.setAttribute('aria-describedby','fp-help fp-status');
 frame.append(canvas);
 const scaleFields=el('div',undefined,'fp-fields');
 const length=numeric('Known line length in your selected measurement unit','e.g. 20',1000);length.id='fp-length';
 const roomName=txt('Name for next room','e.g. Living room');roomName.id='fp-room-name';
 scaleFields.append(labelInput('Known line length',length),labelInput('Next room name',roomName));
 const toolbar=el('div',undefined,'fp-toolbar');
 const startScale=btn('Mark scale',beginScale);
 const startTrace=btn('Start room',beginTrace);
 const finish=btn('Finish room',finishTrace);
 const undo=btn('Undo point',undoPoint);
 const cancel=btn('Cancel drawing',cancelDraw);
 toolbar.append(startScale,startTrace,finish,undo,cancel);
 const list=el('ul',undefined,'fp-list');list.setAttribute('aria-label','Traced rooms');
 editor.append(caption,frame,scaleFields,toolbar,list);
 const manualPanel=el('section',undefined,'fp-manual');
 const manualList=el('div',undefined,'fp-manual-list');
 const addRoom=btn('Add rectangular room',()=>{
  if(roomLimit())return;
  manual.push({name:'',length:'',width:''});
  renderManual();manualList.lastElementChild?.querySelector('input')?.focus();
  announce('Rectangular room added. Enter its length and width.');
  changed();
 });
 manualPanel.append(el('h4','Manual dimensions'),el('p','Use the same feet or meters setting for every room. You can enter a measured area in sections without loading an image.','fp-help'),manualList,addRoom);
 section.append(title,intro,editor,msg,manualPanel);
 root.replaceChildren(section);

 let image=null,selectedFile=null,request=0,loading=null;
 let width=0,height=0,calibration=null,rooms=[],manual=[];
 let mode='idle',draft=[],target=[0.5,0.5],cursor=false;
 function announce(text,error=false){msg.textContent=text;msg.dataset.error=String(error);}
 function totalRooms(){return manual.length+rooms.length;}
 function roomLimit(){
  if(totalRooms()<limits.rooms)return false;
  announce('This tool supports up to '+limits.rooms+' rooms per quote.',true);return true;
 }
 function changed(){buttons();onChange();}
 function buttons(){
  startScale.disabled=!image||mode!=='idle';
  startTrace.disabled=!image||!calibration||mode!=='idle'||totalRooms()>=limits.rooms;
  finish.hidden=mode!=='room';
  finish.disabled=mode!=='room'||draft.length<3;
  undo.hidden=mode==='idle';
  undo.disabled=draft.length<1;
  cancel.hidden=mode==='idle';
  addRoom.disabled=totalRooms()>=limits.rooms;
  canvas.dataset.drawing=String(mode!=='idle');
 }
 function renderManual(){
  manualList.replaceChildren();
  for(const [i,row] of manual.entries()){
   const card=el('fieldset',undefined,'fp-dimensions');card.append(el('legend','Rectangular room '+(i+1)));
   const inputs=el('div',undefined,'fp-fields fp-manual-fields');
   const name=txt('Rectangular room '+(i+1)+' name','Room '+(i+1));
   const l=numeric('Rectangular room '+(i+1)+' length','Length',limits.dimension);
   const w=numeric('Rectangular room '+(i+1)+' width','Width',limits.dimension);
   name.value=row.name;l.value=row.length;w.value=row.width;
   name.addEventListener('input',()=>{row.name=name.value;changed();});
   l.addEventListener('input',()=>{row.length=l.value;changed();});
   w.addEventListener('input',()=>{row.width=w.value;changed();});
   inputs.append(labelInput('Name',name),labelInput('Length',l),labelInput('Width',w));
   const remove=btn('Remove room',()=>{
    manual.splice(i,1);renderManual();addRoom.focus();announce('Rectangular room removed.');changed();
   });remove.setAttribute('aria-label','Remove rectangular room '+(i+1));
   card.append(inputs,remove);manualList.append(card);
  }
  buttons();
 }
 function renderList(){
  list.replaceChildren();
  for(const [i,r] of rooms.entries()){
   const row=el('li',undefined,'fp-room');const name=el('span',r.name);
   const remove=btn('Remove',()=>{
    rooms.splice(i,1);renderList();paint();startTrace.focus();announce('Room removed from the plan.');changed();
   });remove.setAttribute('aria-label','Remove traced room '+r.name);
   row.append(name,remove);list.append(row);
  }
  buttons();
 }
 function paint(){
  if(!image)return;
  const c=canvas.getContext('2d');
  if(!c)return;
  const w=canvas.width,h=canvas.height;
  const px=p=>[p[0]*w,p[1]*h];
  const pen=Math.max(2,Math.min(4,w/250));
  c.fillStyle='#fff';c.fillRect(0,0,w,h);
  c.drawImage(image,0,0,w,h);
  c.lineCap='round';c.lineJoin='round';c.lineWidth=pen;
  function drawPath(points,{closed=false,stroke,fill}){
   if(!points.length)return;
   c.beginPath();c.moveTo(...px(points[0]));
   for(const p of points.slice(1))c.lineTo(...px(p));
   if(closed)c.closePath();
   if(fill){c.fillStyle=fill;c.fill();}
   if(stroke){c.strokeStyle=stroke;c.stroke();}
  }
  function dot(p,colour,size=pen*1.4){
   c.fillStyle=colour;c.beginPath();c.arc(...px(p),size,0,Math.PI*2);c.fill();
  }
  for(const r of rooms){
   drawPath(r.points,{closed:true,stroke:'#14674d',fill:'rgba(44,146,102,.26)'});
   for(const p of r.points)dot(p,'#14674d');
  }
  if(calibration){
   const endpoints=[calibration.a,calibration.b];
   drawPath(endpoints,{stroke:'#2b60a0'});
   for(const p of endpoints)dot(p,'#2b60a0',pen*1.7);
  }
  if(draft.length){
   drawPath(draft,{stroke:'#aa5422'});
   for(const p of draft)dot(p,'#aa5422');
   if(cursor&&mode!=='idle'){
    c.setLineDash([pen*2,pen*2]);drawPath([draft.at(-1),target],{stroke:'#aa5422'});c.setLineDash([]);
   }
  }
  if(cursor&&mode!=='idle'){
   const [x,y]=px(target),r=pen*3.2;
   c.strokeStyle='#4e2e21';c.beginPath();c.moveTo(x-r,y);c.lineTo(x+r,y);c.moveTo(x,y-r);c.lineTo(x,y+r);c.stroke();
  }
 }
 function beginScale(){
  if(!image)return;
  mode='scale';draft=[];cursor=true;canvas.focus();
  announce('Mark the first end of a line with a known length.');paint();changed();
 }
 function beginTrace(){
  if(!image||roomLimit())return;
  try{traceScale({width,height,calibration});}catch(e){announce(e.message,true);return;}
  mode='room';draft=[];cursor=true;canvas.focus();
  announce('Mark the room corners in order. Use Finish room to close the outline.');paint();changed();
 }
 function undoPoint(){
  if(!draft.length)return;
  draft.pop();paint();announce('Last point undone. '+draft.length+' point'+(draft.length===1?'':'s')+' placed.');changed();
 }
 function cancelDraw(){
  if(mode==='idle')return;
  mode='idle';draft=[];cursor=false;paint();announce('Drawing canceled. Saved measurements were not changed.');changed();
 }
 function finishTrace(){
  if(mode!=='room'||draft.length<3)return;
  try{polygonArea(draft,width,height);}catch(e){announce(e.message,true);return;}
  rooms.push({name:roomName.value.trim()||'Traced room '+(rooms.length+1),points:draft});
  mode='idle';draft=[];cursor=false;roomName.value='';
  renderList();paint();announce('Room added to the estimate.');changed();
 }
 function addPoint(p){
  if(!image||mode==='idle')return;
  if(draft.length>=limits.vertices){announce('This room already has '+limits.vertices+' corners. Finish it or undo a point.',true);return;}
  p=point(p,1,1);
  if(draft.length){
   const last=draft.at(-1),span=Math.hypot((last[0]-p[0])*width,(last[1]-p[1])*height);
   if(span<(mode==='scale'?4:1)){announce('The points are too close. Choose a point farther away.',true);return;}
  }
  draft.push(p);
  if(mode==='scale'&&draft.length===2){
   calibration={a:draft[0],b:draft[1],length:length.value};
   mode='idle';draft=[];cursor=false;
   announce(length.value?'Scale marked. Start tracing a room.':'Scale line marked. Enter its known length to start tracing.');
   if(!length.value)length.focus();
  }else if(mode==='scale')announce('Mark the other end of the line.');
  else announce(draft.length+' corner'+(draft.length===1?'':'s')+' placed.');
  paint();changed();
 }
 function pointer(event){
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return target;
  return [clamp((event.clientX-rect.x)/rect.width),clamp((event.clientY-rect.y)/rect.height)];
 }
 canvas.addEventListener('pointermove',event=>{if(mode!=='idle'){target=pointer(event);cursor=true;paint();}});
 canvas.addEventListener('pointerleave',()=>{if(mode!=='idle'){cursor=false;paint();}});
 canvas.addEventListener('click',event=>{if(mode!=='idle'){target=pointer(event);addPoint(target);}});
 canvas.addEventListener('keydown',event=>{
  if(mode==='idle')return;
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(dir){
   event.preventDefault();const step=event.shiftKey?20:3;
   target=[clamp(target[0]+dir[0]*step/width),clamp(target[1]+dir[1]*step/height)];cursor=true;paint();
  }else if(event.key==='Enter'||event.key===' '){event.preventDefault();addPoint(target);}
  else if(event.key==='Escape'){event.preventDefault();cancelDraw();}
 });
 length.addEventListener('input',()=>{
  if(calibration){calibration.length=length.value;changed();}
 });
 roomName.addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();if(mode==='room')finishTrace();else beginTrace();}
 });

 function resetPlan(){
  image?.close();image=null;width=0;height=0;calibration=null;rooms=[];mode='idle';draft=[];target=[0.5,0.5];cursor=false;
  editor.hidden=true;canvas.width=1;canvas.height=1;length.value='';roomName.value='';
  list.replaceChildren();buttons();
 }
 async function setFile(file){
  if(!file){
   request++;selectedFile=null;loading=null;resetPlan();
   announce('Add a plan image above or start with manual room dimensions.');return;
  }
  if(file===selectedFile&&loading)return loading;
  const sequence=++request;selectedFile=file;
  resetPlan();announce('Opening the plan locally…');
  loading=(async()=>{
   try{
    if(!(file instanceof Blob)||file.size<1||file.size>8*1048576)throw Error('Choose one static plan image no larger than 8 MB.');
    const data=await file.arrayBuffer(),checked=staticImageHeader(data);
    const bitmap=await createImageBitmap(new Blob([data],{type:checked.mime}));
    if(sequence!==request){bitmap.close();return;}
    if(bitmap.width<8||bitmap.height<8){bitmap.close();throw Error('The plan image is too small to calibrate.');}
    image=bitmap;width=image.width;height=image.height;
    const fit=Math.min(1,1280/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*fit));canvas.height=Math.max(1,Math.round(height*fit));
    editor.hidden=false;paint();buttons();
    announce('Plan ready. Mark a known dimension to set its scale.');
   }catch(error){
    if(sequence!==request)return;
    announce(error.message||'Could not open the plan image.',true);
    selectedFile=null;loading=null;
    throw error;
   }
  })();
  return loading;
 }
 function getState(){
  return structuredClone({manual,plan:image?{width,height,calibration,rooms}:null,draftOpen:mode!=='idle'});
 }
 function setState(state){
  state=state==null?{}:structuredClone(state);
  manual=Array.isArray(state.manual)?state.manual.slice(0,limits.rooms):[];
  calibration=null;rooms=[];mode='idle';draft=[];cursor=false;length.value='';
  if(image&&state.plan&&state.plan.width===width&&state.plan.height===height){
   calibration=state.plan.calibration;
   rooms=Array.isArray(state.plan.rooms)?state.plan.rooms.slice(0,limits.rooms-manual.length):[];
   length.value=calibration?.length??'';
  }
  renderList();renderManual();paint();
  if(rooms.length)announce(rooms.length+' traced room'+(rooms.length===1?'':'s')+' ready. Review the quote options before calculating.');
  else if(manual.length)announce('Room dimensions ready. Review the quote options before calculating.');
  else announce(image?'Plan ready. Mark a known dimension to set its scale.':'Add a plan image above or start with manual room dimensions.');
 }
 window.addEventListener('pagehide',()=>{request++;image?.close();},{once:true});
 buttons();
 return {setFile,getState,setState};
}
