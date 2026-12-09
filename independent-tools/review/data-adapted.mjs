// Adapted from OmniTools (Copyright (c) 2024 Ibrahima Gaye Coulibaly, MIT),
// pinned 9244e02923d99cde143ddd5b8d761d9ed0997da4, json-to-csv/service.ts.
// YorpHives modifications: bound depth/rows/columns, reject ambiguous flattened paths,
// use null-prototype maps, preserve empty containers, and neutralize spreadsheet formulas.
// CyberChef URLDecode and JSONBeautify sortKeys adaptations: Crown Copyright 2016,
// Apache-2.0, pinned d5bf6b50fe9677b04f490c30232d16a15990b6a8.
// YorpHives modifications: strict UTF-8 percent-decoding, no legacy unescape fallback,
// bounded recursion, no HTML rendering, no prototype mutation.
const maxText=2*1048576,maxOutput=20*1048576;
function parse(input){
 if(typeof input!=='string'||input.length>maxText)throw Error('Input exceeds text limit.');
 const data=JSON.parse(input);
 let nodes=0;
 function validate(v,depth){if(++nodes>100000||depth>32)throw Error('JSON exceeds complexity limits.');
  if(typeof v==='number'&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))throw Error('JSON contains a number outside the safe integer range.');
  if(v&&typeof v==='object')for(const x of Object.values(v))validate(x,depth+1);
 }
 validate(data,0);return data;
}
function flattenRecursive(value,prefix='',result=Object.create(null)){
 function put(v){if(prefix.length>2048)throw Error('Flattened JSON column name exceeds 2,048 characters.');if(!prefix)throw Error('Every row must contain an object or array.');if(Object.hasOwn(result,prefix))throw Error('Ambiguous flattened path: '+prefix);if(Object.keys(result).length>=100)throw Error('Too many columns in a row.');result[prefix]=v;}
 if(prefix.length>2048)throw Error('Flattened JSON column name exceeds 2,048 characters.');
 if(value===null){put('');return result;}
 if(typeof value!=='object'){put(String(value));return result;}
 if(Array.isArray(value)){if(!value.length){put('[]');return result;}value.forEach((item,index)=>flattenRecursive(item,prefix?prefix+'['+index+']':'['+index+']',result));return result;}
 const entries=Object.entries(value);if(!entries.length){put('{}');return result;}
 for(const [key,val] of entries){if(!key||/[.\[\]]/.test(key))throw Error('JSON keys containing dots, brackets or empty names require explicit mapping.');flattenRecursive(val,prefix?prefix+'.'+key:key,result);}
 return result;
}
function quoteCell(value){
 // Spreadsheet formula protection changes only risky text; this is explicitly documented.
 if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value))value="'"+value;
 const escaped=value.replace(/"/g,'""');
 return /[",\r\n]/.test(value)?'"'+escaped+'"':value;
}
export function convertJsonToCsv(input){
 const json=parse(input);const source=Array.isArray(json)?json:[json];
 if(!source.length||source.length>10000||source.some(x=>!x||typeof x!=='object'))throw Error('Use an object or 1–10,000 object/array rows.');
 const rows=[],unique=new Set();let expandedKeys=0;for(const item of source){const row=flattenRecursive(item);for(const key of Object.keys(row)){expandedKeys+=key.length;if(expandedKeys>maxOutput)throw Error('Flattened JSON exceeds key budget.');unique.add(key);if(unique.size>100)throw Error('Use 1–100 unique columns.');}rows.push(row);}const headers=[...unique];
 if(!headers.length||headers.length>100)throw Error('Use 1–100 unique columns.');
 let size=0;const lines=[];
 for(const row of [null,...rows]){const line=headers.map(h=>quoteCell(row?row[h]??'':h)).join(',');size+=line.length+2;if(size>maxOutput)throw Error('CSV output exceeds size budget.');lines.push(line);}
 return lines.join('\r\n');
}
function sortKeys(o){if(Array.isArray(o))return o.map(sortKeys);if(o&&typeof o==='object')return Object.keys(o).sort().reduce((a,k)=>{a[k]=sortKeys(o[k]);return a;},Object.create(null));return o;}
export function formatJson(input){return JSON.stringify(sortKeys(parse(input)),null,2)+'\n';}
export function decodeUrl(input,plusIsSpace=true){const data=plusIsSpace?input.replace(/\+/g,'%20'):input;try{return decodeURIComponent(data);}catch{throw Error('Invalid percent encoding or UTF-8.');}}
