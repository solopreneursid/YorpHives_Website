// Original browser scanner: bounded outline estimate, projective sampling and local contrast.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const defaultCorners=()=>[{x:.04,y:.04},{x:.96,y:.04},{x:.96,y:.96},{x:.04,y:.96}];

export function validateCorners(p){
 if(!Array.isArray(p)||p.length!==4||p.some(v=>!v||!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.x<0||v.x>1||v.y<0||v.y>1))throw Error('All four corners must be inside the photo.');
 let area2=0;
 for(let i=0;i<4;i++){
  const a=p[i],b=p[(i+1)%4],c=p[(i+2)%4];
  if((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<=.0002||distance(a,b)<.04)throw Error('Corners must follow the page outline without crossing.');
  area2+=a.x*b.y-a.y*b.x;
 }
 if(area2<.02)throw Error('The selected area is too small.');
 return p;
}
const luminance=(r,g,b)=>(r*54+g*183+b*19+128)>>>8;
function otsu(hist,total){
 let all=0,low=0,sum=0,maximum=-1,threshold=0;
 for(let k=0;k<256;k++)all+=k*hist[k];
 for(let k=0;k<255;k++){
  low+=hist[k];if(low===0)continue;if(low===total)break;
  sum+=k*hist[k];const high=total-low,between=low*high*(sum/low-(all-sum)/high)**2;
  if(between>maximum){threshold=k;maximum=between;}
 }
 return threshold;
}
function dims(data,w,h,max){
 if(!(data instanceof Uint8ClampedArray||data instanceof Uint8Array)||![w,h].every(n=>Number.isSafeInteger(n)&&n>=2)||w*h>max||w*h*4!==data.length)throw Error('Invalid image pixels.');
}
export function detectPage(data,w,h){
 dims(data,w,h,300*300);
 const total=w*h,hist=new Uint32Array(256),gray=new Uint8Array(total);
 let borderCount=0,darkBorder=0;
 for(let i=0;i<total;i++){const j=i*4;const l=luminance(data[j],data[j+1],data[j+2]);gray[i]=l;hist[l]++;}
 const threshold=otsu(hist,total),test=value=>value>threshold;
 for(let x=0;x<w;x++){borderCount+=2;darkBorder+=Number(!test(gray[x]))+Number(!test(gray[(h-1)*w+x]));}
 for(let y=1;y<h-1;y++){borderCount+=2;darkBorder+=Number(!test(gray[y*w]))+Number(!test(gray[y*w+w-1]));}
 if(darkBorder/borderCount<.65)return null;
 const seen=new Uint8Array(total),queue=new Uint32Array(total);
 let best=null;
 for(let i=0;i<total;i++){
  if(seen[i]||!test(gray[i]))continue;
  let head=0,tail=1,sum=0,maxX=0,maxY=0,initialX=w,initialY=h;
  const score=[Infinity,-Infinity,-Infinity,Infinity],corners=[null,null,null,null];queue[0]=i;seen[i]=1;
  const add=p=>{if(!seen[p]&&test(gray[p])){seen[p]=1;queue[tail++]=p;}};
  function candidate(index,s,x,y,replace){if(replace){score[index]=s;corners[index]={x:x/(w-1),y:y/(h-1)};}}
  while(head<tail){
   const p=queue[head++],x=p%w,y=Math.floor(p/w),plus=x+y,minus=x-y;
   sum+=gray[p];maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);initialX=Math.min(initialX,x);initialY=Math.min(initialY,y);
   candidate(0,plus,x,y,plus<score[0]);candidate(1,minus,x,y,minus>score[1]);candidate(2,plus,x,y,plus>score[2]);candidate(3,minus,x,y,minus<score[3]);
   if(x>0)add(p-1);if(x<w-1)add(p+1);if(y>0)add(p-w);if(y<h-1)add(p+w);
  }
  if(tail<total*.11||tail>total*.95||!initialX||initialY===0||maxX===w-1||maxY===h-1||sum/tail<threshold+8||best&&best.count>tail)continue;
  try{
   validateCorners(corners);
   const area=Math.abs(corners.reduce((sum,a,k)=>{const b=corners[(k+1)%4];return sum+a.x*b.y-a.y*b.x;},0))/2;
   const ratio=tail/(area*total);
   if(area>.12&&area<.96&&ratio>.43&&ratio<1.21)best={count:tail,corners};
  }catch{}
 }
 return best?.corners??null;
}

function squareToQuad([a,b,c,d]){
 const dx1=b.x-c.x,dx2=d.x-c.x,dx3=a.x-b.x+c.x-d.x;
 const dy1=b.y-c.y,dy2=d.y-c.y,dy3=a.y-b.y+c.y-d.y;
 const denominator=dx1*dy2-dx2*dy1;
 if(Math.abs(denominator)<1e-9)throw Error('The selected corners are degenerate.');
 const g=(dx3*dy2-dx2*dy3)/denominator,h=(dx1*dy3-dx3*dy1)/denominator;
 return {xx:b.x-a.x+g*b.x,xy:d.x-a.x+h*d.x,yx:b.y-a.y+g*b.y,yy:d.y-a.y+h*d.y,g,h,a};
}
export function scanDimensions(p,w,h,limit=1800){
 validateCorners(p);
 if(!Number.isInteger(limit)||limit<600||limit>2400)throw Error('Invalid scan size.');
 const q=p.map(({x,y})=>({x:x*(w-1),y:y*(h-1)}));
 const dw=(distance(q[0],q[1])+distance(q[3],q[2]))/2,dh=(distance(q[0],q[3])+distance(q[1],q[2]))/2;
 const scale=Math.min(1,limit/Math.max(dw,dh),Math.sqrt(3200000/(dw*dh)));
 if(dw*scale<32||dh*scale<32)throw Error('Select a larger page area.');
 return [Math.round(dw*scale),Math.round(dh*scale)];
}
export function straighten(data,w,h,p,{limit=1800,mode='color'}={}){
 dims(data,w,h,16000000);
 if(!['color','gray','bw'].includes(mode))throw Error('Unknown output mode.');
 const [width,height]=scanDimensions(p,w,h,limit),out=new Uint8ClampedArray(width*height*4),m=squareToQuad(p);
 for(let y=0;y<height;y++){
  const v=y/(height-1),bx=m.xy*v+m.a.x,by=m.yy*v+m.a.y,bd=1+m.h*v;
  for(let x=0;x<width;x++){
   const u=x/(width-1),d=bd+m.g*u;
   const xx=clamp((m.xx*u+bx)/d*(w-1),0,w-1),yy=clamp((m.yx*u+by)/d*(h-1),0,h-1);
   const x0=Math.floor(xx),y0=Math.floor(yy),x1=Math.min(x0+1,w-1),y1=Math.min(y0+1,h-1),s=xx-x0,t=yy-y0;
   const a=(y0*w+x0)*4,b=(y0*w+x1)*4,c=(y1*w+x0)*4,e=(y1*w+x1)*4,index=(y*width+x)*4;
   for(let k=0;k<3;k++)out[index+k]=(1-t)*((1-s)*data[a+k]+s*data[b+k])+t*((1-s)*data[c+k]+s*data[e+k]);
   if(mode!=='color')out[index]=out[index+1]=out[index+2]=luminance(out[index],out[index+1],out[index+2]);
   out[index+3]=255;
  }
 }
 if(mode==='bw')adaptiveContrast(out,width,height);
 return {pixels:out,width,height};
}
function adaptiveContrast(out,width,height){
 const stride=width+1,integral=new Uint32Array(stride*(height+1)),radius=Math.max(8,Math.min(25,Math.floor(Math.min(width,height)/32)));
 for(let y=0;y<height;y++){
  let row=0;
  for(let x=0;x<width;x++){row+=out[(y*width+x)*4];integral[(y+1)*stride+x+1]=row+integral[y*stride+x+1];}
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const x0=Math.max(0,x-radius),x1=Math.min(width,x+radius+1),y0=Math.max(0,y-radius),y1=Math.min(height,y+radius+1);
  const mean=(integral[y1*stride+x1]-integral[y0*stride+x1]-integral[y1*stride+x0]+integral[y0*stride+x0])/((x1-x0)*(y1-y0));
  const i=(y*width+x)*4;
  out[i]=out[i+1]=out[i+2]=out[i]<Math.max(24,mean-14)?0:255;
 }
}
