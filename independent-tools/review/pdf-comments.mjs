import {PDFName,PDFHexString,PDFArray} from './vendor/pdf-lib.mjs';
// Standard PDF Text annotations; not visual overlays or redaction.
export function validateComment(value){if(typeof value!=='string'||value.length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw Error('Comment must contain at most 500 characters.');return value.trim();}
export function addPageComment(doc,page,value){const comment=validateComment(value);if(!comment)return;const {x,y,width,height}=page.getCropBox();if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)throw Error('Invalid page crop box.');const size=Math.min(20,width/3,height/3),left=x+Math.min(12,width/4),top=y+height-Math.min(12,height/4);const ctx=doc.context;
 const dict=ctx.obj({Type:'Annot',Subtype:'Text',Rect:[left,top-size,left+size,top],Contents:PDFHexString.fromText(comment),Name:'Comment',C:[1,.82,.2],F:4,Open:false,P:page.ref});
 const key=PDFName.of('Annots');let list=page.node.lookupMaybe(key,PDFArray);if(!list){list=ctx.obj([]);page.node.set(key,list);}list.push(ctx.register(dict));
}
