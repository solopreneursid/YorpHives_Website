import {PDFDocument,degrees} from './vendor/pdf-lib.mjs';
import {MiB,pageOrder} from './core.mjs';
export async function processPdf(files,{operation,selection,rotation},progress=()=>{}){
  if(!Array.isArray(files)||!files.length||files.length>12||files.some(f=>!(f instanceof Blob)||f.size<5)||files.reduce((n,f)=>n+f.size,0)>40*MiB)throw Error('Select up to 12 PDFs totaling at most 40 MB.');
  if(!['merge','select','rotate','optimize'].includes(operation))throw Error('Unsupported PDF operation.');
  if(operation!=='merge'&&files.length!==1)throw Error('Choose exactly one PDF.');
  const load=async(file)=>{
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error('Not a PDF file.');
    const doc=await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});
    if(doc.isEncrypted)throw Error('Encrypted PDF is unsupported.');
    const count=doc.getPageCount();
    if(count<1||count>300)throw Error('PDF must have 1–300 pages.');
    return doc;
  };
  let out,pages,original=false;
  if(operation==='merge'||operation==='select'){
    out=await PDFDocument.create();pages=0;
    for(const file of files){
      const doc=await load(file);
      // Copying pages is not equivalent to preserving document-wide forms, outlines or signatures.
      if(doc.getForm().getFields().length)throw Error('Interactive forms are not supported by merge or page extraction.');
      const indices=operation==='select'?pageOrder(selection,doc.getPageCount()):doc.getPageIndices();
      if(pages+indices.length>300)throw Error('Output exceeds 300 pages.');
      for(const page of await out.copyPages(doc,indices))out.addPage(page);
      pages+=indices.length;progress({pages});
    }
  }else{
    out=await load(files[0]);pages=out.getPageCount();
    if(operation==='rotate'){
      if(![90,180,270].includes(rotation))throw Error('Select 90, 180 or 270 degrees.');
      const indices=selection.trim()?pageOrder(selection,pages):out.getPageIndices();
      for(const i of new Set(indices)){const p=out.getPage(i);p.setRotation(degrees((p.getRotation().angle+rotation)%360));}
    }
  }
  const data=await out.save({useObjectStreams:true,addDefaultPage:false,updateFieldAppearances:false});
  if(data.byteLength>60*MiB)throw Error('Output exceeds 60 MB.');
  const verified=await PDFDocument.load(data,{updateMetadata:false,throwOnInvalidObject:true});
  if(verified.getPageCount()!==pages)throw Error('Output page-count verification failed.');
  let blob=new Blob([data],{type:'application/pdf'});
  if(operation==='optimize'&&blob.size>=files[0].size){blob=new Blob([files[0]],{type:'application/pdf'});original=true;}
  return {blob,filename:'yorphives-'+operation+'.pdf',pages,original,inputBytes:files.reduce((n,f)=>n+f.size,0)};
}
