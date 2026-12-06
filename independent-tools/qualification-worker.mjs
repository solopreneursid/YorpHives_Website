self.onmessage=async({data})=>{
 try{
  const {kind,file,options}=data;let result;
  if(kind==='native-media')result=await (await import('./native-media.mjs')).stillVideo(file,{seconds:Number(options.seconds)});
  else if(kind==='office')result=await (await import('./office.mjs')).officeProcess(file,options);
  else if(kind==='data')result=await (await import('./data.mjs')).dataProcess(file,options);
  else{
   const a=await import('./advanced.mjs');
   if(kind==='advanced-image')result=await a.advancedImage(file,options,progress=>self.postMessage({progress}));
   else if(kind==='advanced-pdf')result=options.operation.startsWith('qpdf-')||['encrypt','decrypt'].includes(options.operation)?await a.qpdfProcess(file,options.operation==='qpdf-verified'?{...options,operation:'qpdf-compress'}:options):await a.editPdf(file,options);
   else throw Error('Invalid operation.');
  }
  self.postMessage({result});
 }catch(e){self.postMessage({error:e instanceof Error?e.message:'Engine failed.'});}
};
