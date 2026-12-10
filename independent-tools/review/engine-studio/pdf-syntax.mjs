// Bounded PDF object and cross-reference reader, following ISO 32000 syntax.
const MiB=1048576, MAX_OBJECT=12000, CAP=24*MiB;
const textDecoder=new TextDecoder('latin1'),W=/[\x00\x09\x0a\x0c\x0d\x20]/,D=/[()[\]<>{}/%]/;
const asciiInt=/^[+-]?\d+$/,asciiNum=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const die=m=>{throw Error(m);};
function uint(n,label,max=0x7fffffff){
 if(!Number.isSafeInteger(n)||n<0||n>max)die('Invalid '+label+' in PDF.');
 return n;
}
class Reader{
 constructor(text,p=0,limit=text.length){this.t=text;this.p=p;this.limit=limit;this.tokens=0;}
 skip(){
  while(this.p<this.limit){
   if(W.test(this.t[this.p]))this.p++;
   else if(this.t[this.p]==='%'){while(this.p<this.limit&&!/[\r\n]/.test(this.t[this.p]))this.p++;}
   else break;
  }
 }
 word(){
  this.skip();const a=this.p;
  while(this.p<this.limit&&!W.test(this.t[this.p])&&!D.test(this.t[this.p]))this.p++;
  if(a===this.p||this.p-a>500)die('Unexpected PDF token.');
  return this.t.slice(a,this.p);
 }
 int(label,max){const s=this.word();if(!asciiInt.test(s))die('Expected '+label+' in PDF.');return uint(Number(s),label,max);}
 name(){
  this.skip();const start=this.p;if(this.t[this.p++]!=='/')die('Expected a PDF name.');
  while(this.p<this.limit&&!W.test(this.t[this.p])&&!D.test(this.t[this.p]))this.p++;
  if(this.p-start>500)die('PDF name is too long.');
  return {kind:'name',start,end:this.p,v:this.t.slice(start+1,this.p).replace(/#([0-9a-f]{2})/gi,(_,a)=>String.fromCharCode(parseInt(a,16)))};
 }
 value(depth=0){
  if(depth>32||++this.tokens>220000)die('PDF object nesting or token limit exceeded.');
  this.skip();const t=this.t,start=this.p,c=t[start];
  if(start>=this.limit)die('Truncated PDF object.');
  if(c==='/')return this.name();
  if(t.startsWith('<<',start)){
   this.p+=2;const entries=new Map();
   for(;;){
    this.skip();if(t.startsWith('>>',this.p)){this.p+=2;return {kind:'dict',start,end:this.p,entries};}
    const k=this.name();if(entries.has(k.v))die('Duplicate PDF dictionary entry.');
    entries.set(k.v,{key:k,node:this.value(depth+1)});
   }
  }
  if(c==='['){
   this.p++;const v=[];
   for(;;){this.skip();if(t[this.p]===']'){this.p++;return {kind:'array',start,end:this.p,v};}if(v.length>=45000)die('PDF array exceeds the limit.');v.push(this.value(depth+1));}
  }
  if(c==='('){
   this.p++;let nesting=1;
   while(this.p<this.limit){
    const x=t[this.p++];if(x==='\\'){if(this.p<this.limit)this.p++;}
    else if(x==='('){if(++nesting>64)die('PDF string nesting exceeds the limit.');}
    else if(x===')'&&!--nesting)return {kind:'string',start,end:this.p};
   }
   die('Unclosed PDF string.');
  }
  if(c==='<'){
   this.p++;while(this.p<this.limit&&t[this.p]!=='>'){if(!/[0-9a-f]/i.test(t[this.p])&&!W.test(t[this.p]))die('Invalid PDF hex string.');this.p++;}
   if(this.p>=this.limit)die('Unclosed PDF hex string.');
   return {kind:'string',start,end:++this.p};
  }
  const w=this.word(),end=this.p;
  if(asciiNum.test(w)){
   const v=Number(w);if(!Number.isFinite(v))die('Invalid PDF number.');
   if(asciiInt.test(w)&&v>=0&&v<=MAX_OBJECT){
    this.skip();const next=this.p;
    if(next<this.limit&&/[0-9+]/.test(t[next])){
     const match=/^\+?\d{1,5}(?=[\x00\x09\x0a\x0c\x0d\x20])/.exec(t.slice(next,next+7));
     if(match){
      this.p=next+match[0].length;this.skip();
      if(t[this.p]==='R'&&(this.p+1===this.limit||W.test(t[this.p+1])||D.test(t[this.p+1]))){
       this.p++;return {kind:'ref',start,end:this.p,id:v,gen:uint(Number(match[0]),'reference generation',65535)};
      }
     }
    }
    this.p=end;
   }
   return {kind:'num',start,end,v};
  }
  if(w==='true'||w==='false'||w==='null')return {kind:w,start,end};
  die('Unsupported PDF object syntax.');
 }
}
export const get=(d,k)=>d?.entries?.get(k)?.node;
export const has=(d,k)=>d?.entries?.has(k)===true;
export const kindName=n=>n?.kind==='name'?n.v:null;
export const intValue=n=>n?.kind==='num'&&Number.isSafeInteger(n.v)?n.v:null;
const intArray=n=>n?.kind==='array'?n.v.map(intValue):null;
function field(d,k,defaultValue){
 const n=get(d,k);if(!n&&defaultValue!==undefined)return defaultValue;
 const v=intValue(n);if(v===null)die('Expected direct /'+k+' in PDF.');return uint(v,k);
}
function indirect(ctx,offset,limit,resolve){
 const r=new Reader(ctx.text,offset,limit);r.skip();if(r.p!==offset)die('Invalid PDF object position.');
 const id=r.int('object number',MAX_OBJECT),gen=r.int('object generation',65535);
 if(id<1||r.word()!=='obj')die('Invalid PDF object header.');
 const node=r.value();r.skip();const word=r.word();
 if(word==='endobj')return {id,gen,node,offset,end:r.p};
 if(word!=='stream'||node.kind!=='dict')die('Invalid PDF object ending.');
 const t=ctx.text;
 while(r.p<limit&&/^[\t ]$/.test(t[r.p]))r.p++;
 if(t[r.p]==='\r')r.p+=t[r.p+1]==='\n'?2:1;else if(t[r.p]==='\n')r.p++;else die('Invalid PDF stream line break.');
 const start=r.p,length=get(node,'Length'),resolved=length?.kind==='ref'&&resolve?resolve(length):length,n=intValue(resolved);
 if(n===null||n<0||start+n>=limit)die('Invalid or unsupported PDF stream length.');
 const end=start+n;r.p=end;
 if(r.word()!=='endstream'||r.word()!=='endobj')die('PDF stream length does not match its ending.');
 return {id,gen,node,offset,end:r.p,stream:{start,end,bytes:ctx.bytes.subarray(start,end)}};
}
function parseClassic(ctx,at,tail){
 const r=new Reader(ctx.text,at,tail),refs=new Map();
 if(r.word()!=='xref')die('Expected a PDF cross-reference table.');
 while(true){
  r.skip();if(ctx.text.startsWith('trailer',r.p)){if(r.word()!=='trailer')die('Invalid PDF trailer.');break;}
  const start=r.int('cross-reference first object',MAX_OBJECT),count=r.int('cross-reference entry count',MAX_OBJECT+1);
  if(!count||start+count>MAX_OBJECT+1)die('PDF cross-reference table exceeds the limit.');
  for(let i=0;i<count;i++){
   const pos=r.int('cross-reference entry offset',CAP),generation=r.int('cross-reference entry generation',65535),type=r.word(),id=start+i;
   if(refs.has(id)||!['n','f'].includes(type))die('Conflicting or invalid PDF cross-reference table.');
   refs.set(id,{type:type==='n'?1:0,a:pos,b:generation});
  }
 }
 const dict=r.value();r.skip();
 if(dict.kind!=='dict'||r.p!==tail)die('Invalid PDF trailer ending.');
 return {refs,dict,form:'table'};
}
async function inflate(input,limit){
 if(typeof DecompressionStream!=='function')die('This browser cannot open compressed PDF indexes.');
 const r=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),chunks=[];
 let n=0;
 try{
  while(true){
   const {value,done}=await r.read();if(done)break;
   n+=value.length;if(n>limit){await r.cancel();die('A compressed PDF index exceeds its size limit.');}
   chunks.push(value);
  }
 }finally{r.releaseLock();}
 const result=new Uint8Array(n);let p=0;for(const c of chunks){result.set(c,p);p+=c.length;}return result;
}
function one(n){return n?.kind==='array'&&n.v.length===1?n.v[0]:n;}
function paeth(a,b,c){
 const q=a+b-c,x=Math.abs(q-a),y=Math.abs(q-b),z=Math.abs(q-c);
 return x<=y&&x<=z?a:y<=z?b:c;
}
async function unpack(obj,rowWidth,rows,max){
 const d=obj.node,filter=get(d,'Filter'),params=one(get(d,'DecodeParms'));
 if((filter&&kindName(one(filter))!=='FlateDecode')||(params&&params.kind!=='dict'&&params.kind!=='null'))die('Unsupported PDF index compression.');
 if(has(d,'F')||has(d,'FFilter'))die('External PDF index data is not supported.');
 const p=params?.kind==='dict'?field(params,'Predictor',1):1;
 if(p!==1&&(p<10||p>15||!rowWidth||field(params,'Colors',1)!==1||field(params,'BitsPerComponent',8)!==8||field(params,'Columns',1)!==rowWidth))die('Unsupported predictor in a PDF index.');
 const source=filter?await inflate(obj.stream.bytes,max):obj.stream.bytes;
 if(source.length>max)die('PDF index exceeds the allowed size.');
 if(p===1)return source;
 if(source.length!==(rowWidth+1)*rows)die('Wrong length for a predicted PDF index.');
 const out=new Uint8Array(rowWidth*rows);
 for(let y=0;y<rows;y++){
  const mode=source[y*(rowWidth+1)];if(mode>4)die('Invalid PNG prediction code in PDF index.');
  for(let x=0;x<rowWidth;x++){
   const i=y*rowWidth+x,a=x?out[i-1]:0,b=y?out[i-rowWidth]:0,c=x&&y?out[i-rowWidth-1]:0;
   const delta=mode===0?0:mode===1?a:mode===2?b:mode===3?Math.floor((a+b)/2):paeth(a,b,c);
   out[i]=source[y*(rowWidth+1)+1+x]+delta;
  }
 }
 return out;
}
async function parseStream(ctx,at,tail){
 const obj=indirect(ctx,at,tail),dict=obj.node;
 if(!obj.stream||kindName(get(dict,'Type'))!=='XRef'||obj.gen!==0)die('Unsupported PDF cross-reference layout.');
 const end=new Reader(ctx.text,obj.end,tail);end.skip();if(end.p!==tail)die('Unexpected bytes after the PDF cross-reference stream.');
 const size=field(dict,'Size'),widths=intArray(get(dict,'W')),index=get(dict,'Index')?intArray(get(dict,'Index')):[0,size];
 if(size<1||size>MAX_OBJECT+1||!widths||widths.length!==3||widths.some(v=>v===null||v<0||v>5)||!widths[1]||!index||index.length%2||index.length>MAX_OBJECT)die('Unsupported binary PDF index layout.');
 let rows=0;
 for(let i=0;i<index.length;i+=2){
  const [start,count]=index.slice(i,i+2);
  if(start===null||count===null||start<0||count<1||start+count>size||(rows+=count)>MAX_OBJECT+1)die('Invalid binary PDF index range.');
 }
 const stride=widths.reduce((a,b)=>a+b,0),decoded=await unpack(obj,stride,rows,(stride+1)*rows);
 if(decoded.length!==stride*rows)die('PDF cross-reference stream has the wrong length.');
 const refs=new Map();let p=0;
 function take(n){let x=0;while(n--)x=x*256+decoded[p++];return x;}
 for(let k=0;k<index.length;k+=2)for(let i=index[k];i<index[k]+index[k+1];i++){
  const type=widths[0]?take(widths[0]):1,a=take(widths[1]),b=take(widths[2]);
  if(refs.has(i)||type>2||a>(type===1?CAP:MAX_OBJECT)||b>(type===2?MAX_OBJECT:65535))die('Invalid binary PDF cross-reference entry.');
  refs.set(i,{type,a,b});
 }
 const own=refs.get(obj.id);
 if(own&&!(own.type===1&&own.a===at&&own.b===0))die('PDF cross-reference stream does not point to itself.');
 refs.set(obj.id,{type:1,a:at,b:0});
 return {refs,dict,form:'stream',xref:obj};
}
function protectedFlags(node,frame){
 if(node.kind==='array'){for(const n of node.v)protectedFlags(n,frame);return;}
 if(node.kind!=='dict')return;
 if(has(node,'ByteRange')||['Sig','DocTimeStamp'].includes(kindName(get(node,'Type')))||kindName(get(node,'FT'))==='Sig'||has(node,'Perms'))die('Signed PDFs and signature fields are not changed.');
 if(has(node,'Linearized'))die('Linearized/fast-web-view PDFs are not supported in this preview.');
 if(has(node,'DefaultRGB')||has(node,'OutputIntents'))frame.colorManaged=true;
 for(const k of ['SMask','Mask']){const v=get(node,k);if(v?.kind==='ref')frame.maskRefs.add(v.id);}
 for(const x of node.entries.values())protectedFlags(x.node,frame);
}

export async function readPdf(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<64||bytes.length>CAP)die('Choose a PDF up to 24 MiB.');
 const text=textDecoder.decode(bytes),ctx={bytes,text};
 if(!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(text))die('Invalid or unsupported PDF header.');
 const tail=text.lastIndexOf('startxref');
 const m=tail>=0&&/^startxref[\x09\x0a\x0c\x0d\x20]+(\d{1,10})[\x09\x0a\x0c\x0d\x20]+%%EOF[\x00\x09\x0a\x0c\x0d\x20]*$/.exec(text.slice(tail));
 if(!m||tail<16)die('PDF is missing a valid cross-reference ending. No repair was attempted.');
 const at=uint(Number(m[1]),'startxref',tail-1);
 if(at<9)die('Invalid cross-reference location.');
 const idx=text.startsWith('xref',at)?parseClassic(ctx,at,tail):await parseStream(ctx,at,tail);
 const {dict,refs,xref}=idx;
 if(has(dict,'Encrypt'))die('Password-protected or encrypted PDFs are not changed.');
 if(has(dict,'Prev')||has(dict,'XRefStm'))die('PDFs with incremental saves or hybrid indexes are not changed.');
 const size=field(dict,'Size'),root=get(dict,'Root');
 if(size<2||size>MAX_OBJECT+1||root?.kind!=='ref'||refs.get(0)&&refs.get(0).type!==0)die('Invalid PDF trailer references.');
 const offsets=[];
 for(const [id,e] of refs){
  if(id>=size)die('Object number exceeds the PDF index size.');
  if(e.type===1&&id!==xref?.id){
   if(e.a<9||e.a>=at)die('Object offset is outside the PDF body.');
   offsets.push([id,e.a]);
  }
 }
 offsets.sort((a,b)=>a[1]-b[1]);
 const objects=new Map();let count=0;
 const limitBy=new Map(offsets.map(([id],i)=>[id,offsets[i+1]?.[1]??at]));
 const readObject=(id,scalar=false)=>{
  if(objects.has(id)){const x=objects.get(id);if(scalar&&x.stream)die('Stream length does not reference an integer.');return x;}
  const e=refs.get(id);
  if(!e||e.type!==1||e.a>=at)die('PDF references a missing or unsupported object.');
  const obj=indirect(ctx,e.a,limitBy.get(id),scalar?null:r=>{
   const other=refs.get(r.id);if(!other||other.type!==1||other.b!==r.gen||r.id===id)die('Unsupported indirect PDF stream length.');
   return readObject(r.id,true).node;
  });
  if(obj.id!==id||obj.gen!==e.b||obj.end>limitBy.get(id)||scalar&&obj.stream)die('PDF object does not match its cross-reference entry.');
  objects.set(id,obj);return obj;
 };
 const frame={maskRefs:new Set(),colorManaged:false};
 protectedFlags(dict,frame);
 for(const [id] of offsets){const obj=readObject(id);protectedFlags(obj.node,frame);if(++count>MAX_OBJECT)die('PDF exceeds its object limit.');}
 const comp=new Map();let expanded=0;
 for(const [id,e] of refs)if(e.type===2){
  if(!comp.has(e.a)){
   const stream=objects.get(e.a);
   if(!stream?.stream||kindName(get(stream.node,'Type'))!=='ObjStm')die('Invalid compressed PDF object reference.');
   const n=field(stream.node,'N'),first=field(stream.node,'First');
   if(!n||n>MAX_OBJECT||!first)die('Invalid PDF object stream header.');
   const payload=await unpack(stream,0,0,2*MiB);expanded+=payload.length;if(expanded>16*MiB||first>=payload.length)die('PDF object streams exceed their allowed size.');
   const t=textDecoder.decode(payload),h=new Reader(t,0,first),index=[];
   for(let j=0;j<n;j++)index.push([h.int('compressed object number',MAX_OBJECT),h.int('compressed object offset',payload.length-1)]);
   h.skip();if(h.p!==first)die('Invalid PDF object stream index.');
   const group=[];
   for(const [j,[number,offset]] of index.entries()){
    const end=first+(index[j+1]?.[1]??payload.length-first),start=first+offset;
    if(start>=end||end>payload.length||!number)die('Invalid compressed PDF object offset.');
    const r=new Reader(t,start,end),node=r.value();r.skip();if(r.p!==end)die('Unsupported compressed PDF object layout.');
    protectedFlags(node,frame);group.push({number,node});
   }
   comp.set(e.a,group);
  }
  const match=comp.get(e.a)[e.b];
  if(match?.number!==id||objects.has(id))die('Compressed PDF object does not match its index.');
  objects.set(id,{id,gen:0,node:match.node,compressed:true});
 }
 const top=objects.get(root.id);
 if(!top||top.gen!==root.gen||kindName(get(top.node,'Type'))!=='Catalog')die('The PDF catalog cannot be resolved.');
 return {...ctx,...idx,root,size,at,objects,...frame};
}
