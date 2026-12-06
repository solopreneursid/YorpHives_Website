import {scanQr,barcode} from './code-scanner.mjs';
import {transformImage} from './image-transform.mjs';
import {editAdvancedPdf} from './pdf-form-sign.mjs';
import {generateBusiness} from './business-engine.mjs';
import {extractEntry} from './zip-extract.mjs';
import {lineDiff,regexMatches} from './text-extra.mjs';
import {generateQr} from './qr-engine.mjs';
export async function replacement(files,o){
 const op=o.operation;
 if(['invoice-generator','quotation-generator','certificate-generator','business-proposal-generator'].includes(op))return generateBusiness(o);
 if(op==='qr-code-generator')return generateQr(o);
 if(op==='barcode-generator')return barcode(o);
 if(op==='qr-code-scanner'){if(files.length!==1)throw Error('Choose one image.');return scanQr(files[0]);}
 if(op==='text-diff'||op==='regex-tester'){
  const count=op==='text-diff'?2:1;if(files.length!==count||files.some(f=>!(f instanceof Blob)||f.size>2*1048576))throw Error('Choose '+count+' text file(s), up to 2 MB each.');
  const read=async f=>{const t=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(t.includes('\0'))throw Error('Invalid text file.');return t;};
  const a=await read(files[0]),data=op==='text-diff'?lineDiff(a,await read(files[1])):JSON.stringify(regexMatches(o.pattern,o.flags,a),null,2);
  return {blob:new Blob([data],{type:'text/plain'}),filename:op+'.txt'};
 }
 if(files.length!==1)throw Error('Choose one file.');
 if(op==='zip-extractor')return extractEntry(files[0],o.entry);
 if(op.startsWith('pdf-'))return editAdvancedPdf(files[0],o);
 return transformImage(files[0],o);
}
