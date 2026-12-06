self.onmessage=async({data})=>{
  try{
    const progress=value=>self.postMessage({type:'progress',value});
    const result=data.kind==='image'
      ?await (await import('./image.mjs')).processImage(data.files[0],data.options,progress)
      :data.kind==='pdf'
      ?await (await import('./pdf.mjs')).processPdf(data.files,data.options,progress)
      :(()=>{throw Error('Unknown engine.');})();
    self.postMessage({type:'done',result});
  }catch(e){self.postMessage({type:'error',message:e instanceof Error?e.message:'Processing failed.'});}
};
