// Reuses first-party fixed-point monetary arithmetic and PDF-lib. Original YorpHives layout.
import {PDFDocument,StandardFonts,rgb} from './vendor/pdf-lib.mjs';
import {calculateInvoice} from './pdf-money.mjs';
import {certificatePdf} from './business-templates.mjs';
import {createBusinessProposal} from './business-proposal.mjs';
const latin=(s,max,required=true)=>{s=String(s??'').trim();if((required&&!s)||s.length>max||/[^\x20-\x7e\r\n]/.test(s))throw Error('Use bounded printable ASCII text.');return s;};
async function invoice(o){
 const business=latin(o.business,90),client=latin(o.client,90),reference=latin(o.reference||'001',45),currency=latin(o.currency||'INR',3).toUpperCase();
 if(!/^[A-Z]{3}$/.test(currency))throw Error('Enter a three-letter currency code.');
 const lines=latin(o.items,1800).split(/\r?\n/).filter(x=>x.trim());if(lines.length>20)throw Error('Use 1–20 item rows.');
 const a=calculateInvoice(lines,o.tax||'0',currency);
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const ink=rgb(.09,.20,.17),green=rgb(.08,.43,.29),white=rgb(1,1,1);let page,y;
 const label=o.operation==='quotation-generator'?'QUOTATION':'INVOICE';
 function draw(s,x,y,size=10,f=font,color=ink){page.drawText(String(s),{x,y,size,font:f,color});}
 function wrap(s,max,size=10,f=font){const result=[];for(const para of String(s).split(/\r?\n/)){let line='';for(const ch of para){if(f.widthOfTextAtSize(line+ch,size)>max){result.push(line);line=ch;}else line+=ch;}result.push(line);}return result;}
 function right(s,x,y,size=10,f=font){const w=f.widthOfTextAtSize(s,size);if(w>100)throw Error('Amount too wide.');draw(s,x-w,y,size,f);}
 function next(){page=doc.addPage([595,842]);page.drawRectangle({x:0,y:776,width:595,height:66,color:green});draw(label,42,800,23,bold,white);y=750;for(const t of [business,'Client: '+client,'Reference: '+reference,'Currency: '+currency])for(const line of wrap(t,510)){draw(line,42,y);y-=15;}y-=15;draw('Description',42,y,10,bold);right('Qty',358,y,10,bold);right('Unit price',455,y,10,bold);right('Amount',550,y,10,bold);y-=24;}
 next();
 for(const item of a.items){const rows=wrap(item.label,235);if(y-rows.length*14<165)next();right(item.quantity,358,y);right(item.price,455,y);right(item.total,550,y);for(const s of rows){draw(s,42,y);y-=14;}y-=10;}
 if(y<145)next();y-=10;for(const [k,v] of [['Subtotal',a.subtotal],['Tax ('+a.taxPercent+'%)',a.tax],['Total',a.total]]){draw(k,340,y,11,bold);right(v,550,y,11,bold);y-=22;}
 for(const p of doc.getPages())p.drawText('Review all amounts and applicable requirements before issuing.',{x:42,y:32,size:8,font,color:ink});
 return {blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:label.toLowerCase()+'.pdf',note:currency+' '+a.total+' total; review before issuing.'};
}
export async function generateBusiness(o){if(o.operation==='certificate-generator')return certificatePdf(o);if(o.operation==='business-proposal-generator')return createBusinessProposal(o);return invoice(o);}
