// Original YorpHives JSON/text conversion. No adapter, package or network calls.
const inputLimit=2*1048576, outputLimit=20*1048576;
function checkedJson(text){
 if(typeof text!=='string'||text.length>inputLimit)throw Error('Input exceeds text limit.');
 const root=JSON.parse(text),stack=[[root,0]];
 let count=0;
 while(stack.length){
  const [value,depth]=stack.pop();
  if(++count>100000||depth>32||stack.length>100000)throw Error('JSON exceeds complexity limits.');
  if(typeof value==='number'&&(!Number.isFinite(value)||(Number.isInteger(value)&&!Number.isSafeInteger(value))))throw Error('JSON contains a number outside the safe integer range.');
  if(value!==null&&typeof value==='object'){
   for(const child of Object.values(value)){
    if(stack.length>=100000)throw Error('JSON exceeds complexity limits.');
    stack.push([child,depth+1]);
   }
  }
 }
 return root;
}

function projectRow(item){
 const fields=new Map(),todo=[{path:'',value:item}];
 while(todo.length){
  const {path,value}=todo.pop();
  if(path.length>2048)throw Error('Flattened JSON column name exceeds 2,048 characters.');
  if(value!==null&&typeof value==='object'){
   if(Array.isArray(value)&&value.length){
    for(let i=value.length-1;i>=0;i--)todo.push({path:path+'['+i+']',value:value[i]});
    continue;
   }
   const keys=Object.keys(value);
   if(keys.length){
    for(let i=keys.length-1;i>=0;i--){
     const key=keys[i];
     if(!key||/[.\[\]]/.test(key))throw Error('JSON keys containing dots, brackets or empty names require explicit mapping.');
     todo.push({path:path?path+'.'+key:key,value:value[key]});
    }
    continue;
   }
  }
  if(!path)continue;
  if(fields.has(path)||fields.size>=100)throw Error('Flattened JSON has ambiguous or too many columns.');
  fields.set(path,value===null?'':typeof value==='object'?(Array.isArray(value)?'[]':'{}'):String(value));
 }
 return fields;
}

function quote(value){
 if(/^[\s\u200b-\u200d\ufeff]*[=+\-@]|^[\t\r\n]/u.test(value))value="'"+value;
 return /[,\r\n"]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;
}
export function convertJsonToCsv(input){
 const root=checkedJson(input),items=Array.isArray(root)?root:[root],columns=new Set();let keysBudget=0;
 if(!items.length||items.length>10000||items.some(v=>v===null||typeof v!=='object'))throw Error('Use an object or 1–10,000 object/array rows.');
 const rows=items.map(item=>{
  const row=projectRow(item);
  for(const key of row.keys()){keysBudget+=key.length;columns.add(key);if(columns.size>100||keysBudget>outputLimit)throw Error('Flattened JSON exceeds the column or key budget.');}
  return row;
 });
 if(!columns.size)throw Error('No populated columns found.');
 const names=[...columns],lines=[names.map(quote).join(',')];let size=lines[0].length;
 for(const row of rows){
  const line=names.map(name=>quote(row.get(name)??'')).join(',');
  size+=line.length+2;if(size>outputLimit)throw Error('CSV output exceeds size budget.');lines.push(line);
 }
 return lines.join('\r\n');
}
function indent(level){return '  '.repeat(level);}
function pretty(value,level=0){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 const array=Array.isArray(value),keys=Object.keys(value);
 if(!keys.length)return array?'[]':'{}';
 if(!array)keys.sort();
 const lines=keys.map(key=>indent(level+1)+(array?'':JSON.stringify(key)+': ')+pretty(value[key],level+1));
 return (array?'[':'{')+'\n'+lines.join(',\n')+'\n'+indent(level)+(array?']':'}');
}
export function formatJson(input){const formatted=pretty(checkedJson(input));if(formatted.length>outputLimit)throw Error('Formatted JSON exceeds size budget.');return formatted+'\n';}
export function decodeUrl(input,plusIsSpace=true){
 if(typeof input!=='string'||input.length>inputLimit)throw Error('Input exceeds text limit.');
 try{return decodeURIComponent(plusIsSpace?input.split('+').join(' '):input);}catch{throw Error('Invalid percent encoding or UTF-8.');}
}
