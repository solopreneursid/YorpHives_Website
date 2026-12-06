self.onmessage=async({data})=>{
 try{
  let r;
  const progress=value=>self.postMessage({progress:value});
  if(data.kind==='image')r=await (await import('./image.mjs')).processImage(data.files[0],data.options,progress);
  else if(data.kind==='pdf')r=await (await import('./pdf.mjs')).processPdf(data.files,data.options,progress);
  else if(data.kind==='edit')r=await (await import('./pdf-edit.mjs')).editPdf(data.files[0],data.options);
  else if(data.kind==='media')r=await (await import('./native-media.mjs')).stillVideo(data.files[0],data.options);
  else if(data.kind==='replacement')r=await (await import('./replacement-engine.mjs')).replacement(data.files,data.options);
  else if(data.kind==='studio')r=await (await import('./studio-ops.mjs')).studioOperation(data.files,data.options,progress);
  else if(data.kind==='data')r=await (await import('./release-ops.mjs')).releaseOperation(data.files[0],data.options);
  else throw Error('Unsupported preview tool.');
  self.postMessage({result:r});
 }catch(e){self.postMessage({error:e?.message||'Processing failed.'});}
};
