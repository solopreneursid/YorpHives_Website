// Original bounded CSV parser, profiler and safe spreadsheet export.
const delimOptions=[',',';','\t','|'];
const LIMITS={characters:2000000,rows:25001,columns:100,cell:25000,cells:250000};
const fail=(why,row)=>{throw Error(why+' (record '+row+').');};

export function readCsv(source,delimiter,maxRows=LIMITS.rows){
 if(typeof source!=='string'||source.length>LIMITS.characters||!delimOptions.includes(delimiter)||!Number.isInteger(maxRows)||maxRows<1||maxRows>LIMITS.rows)throw Error('CSV exceeds the supported size or delimiter limits.');
 const text=source.charCodeAt(0)===0xfeff?source.slice(1):source;
 const records=[];let row=[],chunks=[],start=0,mode=0,size=0,total=0;
 // mode 0: new cell; 1: unquoted; 2: quoted; 3: closed quote.
 function piece(str){size+=str.length;if(size>LIMITS.cell)fail('A cell exceeds 25,000 characters',records.length+1);chunks.push(str);}
 function field(end){if(mode===1)piece(text.slice(start,end));row.push(chunks.join(''));if(row.length>LIMITS.columns||++total>LIMITS.cells)fail('Table has too many cells',records.length+1);chunks=[];size=0;mode=0;}
 function record(){records.push(row);row=[];if(records.length>LIMITS.rows)throw Error('CSV has more than 25,000 data rows.');}
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='\0')fail('A NUL byte is not valid in this CSV',records.length+1);
  if(mode===2){
   if(c==='"'){
    piece(text.slice(start,i));
    if(text[i+1]==='"'){piece('"');start=i+2;i++;}
    else mode=3;
   }
   continue;
  }
  if(c===delimiter){field(i);continue;}
  if(c==='\n'||c==='\r'){
   field(i);record();
   if(records.length>=maxRows&&maxRows!==LIMITS.rows)return records;
   if(c==='\r'&&text[i+1]==='\n')i++;
   continue;
  }
  if(mode===3)fail('Unexpected character after a closing quote',records.length+1);
  if(mode===0){mode=c==='"'?2:1;start=c==='"'?i+1:i;}
  else if(c==='"')fail('A quote inside an unquoted field is not valid',records.length+1);
 }
 if(mode===2)fail('Unclosed quoted field',records.length+1);
 if(mode>0||row.length){field(text.length);record();}
 return records;
}

export function guessDelimiter(text){
 const valid=delimOptions.flatMap(delimiter=>{
  try{
   const rows=readCsv(text,delimiter,24).filter(row=>row.some(cell=>cell.trim()));
   if(!rows.length||rows[0].length<2)return [];
   const consistency=rows.filter(row=>row.length===rows[0].length).length/rows.length;
   return [{delimiter,score:consistency*100+Math.min(rows[0].length,20)}];
  }catch{return [];}
 });
 return valid.sort((a,b)=>b.score-a.score)[0]?.delimiter||',';
}

const numeric=/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
function kind(value){
 if(/^(?:true|false)$/i.test(value))return 'boolean';
 if(numeric.test(value)&&Number.isFinite(Number(value)))return 'number';
 return 'text';
}
function safeCell(value){
 // Always neutralize leading control chars or formula introducers; allow ordinary signed numbers.
 if(/^[\t\r\n]/.test(value))return "'"+value;
 const stripped=value.replace(/^[\s\u200b\u200c\u200d\ufeff]*/u,'');
 return /^[=+\-@]/.test(stripped)&&!numeric.test(stripped)?"'"+value:value;
}
function encode(value,delimiter){
 const cleaned=safeCell(value);
 return cleaned.includes(delimiter)||/["\r\n]/.test(cleaned)?'"'+cleaned.replaceAll('"','""')+'"':cleaned;
}

export function cleanCsv(source,{delimiter='auto',trim=true,dropDuplicates=true,dropBlank=true}={}){
 if(delimiter==='auto')delimiter=guessDelimiter(source);
 const raw=readCsv(source,delimiter);
 if(!raw.length)throw Error('Choose a CSV with a header row.');
 const header=raw[0].map(x=>trim?x.trim():x);
 if(header.some(h=>!h.trim()))throw Error('Header cells must not be blank.');
 if(new Set(header.map(h=>h.trim().normalize('NFC').toLowerCase())).size!==header.length)throw Error('Column names must be unique.');
 const kept=[],seen=new Set();
 let blankRemoved=0,duplicatesRemoved=0,cellsTrimmed=0;
 for(let i=1;i<raw.length;i++){
  const source=raw[i];
  if(dropBlank&&source.every(x=>!x.trim())){blankRemoved++;continue;}
  if(source.length!==header.length)fail('Expected '+header.length+' columns; found '+source.length,i+1);
  const row=trim?source.map(cell=>{const next=cell.trim();if(next!==cell)cellsTrimmed++;return next;}):source;
  if(dropDuplicates){const key=JSON.stringify(row);if(seen.has(key)){duplicatesRemoved++;continue;}seen.add(key);}
  kept.push(row);
 }
 const columns=header.map((name,i)=>{
  const distinct=new Set(),types={number:0,boolean:0,text:0};let missing=0;
  for(const row of kept){const value=row[i];if(!value.trim()){missing++;continue;}distinct.add(value);types[kind(value.trim())]++;}
  return {name,missing,uniqueNonblank:distinct.size,types};
 });
 const protectedCells=[header,...kept].reduce((n,row)=>n+row.filter(cell=>safeCell(cell)!==cell).length,0);
 const csv='\uFEFF'+[header,...kept].map(row=>row.map(cell=>encode(cell,delimiter)).join(delimiter)).join('\r\n')+'\r\n';
 return {csv,header,rows:kept.slice(0,12),report:{delimiter:delimiter==='\t'?'tab':delimiter,inputRows:raw.length-1,outputRows:kept.length,columnCount:header.length,cellsTrimmed,blankRemoved,duplicatesRemoved,protectedCells,columns}};
}

// Reconciliation uses the same safe CSV escaping when exporting values.
export const encodeCsvField=encode;
