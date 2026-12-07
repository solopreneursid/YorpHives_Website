import {MiB,fitDimensions,imageHeader,searchTarget} from './core.mjs';
export async function processImage(file, options, progress) {
  if (!(file instanceof Blob)||file.size<1||file.size>20*MiB) throw Error('Select one image up to 20 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const header=imageHeader(bytes);
  // APNG cannot be converted without losing frames; refuse rather than silently flatten.
  if(header.mime==='image/png'){
    const v=new DataView(bytes.buffer);let p=8;
    while(p+12<=bytes.length){
      const len=v.getUint32(p), type=String.fromCharCode(...bytes.subarray(p+4,p+8));
      if(len>bytes.length-p-12)throw Error('Invalid PNG chunk.');
      if(type==='acTL')throw Error('Animated PNG is not supported.');
      if(type==='IDAT'||type==='IEND')break;p+=len+12;
    }
  }
  const format=options.format;
  if(!['image/jpeg','image/png','image/webp'].includes(format))throw Error('Unsupported output format.');
  const maxEdge=Number(options.maxEdge),quality=Number(options.quality);
  if(!Number.isInteger(maxEdge)||maxEdge<64||maxEdge>6000||!Number.isFinite(quality)||quality<.1||quality>1)throw Error('Invalid resize or quality setting.');
  const useDOM=options.format==='image/webp'&&typeof document!=='undefined';
  if((!useDOM&&typeof OffscreenCanvas!=='function')||typeof createImageBitmap!=='function')throw Error('This browser does not support the local image engine.');
  const bitmap=await createImageBitmap(new Blob([bytes],{type:header.mime}));
  let canvas;
  try{
    if(bitmap.width*bitmap.height>16000000)throw Error('Decoded image exceeds the pixel limit.');
    let previous='';
    const encode=async(w,h,q)=>{
      const key=w+'x'+h;
      if(key!==previous){
        if(canvas){canvas.width=1;canvas.height=1;}
        canvas=useDOM?document.createElement('canvas'):new OffscreenCanvas(w,h);if(useDOM){canvas.width=w;canvas.height=h;}
        const ctx=canvas.getContext('2d',{alpha:format!=='image/jpeg'});
        if(!ctx)throw Error('Canvas is unavailable.');
        if(format==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);}
        if(options.resampling==='quality'&&w*h<=4000000&&(w!==bitmap.width||h!==bitmap.height)){
          const {highQualityResize}=await import('./resampler.mjs');ctx.putImageData(await highQualityResize(bitmap,w,h,{opaque:format==='image/jpeg'}),0,0);
        }else{ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,w,h);}
        previous=key;
      }
      const blob=useDOM?await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Browser image encoding failed.')),format,q)):await canvas.convertToBlob({type:format,quality:q});
      if(blob.type!==format||!blob.size)throw Error('Browser does not support this output encoder.');
      return blob;
    };
    let result;
    if(options.operation==='smart'){
      const [width,height]=fitDimensions(bitmap.width,bitmap.height,maxEdge);
      if(width*height>4000000)throw Error('Smart mode is limited to 4 megapixels; reduce maximum edge.');
      const {qualitySearch,compareEncoded}=await import('./smart-compress.mjs');
      const r=await qualitySearch({target:options.target,qualities:format==='image/png'?[1]:[.96,.9,.82,.74,.66,.58],encode:q=>encode(width,height,q),measure:b=>compareEncoded(b,canvas.getContext('2d').getImageData(0,0,width,height)),progress});
      result={...r,width,height,metTarget:options.target===null?null:true};
    }else if(options.target!==null){
      result=await searchTarget({width:bitmap.width,height:bitmap.height,maxEdge,target:options.target,format,encode,progress});
    }else{
      const [width,height]=fitDimensions(bitmap.width,bitmap.height,maxEdge);
      result={blob:await encode(width,height,quality),width,height,quality,metTarget:null};
    }
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[format];
    return {...result,filename:'yorphives-image.'+ext,inputBytes:file.size,engine:'Native browser encoder'};
  }finally{bitmap.close();if(canvas){canvas.width=1;canvas.height=1;}}
}
