// First-party QR Model 2 encoder. ISO/IEC 18004 medium correction, versions 1–26.
// The arrays contain standardized alignment coordinates and medium block parameters.
const CENTERS=[
 [],[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],
 [6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],
 [6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114]
];
const ECC=[0,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28];
const BLOCKS=[0,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23];
const bit=(n,k)=>(n>>>k)&1;

function bch(value,shift,polynomial){
 let r=value<<shift;
 for(let i=30-Math.clz32(value)+1+shift;i>=shift;i--)if(bit(r,i))r^=polynomial<<(i-shift);
 return (value<<shift)|r;
}
function format(matrix,n,mask){
 const w=bch(mask,10,0x537)^0x5412; // Medium is format selector 00.
 const put=(x,y,i)=>{matrix[y*n+x]=bit(w,i);};
 for(let i=0;i<6;i++)put(8,i,i);
 put(8,7,6);put(8,8,7);put(7,8,8);
 for(let i=9;i<15;i++)put(14-i,8,i);
 for(let i=0;i<8;i++)put(n-1-i,8,i);
 for(let i=8;i<15;i++)put(8,n-15+i,i);
 matrix[(n-8)*n+8]=1;
}
function design(v){
 const n=v*4+17,m=new Int8Array(n*n).fill(-1);
 const put=(x,y,value)=>{if(x>=0&&x<n&&y>=0&&y<n)m[y*n+x]=Number(value);};
 for(let i=0;i<n;i++){put(i,6,i%2===0);put(6,i,i%2===0);}
 for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
  const ring=Math.max(Math.abs(dx),Math.abs(dy));put(cx+dx,cy+dy,ring!==2&&ring!==4);
 }
 const values=CENTERS[v],last=values.at(-1);
 for(const cy of values)for(const cx of values){
  if(cx===6&&(cy===6||cy===last)||cy===6&&cx===last)continue;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)put(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 }
 format(m,n,0);
 if(v>=7){
  const w=bch(v,12,0x1f25);
  for(let i=0;i<18;i++){const a=n-11+i%3,b=Math.floor(i/3);put(a,b,bit(w,i));put(b,a,bit(w,i));}
 }
 const points=[];
 for(let col=n-1,up=true;col>0;col-=2,up=!up){
  if(col===6)col--;
  for(let i=0;i<n;i++){
   const y=up?n-i-1:i;
   for(let x=col;x>=col-1;x--)if(m[y*n+x]<0)points.push(y*n+x);
  }
 }
 return {n,m,points,words:Math.floor(points.length/8)};
}
const exp=new Uint8Array(512),logs=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){
 exp[i]=x;logs[x]=i;x<<=1;if(x&256)x^=0x11d;
}
for(let i=255;i<512;i++)exp[i]=exp[i-255];
const mult=(a,b)=>a&&b?exp[logs[a]+logs[b]]:0;
function polynomial(degree){
 let p=Uint8Array.of(1);
 for(let i=0;i<degree;i++){
  const next=new Uint8Array(p.length+1);
  for(let j=0;j<p.length;j++){next[j]^=p[j];next[j+1]^=mult(p[j],exp[i]);}
  p=next;
 }
 return p;
}
function errorWords(input,g){
 const r=new Uint8Array(input.length+g.length-1);r.set(input);
 for(let i=0;i<input.length;i++){
  const first=r[i];if(!first)continue;
  for(let j=0;j<g.length;j++)r[i+j]^=mult(g[j],first);
 }
 return r.subarray(input.length);
}
function interleave(bytes,total,v){
 const count=BLOCKS[v],degree=ECC[v],small=Math.floor(total/count)-degree,long=total%count,g=polynomial(degree);
 const blocks=[];let pos=0;
 for(let i=0;i<count;i++){
  const len=small+Number(i>=count-long),data=bytes.subarray(pos,pos+len);
  blocks.push({data,parity:errorWords(data,g)});pos+=len;
 }
 if(pos!==bytes.length)throw Error('QR block layout mismatch.');
 const output=new Uint8Array(total);let index=0;
 for(let j=0;j<=small;j++)for(const b of blocks)if(j<b.data.length)output[index++]=b.data[j];
 for(let j=0;j<degree;j++)for(const b of blocks)output[index++]=b.parity[j];
 if(index!==total)throw Error('QR block length mismatch.');
 return output;
}
function makeData(bytes,v,capacity,eci){
 const data=new Uint8Array(capacity);let offset=0;
 const add=(value,width)=>{
  for(let i=width-1;i>=0;i--){data[offset>>>3]|=bit(value,i)<<(7-(offset&7));offset++;}
 };
 if(eci){add(7,4);add(26,8);}
 add(4,4);add(bytes.length,v<10?8:16);
 for(const byte of bytes)add(byte,8);
 offset+=Math.min(4,data.length*8-offset);offset=(offset+7)&~7;
 for(let i=offset/8,j=0;i<data.length;i++,j++)data[i]=j%2?0x11:0xec;
 return data;
}
const masks=[
 (x,y)=>(x+y)%2===0,(_x,y)=>y%2===0,(x,_y)=>x%3===0,(x,y)=>(x+y)%3===0,
 (x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2===0,(x,y)=>(x*y%2)+(x*y%3)===0,
 (x,y)=>((x*y%2)+(x*y%3))%2===0,(x,y)=>(((x+y)%2)+(x*y%3))%2===0
];
function penalty(m,n){
 let value=0,dark=0;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,v=m[i];
  dark+=v;if(x&&y&&m[i-1]===v&&m[i-n]===v&&m[i-n-1]===v)value+=3;
 }
 for(const horizontal of [false,true])for(let row=0;row<n;row++){
  const get=i=>horizontal?m[row*n+i]:m[i*n+row];
  let same=1,last=get(0),window=last;
  for(let i=1;i<n;i++){
   const v=get(i);same=v===last?same+1:1;
   if(same===5)value+=3;else if(same>5)value++;
   window=((window<<1)|v)&2047;
   if(i>=10&&(window===0b00001011101||window===0b10111010000))value+=40;
   last=v;
  }
 }
 return value+10*Math.floor(Math.abs(dark*20-n*n*10)/(n*n));
}

export function qrMatrix(text){
 if(typeof text!=='string'||/[\uD800-\uDFFF]/u.test(text))throw Error('Choose valid UTF-8 text or a URL.');
 const bytes=new TextEncoder().encode(text);
 if(bytes.length<1||bytes.length>1000)throw Error('Enter up to 1,000 UTF-8 bytes.');
 const eci=bytes.some(b=>b>=128);
 let v=1,d=null,capacity=0;
 for(;v<=26;v++){
  d=design(v);capacity=d.words-BLOCKS[v]*ECC[v];
  if((eci?12:0)+4+(v<10?8:16)+bytes.length*8<=capacity*8)break;
 }
 if(v>26)throw Error('Text is too long for this QR encoder.');
 const data=interleave(makeData(bytes,v,capacity,eci),d.words,v);
 let solution=null,best=Infinity;
 for(const [mask,test] of masks.entries()){
  const out=d.m.slice();
  for(const [i,p] of d.points.entries()){
   const dataBit=i<data.length*8?bit(data[i>>>3],7-(i&7)):0;
   out[p]=dataBit^Number(test(p%d.n,Math.floor(p/d.n)));
  }
  format(out,d.n,mask);
  const cost=penalty(out,d.n);if(cost<best){best=cost;solution=out;}
 }
 return {size:d.n,modules:solution,version:v};
}
export async function generateQr(o){
 const q=qrMatrix(String(o.text||'')),scale=8,side=(q.size+8)*scale,c=new OffscreenCanvas(side,side),ctx=c.getContext('2d');
 if(!ctx)throw Error('The browser could not initialize the QR canvas.');
 try{
  ctx.fillStyle='#fff';ctx.fillRect(0,0,side,side);ctx.fillStyle='#000';
  for(const [i,v] of q.modules.entries())if(v)ctx.fillRect((i%q.size+4)*scale,(Math.floor(i/q.size)+4)*scale,scale,scale);
  return {blob:await c.convertToBlob({type:'image/png'}),filename:'qr-code.png',note:'UTF-8 QR code with medium error correction and a four-module quiet zone.'};
 }finally{c.width=1;c.height=1;}
}

// Shared, owned QR geometry and field primitives; the image decoder is separate.
export const qrSpec=Object.freeze({design,bch,masks:Object.freeze(masks),mult,
 power:i=>exp[((i%255)+255)%255],inverse:v=>{if(!v)throw Error('Zero has no inverse.');return exp[255-logs[v]];},
 medium:v=>[ECC[v],BLOCKS[v]]});
