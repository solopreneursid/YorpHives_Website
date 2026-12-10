// Original barcode logic. Widths and parity values are symbol data prescribed by
// ISO/IEC 15417 (Code 128), ISO/IEC 16388 (Code 39), and GS1 EAN-13 specifications.
const C128=(
 '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 '+
 '112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 '+
 '311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 '+
 '112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 '+
 '313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '+
 '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 '+
 '122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 '+
 '124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 '+
 '114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'
).split(' ');
const C39='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*';
const W39=Uint16Array.from([
 0x034,0x121,0x061,0x160,0x031,0x130,0x070,0x025,0x124,0x064,
 0x109,0x049,0x148,0x019,0x118,0x058,0x00d,0x10c,0x04c,0x01c,0x103,0x043,0x142,0x013,0x112,0x052,
 0x007,0x106,0x046,0x016,0x181,0x0c1,0x1c0,0x091,0x190,0x0d0,
 0x085,0x184,0x0c4,0x0a8,0x0a2,0x08a,0x02a,0x094
]);
const EAN_LEFT=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const EAN_PARITY=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const inverse=bits=>bits.replace(/[01]/g,c=>c==='0'?'1':'0');
const reverse=s=>s.split('').reverse().join('');
const alternating=widths=>Array.from(widths,(w,i)=>(i%2?'0':'1').repeat(Number(w))).join('');

export function eanCheck(digits){
 let sum=0;for(let i=0;i<12;i++)sum+=Number(digits[i])*(i%2?3:1);return (10-(sum%10))%10;
}
function ean(text){
 if(!/^\d{12,13}$/.test(text))throw Error('EAN-13 needs 12 digits or 13 digits with a valid check digit.');
 const check=eanCheck(text);
 if(text.length===13&&Number(text[12])!==check)throw Error('EAN-13 check digit is incorrect.');
 const encoded=text.slice(0,12)+check,parity=EAN_PARITY[Number(encoded[0])];
 let left='',right='';
 for(let i=0;i<6;i++){
  const bits=EAN_LEFT[Number(encoded[i+1])];left+=parity[i]==='G'?reverse(inverse(bits)):bits;
  right+=inverse(EAN_LEFT[Number(encoded[i+7])]);
 }
 return {encoded,bits:'101'+left+'01010'+right+'101',padLeft:11,padRight:7};
}
function code39(text){
 const encoded=text.toUpperCase();
 if(encoded.includes('*')||[...encoded].some(c=>!C39.includes(c)))throw Error('CODE39 accepts A–Z, 0–9, spaces, and - . $ / + %. The scanner reads uppercase.');
 const bits=Array.from('*'+encoded+'*',c=>{
  const mask=W39[C39.indexOf(c)];
  return alternating(Array.from({length:9},(_,n)=>(mask&(1<<(8-n)))?3:1));
 }).join('0');
 return {encoded,bits,padLeft:10,padRight:10};
}
// A shortest-path plan over Sets B (printable ASCII) and C (digit pairs).
// Transitions always consume input so the plan has no cycles.
export function code128Symbols(text){
 const n=text.length,b=new Array(n+2),c=new Array(n+2);b[n]=c[n]=[];
 const less=(one,two)=>!one?two:!two?one:one.length<=two.length?one:two;
 for(let i=n-1;i>=0;i--){
  const symbol=text.charCodeAt(i)-32,canPair=/^\d{2}$/.test(text.slice(i,i+2));
  const pair=canPair?Number(text.slice(i,i+2)):null;
  const inC=canPair&&c[i+2]?[pair,...c[i+2]]:null;
  b[i]=less([symbol,...b[i+1]],inC?[99,...inC]:null);
  c[i]=less(inC,[100,symbol,...b[i+1]]);
 }
 const startB=[104,...b[0]],startC=/^\d{2}/.test(text)?[105,...c[0]]:null;
 const values=less(startB,startC);
 let sum=values[0];for(let p=1;p<values.length;p++)sum+=p*values[p];
 return [...values,sum%103,106];
}
export function barcodePattern(text,format='CODE128'){
 if(typeof text!=='string'||!text.length||text.length>100||!/^[\x20-\x7e]+$/.test(text))throw Error('Choose up to 100 printable ASCII characters.');
 if(format==='EAN13')return ean(text);
 if(format==='CODE39')return code39(text);
 if(format==='CODE128')return {encoded:text,bits:code128Symbols(text).map(v=>alternating(C128[v])).join(''),padLeft:10,padRight:10};
 throw Error('Unsupported barcode format.');
}
