// YorpHives Wave 4: private creator & business workflows.
// No remote processing, paid APIs, network access, or tracking.
import {PDFDocument,StandardFonts,rgb} from './vendor/pdf-lib.mjs';
const MB=1048576;
function output(blob,filename,summary,extra={}){
 if(!(blob instanceof Blob)||!blob.size)throw Error('No output could be generated.');
 return {blob,filename,summary,...extra};
}
const field=(opts,key,max=1500,required=false)=>{
 const value=String(opts[key]??'').trim();
 if(value.length>max)throw Error(key+' exceeds '+max+' characters.');
 if(required&&!value)throw Error('Please enter '+key+'.');
 return value;
};
function latin(text){
 const value=text.replace(/[\u2010-\u2015]/g,'-').replace(/[\u2022]/g,'*');
 if(/[^\x20-\x7E\n\r]/.test(value))throw Error('The PDF generator currently supports standard Latin text without emojis or non-Latin scripts.');
 return value;
}
const money=(value,label)=>{
 const n=Number(value);
 if(!Number.isFinite(n)||n<0||n>10000000)throw Error('Enter a valid '+label+' between 0 and 10,000,000.');
 return n;
};
function wrap(text,font,size,width){
 const lines=[];
 for(const para of latin(text).split(/\r?\n/)){
  if(!para.trim()){lines.push('');continue;}
  let line='';
  for(const word of para.trim().split(/\s+/)){
   if(font.widthOfTextAtSize(word,size)>width)throw Error('A long word does not fit in the PDF layout.');
   const next=line?line+' '+word:word;
   if(font.widthOfTextAtSize(next,size)>width){lines.push(line);line=word;}else line=next;
  }
  lines.push(line);
 }
 return lines;
}
export async function quotePdf(opts){
 const business=field(opts,'business',90,true),client=field(opts,'client',90,true),reference=field(opts,'reference',45),notes=field(opts,'notes',400);
 const entries=field(opts,'items',1800,true).split('\n').map(x=>x.trim()).filter(Boolean);
 if(entries.length<1||entries.length>10)throw Error('Enter 1–10 items, one per line.');
 const currency=(field(opts,'currency',3)||'USD').toUpperCase();
 if(!/^[A-Z]{3}$/.test(currency))throw Error('Use a three-letter currency code, such as USD or INR.');
 const tax=money(opts.tax??0,'tax percentage');
 if(tax>100)throw Error('Tax cannot exceed 100%.');
 const parsed=entries.map((text,index)=>{
  const parts=text.split('|').map(x=>x.trim());
  if(parts.length!==3||!parts[0]||parts[0].length>70)throw Error('Item '+(index+1)+': use Description | Quantity | Unit Price.');
  const qty=money(parts[1],'item quantity'),price=money(parts[2],'unit price');
  if(qty<=0||qty>10000)throw Error('Item quantity must be greater than zero and at most 10,000.');
  return {desc:latin(parts[0]),qty,price,total:Math.round(qty*price*100)/100};
 });
 const subtotal=Math.round(parsed.reduce((sum,item)=>sum+item.total,0)*100)/100;
 if(subtotal>1e8)throw Error('Quotation total is too large.');
 const taxAmount=Math.round(subtotal*tax)/100;
 const total=subtotal+taxAmount;
 const doc=await PDFDocument.create(),page=doc.addPage([595,842]);
 const normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const dark=rgb(.08,.17,.16),green=rgb(.07,.45,.31),muted=rgb(.38,.46,.43),line=rgb(.83,.9,.85),white=rgb(1,1,1);
 const text=(s,x,y,size=10,font=normal,color=dark)=>{
  const val=latin(String(s));page.drawText(val,{x,y,size,font,color});
 };
 page.drawRectangle({x:0,y:770,width:595,height:72,color:green});
 text('QUOTATION',43,799,24,bold,white);
 text(business,43,750,15,bold);
 text('Prepared for: '+client,43,727,11,normal,muted);
 if(reference)text('Reference: '+reference,43,710,10,normal,muted);
 text('Description',43,663,10,bold,green);
 text('Qty',363,663,10,bold,green);text('Price',424,663,10,bold,green);text('Amount',510,663,10,bold,green);
 page.drawRectangle({x:43,y:653,width:510,height:1,color:line});
 let y=635;
 const right=(val,x,yy)=>{const t=String(val);text(t,x-normal.widthOfTextAtSize(t,10),yy);};
 for(const item of parsed){
  const parts=wrap(item.desc,normal,10,290);
  parts.forEach((part,i)=>text(part,43,y-i*13,10));
  right(item.qty.toString(),388,y);right(item.price.toFixed(2),478,y);right(item.total.toFixed(2),551,y);
  y-=Math.max(1,parts.length)*13+11;
  page.drawRectangle({x:43,y:y+7,width:510,height:.6,color:line});
  if(y<230)throw Error('Your quotation needs shorter descriptions or fewer items.');
 }
 y-=30;
 text('Subtotal',374,y,11,bold);right(subtotal.toFixed(2),551,y);y-=25;
 text('Tax ('+tax.toFixed(2)+'%)',374,y,10);right(taxAmount.toFixed(2),551,y);y-=34;
 page.drawRectangle({x:354,y:y-18,width:200,height:43,color:green});
 text('TOTAL',368,y-1,12,bold,white);
 const final=currency+' '+total.toFixed(2);text(final,552-bold.widthOfTextAtSize(final,12),y-1,12,bold,white);
 if(notes){
  text('NOTES',43,146,10,bold,green);
  const noteLines=wrap(notes,normal,10,500);if(noteLines.length>5)throw Error('Notes exceed printable area.');noteLines.forEach((x,i)=>text(x,43,124-i*15));
 }
 text('Prepared with YorpHives | Estimates are not tax or legal advice.',43,31,9,normal,muted);
 return output(new Blob([await doc.save()],{type:'application/pdf'}),'yorphives-quotation.pdf','Created your itemized quotation with subtotal, tax and total.');
}
export async function certificatePdf(opts){
 const recipient=field(opts,'recipient',95,true),title=field(opts,'title',85,true),organization=field(opts,'organization',100,true);
 const detail=field(opts,'detail',220)||'For outstanding participation and achievement.';
 const date=field(opts,'date',45)||new Date().toISOString().slice(0,10);
 const doc=await PDFDocument.create(),page=doc.addPage([842,595]);
 const regular=await doc.embedFont(StandardFonts.TimesRoman),bold=await doc.embedFont(StandardFonts.TimesRomanBold);
 const ink=rgb(.11,.24,.22),accent=rgb(.05,.46,.32),muted=rgb(.40,.46,.43),gold=rgb(.72,.52,.22);
 page.drawRectangle({x:26,y:26,width:790,height:543,borderWidth:3,borderColor:gold});
 page.drawRectangle({x:40,y:40,width:762,height:515,borderWidth:1,borderColor:accent});
 const center=(s,y,size,font=regular,color=ink)=>{
  const t=latin(s);const width=font.widthOfTextAtSize(t,size);
  if(width>720)throw Error('A certificate field is too long for the layout.');
  page.drawText(t,{x:(842-width)/2,y,size,font,color});
 };
 center('CERTIFICATE OF ACHIEVEMENT',460,26,bold,accent);
 center('PRESENTED TO',403,13,regular,muted);
 center(recipient,342,36,bold,ink);
 page.drawRectangle({x:262,y:316,width:318,height:2,color:gold});
 center(title,275,18,bold,accent);
 const lines=wrap(detail,regular,15,640);if(lines.length>2)throw Error('Certificate details exceed printable area.');
 lines.forEach((s,i)=>center(s,230-i*24,15));
 center('Issued by '+organization,153,16,bold);
 center('Date: '+date,119,13,regular,muted);
 center('Created with YorpHives | Not an accredited credential',72,10,regular,muted);
 return output(new Blob([await doc.save()],{type:'application/pdf'}),'yorphives-certificate.pdf','Created a printable landscape certificate. The template is not an official accreditation.');
}
