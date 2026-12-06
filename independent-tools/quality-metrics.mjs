// Original bounded, single-scale comparison; not a guarantee of perceptual equivalence.
export function comparePixels(a,b){
 if(a.width!==b.width||a.height!==b.height||a.data.length!==b.data.length||a.data.length!==a.width*a.height*4||!a.width||!a.height)throw Error('Image comparison dimensions differ.');
 let mse=0,alpha=0,n=0,ssim=0,blocks=0;const da=a.data,db=b.data;
 const luma=(d,i)=>{const t=d[i+3]/255;return (.2126*d[i]+.7152*d[i+1]+.0722*d[i+2])*t+255*(1-t);};
 for(let y=0;y<a.height;y+=8)for(let x=0;x<a.width;x+=8){
  let sx=0,sy=0,xx=0,yy=0,xy=0,k=0;
  for(let j=y;j<Math.min(y+8,a.height);j++)for(let i=x;i<Math.min(x+8,a.width);i++){
   const p=4*(j*a.width+i),u=luma(da,p),v=luma(db,p);sx+=u;sy+=v;xx+=u*u;yy+=v*v;xy+=u*v;k++;
   const aa=da[p+3]/255,ab=db[p+3]/255;alpha+=(da[p+3]-db[p+3])**2;
   for(let c=0;c<3;c++){const diff=da[p+c]*aa-db[p+c]*ab;mse+=diff*diff+(diff+255*(ab-aa))**2;n+=2;}
  }
  const mx=sx/k,my=sy/k,vx=Math.max(0,xx/k-mx*mx),vy=Math.max(0,yy/k-my*my),cov=xy/k-mx*my;
  ssim+=((2*mx*my+6.5025)*(2*cov+58.5225))/((mx*mx+my*my+6.5025)*(vx+vy+58.5225));blocks++;
 }
 const error=mse/n;return {ssim:ssim/blocks,psnr:error===0?99:10*Math.log10(65025/error),alphaRmse:Math.sqrt(alpha/(a.width*a.height))};
}
export function meetsQuality(m,floor){return m.ssim>=floor.ssim&&m.psnr>=floor.psnr&&m.alphaRmse<=floor.alphaRmse;}
