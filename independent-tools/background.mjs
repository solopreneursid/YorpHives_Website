import {segmentImage,renderTransparentPng,disposeSegmentation} from './background-removal-core.mjs';
export async function backgroundRemove(file,{signal,progress=()=>{}}={}){
 let seg;
 try{
  if(signal?.aborted)throw Error('Cancelled.');
  seg=await segmentImage(file,{onProgress:progress});
  if(signal?.aborted)throw Error('Cancelled.');
  const result=await renderTransparentPng(seg,{maxEdge:1600});
  return {...result,note:result.summary+' Review subject edges; AI masks can be inaccurate.'};
 }finally{disposeSegmentation(seg);}
}
