import {MiB} from './core.mjs';
import {PDFDocument,StandardFonts,rgb} from './vendor/pdf-lib.mjs';
export async function editPdf(file,{operation,text=''}){
 if(!(file instanceof Blob)||file.size>20*MiB||file.size<5)throw Error('Choose a PDF up to 20 MB.');
 if(!['number','watermark','metadata'].includes(operation))throw Error('Invalid edit operation.');
 if(operation==='watermark'&&(!text.trim()||text.length>120||!/^[\x20-\x7e]+$/.test(text)))throw Error('Enter 1–120 printable ASCII characters.');
 const doc=await PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true});
 const pages=doc.getPages();if(!pages.length||pages.length>300)throw Error('Use a PDF with 1–300 pages.');
 if(operation==='metadata'){doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);doc.setCreator('');doc.setProducer('');}
 else {
  const font=await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((p,i)=>{const {width,height}=p.getSize();if(operation==='number'){const label=String(i+1)+' / '+pages.length;p.drawText(label,{x:Math.max(2,(width-font.widthOfTextAtSize(label,10))/2),y:12,size:10,font,color:rgb(0,0,0)});}else{const size=Math.min(32,(width*.8)/font.widthOfTextAtSize(text,1));p.drawText(text,{x:Math.max(0,(width-font.widthOfTextAtSize(text,size))/2),y:height/2,size,font,opacity:.24,color:rgb(.3,.3,.3)});}});
 }
 const out=await doc.save({useObjectStreams:true,updateFieldAppearances:false});
 const check=await PDFDocument.load(out);if(check.getPageCount()!==pages.length)throw Error('Page-count check failed.');
 return {blob:new Blob([out],{type:'application/pdf'}),filename:'yorphives-'+operation+'.pdf',inputBytes:file.size,engine:'pdf-lib'};
}
