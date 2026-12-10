// YorpHives QR Model 2 image reader. Original finder geometry and error correction.
import {qrSpec as spec} from './qr-engine.mjs';
const {mult,power,inverse}=spec;
const smallLevels={
 // Format levels: 01 L, 11 Q, 10 H. Entries are [parity per block, block count].
 1:[[7,1],[10,1],[15,1],[20,1],[26,1],[18,2]],
 3:[[13,1],[22,1],[18,2],[26,2],[18,4],[24,4]],
 2:[[17,1],[28,1],[22,2],[16,4],[22,4],[28,4]]
};
const alpha='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const weight=x=>{let n=0;for(;x;x&=x-1)n++;return n;};
function formatBits(m,n){
 const read=(x,y)=>m[y*n+x];let a=0,b=0;
 for(let i=0;i<15;i++){
  const p=i<6?[8,i]:i===6?[8,7]:i===7?[8,8]:i===8?[7,8]:[14-i,8];
  const q=i<8?[n-1-i,8]:[8,n-15+i];a|=read(...p)<<i;b|=read(...q)<<i;
 }
 // Prefer agreement, then the more intact of the two format copies.
 const matches=[];
 for(let id=0;id<32;id++){
  const code=spec.bch(id,10,0x537)^0x5412,x=weight(code^a),y=weight(code^b);
  if(Math.min(x,y)<=3)matches.push([id,Math.min(x,y),x+y]);
 }
 return matches.sort((p,q)=>p[1]-q[1]||p[2]-q[2]).map(x=>x[0]);
}
const evalHigh=(a,x)=>a.reduce((y,c)=>mult(y,x)^c,0);
function correct(bytes,parity){
 const syndromes=Array.from({length:parity},(_,i)=>evalHigh(bytes,power(i)));
 if(syndromes.every(x=>!x))return bytes;
 // Berlekamp–Massey determines the minimum recurrence for the syndromes.
 const c=new Uint8Array(parity+1),b=new Uint8Array(parity+1);c[0]=b[0]=1;
 let degree=0,gap=1,previous=1;
 for(let i=0;i<parity;i++){
  let delta=syndromes[i];for(let k=1;k<=degree;k++)delta^=mult(c[k],syndromes[i-k]);
  if(!delta){gap++;continue;}
  const old=c.slice(),ratio=mult(delta,inverse(previous));
  for(let k=0;k+gap<c.length;k++)c[k+gap]^=mult(ratio,b[k]);
  if(2*degree<=i){degree=i+1-degree;b.set(old);previous=delta;gap=1;}else gap++;
 }
 if(!degree||2*degree>parity)return null;
 const spots=[];
 const reversed=c.slice(0,degree+1).reverse();
 for(let i=0;i<bytes.length;i++)if(evalHigh(reversed,power(i-bytes.length+1))===0)spots.push(i);
 if(spots.length!==degree)return null;
 // Solve the small Vandermonde system for the error magnitudes.
 const m=Array.from({length:degree},(_,r)=>[...spots.map(i=>power((bytes.length-1-i)*r)),syndromes[r]]);
 for(let k=0;k<degree;k++){
  const j=m.findIndex((row,r)=>r>=k&&row[k]);if(j<0)return null;
  [m[k],m[j]]=[m[j],m[k]];const pivot=inverse(m[k][k]);
  for(let p=k;p<=degree;p++)m[k][p]=mult(m[k][p],pivot);
  for(let r=0;r<degree;r++)if(r!==k){const scale=m[r][k];for(let p=k;p<=degree;p++)m[r][p]^=mult(scale,m[k][p]);}
 }
 for(let i=0;i<degree;i++)bytes[spots[i]]^=m[i][degree];
 return syndromes.every((_,i)=>evalHigh(bytes,power(i))===0)?bytes:null;
}
function restore(words,degree,count){
 let pos=0;const small=Math.floor(words.length/count)-degree,extra=words.length%count;
 const blocks=Array.from({length:count},(_,i)=>new Uint8Array(small+degree+(i>=count-extra?1:0)));
 for(let j=0;j<=small;j++)for(const block of blocks)if(j<block.length-degree)block[j]=words[pos++];
 for(let j=0;j<degree;j++)for(const block of blocks)block[block.length-degree+j]=words[pos++];
 const data=new Uint8Array(words.length-count*degree);let at=0;
 for(const block of blocks){if(!correct(block,degree))return null;const part=block.subarray(0,block.length-degree);data.set(part,at);at+=part.length;}
 return data;
}
function payload(data,v){
 let i=0,encoding=null,s='',had=false;
 const get=n=>{
  if(i+n>data.length*8)throw Error('Incomplete QR payload.');
  let value=0;while(n--){value=value*2+((data[i>>>3]>>>(7-(i&7)))&1);i++;}return value;
 };
 while(i+4<=data.length*8){
  const mode=get(4);if(mode===0)break;
  if(mode===7){
   const a=get(8),id=(a&128)===0?a:(a&192)===128?(a&63)*256+get(8):(a&224)===192?(a&31)*65536+get(16):-1;
   if(id===26)encoding='utf-8';else if(id===3)encoding='latin-1';else throw Error('Unsupported QR character encoding.');
   continue;
  }
  const widths={1:[10,12],2:[9,11],4:[8,16]}[mode];if(!widths)throw Error('Unsupported QR data mode.');
  let n=get(widths[v<10?0:1]);if(n===0||n>8192)throw Error('Invalid QR segment.');
  had=true;
  if(mode===4){
   const bytes=new Uint8Array(n);for(let j=0;j<n;j++)bytes[j]=get(8);
   if(encoding==='latin-1')s+=Array.from(bytes,c=>String.fromCharCode(c)).join('');
   else{try{s+=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch(e){if(encoding)throw e;s+=Array.from(bytes,c=>String.fromCharCode(c)).join('');}}
  }else if(mode===1){
   while(n>0){const take=Math.min(3,n),x=get([0,4,7,10][take]);if(x>=10**take)throw Error('Invalid numeric QR segment.');s+=String(x).padStart(take,'0');n-=take;}
  }else{
   while(n>=2){const x=get(11);if(x>=45*45)throw Error('Invalid alphanumeric QR segment.');s+=alpha[Math.floor(x/45)]+alpha[x%45];n-=2;}
   if(n){const x=get(6);if(x>=45)throw Error('Invalid alphanumeric QR segment.');s+=alpha[x];}
  }
 }
 if(!had)throw Error('QR contains no supported text.');return s;
}
export function readMatrix(m,n){
 const v=(n-17)/4;if(!Number.isInteger(v)||v<1||v>26||m.length!==n*n)return null;
 const {points,words}=spec.design(v);
 for(const fmt of formatBits(m,n)){
  const level=fmt>>>3,mask=fmt&7,block=level===0?spec.medium(v):smallLevels[level]?.[v-1];
  if(!block)continue;
  const bytes=new Uint8Array(words);for(let i=0;i<words*8;i++){
   const p=points[i],x=p%n,y=Math.floor(p/n);bytes[i>>>3]|=(m[p]^Number(spec.masks[mask](x,y)))<<(7-(i&7));
  }
  const ready=restore(bytes,...block);
  if(ready){try{return {text:payload(ready,v),version:v,level:['M','L','H','Q'][level]};}catch{}}
 }
 return null;
}
function threshold(rgba,w,h){
 const gray=new Uint8Array(w*h),hist=new Uint32Array(256);
 for(let i=0,j=0;i<gray.length;i++,j+=4){
  const alpha=rgba[j+3],val=(rgba[j]*54+rgba[j+1]*183+rgba[j+2]*19)>>8;
  const g=Math.round((val*alpha+255*(255-alpha))/255);gray[i]=g;hist[g]++;
 }
 let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
 let count=0,low=0,max=0,center=0,bestStart=0,bestEnd=0;
 for(let i=0;i<255;i++){
  count+=hist[i];low+=i*hist[i];const high=gray.length-count;
  if(!count||!high)continue;
  const d=low/count-(sum-low)/high,between=count*high*d*d;
  if(between>max){max=between;center=Math.abs(d);bestStart=bestEnd=i;}else if(between===max)bestEnd=i;
 }
 if(center<30)return null;
 const cutoff=(bestStart+bestEnd)/2;return Uint8Array.from(gray,g=>Number(g<=cutoff));
}
function pitch(r){
 const unit=r.reduce((a,b)=>a+b,0)/7;
 return unit>=1.4&&r.every((x,i)=>Math.abs(x/unit-(i===2?3:1))< (i===2?1.2:.8))?unit:0;
}
function cross(get,mid,lim,expected){
 if(!get(mid))return null;
 const r=[0,0,1,0,0],span=Math.ceil(expected*9);
 for(const dir of [-1,1]){
  let stage=2,p=mid+dir;
  for(;p>=0&&p<lim&&Math.abs(p-mid)<=span;p+=dir){
   if(get(p)!==Number(stage!==1)){stage--;if(stage<0)break;}
   r[2+dir*(2-stage)]++;
  }
  if(stage>=0&&!(stage===0&&(p<0||p>=lim)&&r[2+2*dir]>0))return null;
 }
 const unit=pitch(r);if(!unit||Math.max(unit/expected,expected/unit)>1.65)return null;
 let start=mid;while(start>0&&get(start-1))start--;
 return {at:start+(r[2]-1)/2,unit};
}
function find(bits,w,h,invert){
 const out=[],dark=(x,y)=>bits[y*w+x]^invert;
 for(let y=0;y<h;y++){
  let value=dark(0,y),end=0;const runs=[];
  for(let x=1;x<=w;x++){
   if(x<w&&dark(x,y)===value)continue;
   runs.push(x-end);if(runs.length>5)runs.shift();end=x;
   if(value&&runs.length===5){
    const unit=pitch(runs);
    if(unit){
     const a=x-runs[4]-runs[3]-(runs[2]+1)/2;
     const vertical=cross(yy=>dark(Math.round(a),yy),y,h,unit);
     if(vertical){
      const horizontal=cross(xx=>dark(xx,Math.round(vertical.at)),Math.round(a),w,vertical.unit);
      if(horizontal){
       const u=(horizontal.unit+vertical.unit)/2,px=horizontal.at,py=vertical.at;
       const old=out.find(p=>Math.hypot(p.x-px,p.y-py)<Math.max(2,p.u*1.65)&&Math.abs(p.u-u)<p.u*.6);
       if(old){old.x=(old.x*old.hits+px)/(old.hits+1);old.y=(old.y*old.hits+py)/(old.hits+1);old.u=(old.u*old.hits+u)/(old.hits+1);old.hits++;}
       else if(out.length<180)out.push({x:px,y:py,u,hits:1});
      }
     }
    }
   }
   value^=1;
  }
 }
 return out.sort((a,b)=>b.hits-a.hits).slice(0,14);
}
function affine(a,b,c,n,x,y){
 const u=(x-3)/(n-7),v=(y-3)/(n-7);
 return [a.x+(b.x-a.x)*u+(c.x-a.x)*v,a.y+(b.y-a.y)*u+(c.y-a.y)*v];
}
function sample(bits,w,h,invert,a,b,c,n){
 const m=new Uint8Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const [fx,fy]=affine(a,b,c,n,x,y),px=Math.round(fx),py=Math.round(fy);
  if(px<0||py<0||px>=w||py>=h)return null;
  m[y*n+x]=bits[py*w+px]^invert;
 }
 let errors=0,total=0;
 for(const [x,y] of [[3,3],[n-4,3],[3,n-4]])for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const radius=Math.max(Math.abs(i),Math.abs(j));errors+=Number(m[(y+i)*n+x+j]!==Number(radius!==2));total++;
 }
 for(let i=8;i<n-8;i++){errors+=Number(m[6*n+i]!==Number(!(i&1)))+Number(m[i*n+6]!==Number(!(i&1)));total+=2;}
 return errors<=total*.17?m:null;
}
export function readQrImage(rgba,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<21||h<21||w*h>2560000||rgba.length!==w*h*4)return null;
 const bits=threshold(rgba,w,h);if(!bits)return null;
 for(const invert of [0,1]){
  const p=find(bits,w,h,invert),shapes=[];
  for(const a of p)for(const b of p)for(const c of p){
   if(a===b||a===c||b===c)continue;
   const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,t=Math.hypot(dx,dy),s=Math.hypot(ex,ey);
   if(t<14||s<14||Math.min(t,s)/Math.max(t,s)<.65||Math.abs(dx*ex+dy*ey)/(s*t)>.28)continue;
   const u=(a.u+b.u+c.u)/3,spread=Math.max(a.u,b.u,c.u)/Math.min(a.u,b.u,c.u);
   if(spread>1.6)continue;
   // At a tilt, scan lines make square modules appear wider by up to sqrt(2).
   const tilt=(Math.max(Math.abs(dx),Math.abs(dy))/t+Math.max(Math.abs(ex),Math.abs(ey))/s)/2;
   const estimate=(s+t)/(2*u*tilt)+7,version=Math.round((estimate-17)/4);
   if(version<0||version>27)continue;
   const score=(a.hits+b.hits+c.hits)/(1+Math.abs(t-s)/Math.max(t,s));
   shapes.push({a,b,c,version,score});
  }
  shapes.sort((a,b)=>b.score-a.score);
  for(const {a,b,c,version} of shapes.slice(0,42))for(const v of [version,version-1,version+1,version-2,version+2]){
   if(v<1||v>26)continue;
   const n=v*4+17,m=sample(bits,w,h,invert,a,b,c,n);if(!m)continue;
   const result=readMatrix(m,n);if(result)return result;
  }
 }
 return null;
}
