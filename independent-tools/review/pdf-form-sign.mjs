// Form and visual-signature workflows reuse the qualified pdf-lib engine.
import {PDFDocument,StandardFonts,PDFTextField,PDFCheckBox,PDFDropdown,PDFOptionList,PDFRadioGroup,rgb} from './vendor/pdf-lib.mjs';
export async function editAdvancedPdf(file,o){
 if(!(file instanceof Blob)||file.size<5||file.size>12*1048576)throw Error('Choose one PDF up to 12 MB.');
 const d=await PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false,throwOnInvalidObject:true});const n=d.getPageCount();if(d.isEncrypted||n<1||n>300)throw Error('Unsupported PDF.');
 if(o.operation==='pdf-form-filler'){
  let values;try{values=JSON.parse(o.values);}catch{throw Error('Enter a JSON object mapping form field names to values.');}
  if(!values||Array.isArray(values)||typeof values!=='object'||Object.keys(values).length>80)throw Error('Invalid form field map.');
  const form=d.getForm(),fields=form.getFields();if(fields.length>80)throw Error('Too many form fields.');const names=new Set(fields.map(f=>f.getName()));
  for(const name of Object.keys(values))if(!names.has(name))throw Error('Unknown field: '+name);
  let count=0;for(const f of fields){const name=f.getName();if(!Object.hasOwn(values,name))continue;const v=values[name];
   if(f instanceof PDFTextField){if(typeof v!=='string'||v.length>1800||/[^\x20-\x7e\r\n]/.test(v))throw Error('Use printable ASCII form text.');f.setText(v);}
   else if(f instanceof PDFCheckBox){if(typeof v!=='boolean')throw Error('Checkbox values must be true or false.');v?f.check():f.uncheck();}
   else if(f instanceof PDFDropdown||f instanceof PDFOptionList||f instanceof PDFRadioGroup){if(typeof v!=='string'||!f.getOptions().includes(v))throw Error('Invalid option for '+name);f.select(v);}
   else throw Error('Unsupported field: '+name);count++;
  }if(!count)throw Error('No fields were updated. Available fields: '+[...names].join(', ').slice(0,500));form.updateFieldAppearances();
 }else{
  const text=String(o.text||''),pageNumber=Number(o.pageNumber);if(!text||text.length>70||/[^\x20-\x7e]/.test(text)||!Number.isSafeInteger(pageNumber)||pageNumber<1||pageNumber>n)throw Error('Choose a valid page and printable ASCII signature text.');
  const page=d.getPage(pageNumber-1),font=await d.embedFont(StandardFonts.TimesRomanItalic);const size=Math.min(26,(page.getWidth()-24)/font.widthOfTextAtSize(text,1));if(size<4||page.getHeight()<60)throw Error('Page too small.');page.drawText(text,{x:12,y:30,size,font,color:rgb(.1,.2,.3)});
 }
 const bytes=await d.save({useObjectStreams:true,updateFieldAppearances:false});const verified=await PDFDocument.load(bytes);if(verified.getPageCount()!==n||bytes.length>40*1048576)throw Error('PDF verification failed.');
 return {blob:new Blob([bytes],{type:'application/pdf'}),filename:'edited.pdf',note:o.operation==='pdf-visual-signature'?'Visual text signature only; not a cryptographic signature. Existing signatures may be invalidated.':'Form fields updated. Review the document; existing signatures may be invalidated.'};
}
