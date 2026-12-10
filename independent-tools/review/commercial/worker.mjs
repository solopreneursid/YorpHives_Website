import {loaders} from './tools-map.mjs';

self.addEventListener('message',async ({data})=>{
 try{
  const {id,action,files={},values={},customState=null}=data??{};
  if(!Object.hasOwn(loaders,id))throw Error('Unknown business tool.');
  const mod=await loaders[id]();
  if(action==='sample'){
   const sample=await mod.sample();
   if(!sample||typeof sample!=='object')throw Error('No sample is available.');
   self.postMessage({sample});return;
  }
  if(action!=='run'||!files||!values)throw Error('Invalid request.');
  let bytes=0;
  for(const input of mod.spec.files??[]){
   const group=files[input.id]??[];
   if(!Array.isArray(group)||(!input.optional&&!group.length)||group.length>(input.multiple?(input.maxFiles??8):1))throw Error('Check the files for '+input.label+'.');
   for(const f of group){
    if(!(f instanceof File)||!f.size||f.size>(input.maxMiB??2)*1048576)throw Error('A file is empty or over the limit for '+input.label+'.');
    bytes+=f.size;
   }
  }
  if(bytes>44*1048576)throw Error('Selected files exceed the 44 MiB total limit.');
  const result=await mod.run({files,values,customState,progress:m=>self.postMessage({progress:String(m).slice(0,250)})});
  if(!result||typeof result.summary!=='string'||!result.downloads?.length||result.downloads.some(d=>!(d.blob instanceof Blob)||!d.blob.size||typeof d.name!=='string'||!d.name))throw Error('The engine did not produce a valid download.');
  self.postMessage({result});
 }catch(e){self.postMessage({error:e instanceof Error?e.message:'Local processing did not finish.'});}
});
