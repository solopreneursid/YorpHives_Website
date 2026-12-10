// Original tabular reconciliation. Preserve input fields; never pair duplicate/blank keys.
import {readCsv,guessDelimiter,encodeCsvField} from './csv-engine.mjs';

export function importTable(source,separator='auto'){
 const delimiter=separator==='auto'?guessDelimiter(source):separator;
 const raw=readCsv(source,delimiter);
 if(!raw.length)throw Error('The file must start with a header row.');
 const labels=raw[0].map(x=>x.trim());
 const headers=labels.map(x=>x.normalize('NFC').toLowerCase());
 if(headers.some(k=>!k||k.length>180)||new Set(headers).size!==headers.length)throw Error('Column names must be unique and nonblank, at most 180 characters.');
 const rows=[];
 for(let i=1;i<raw.length;i++){
  const values=raw[i];
  if(values.every(c=>c===''))continue;
  if(values.length!==headers.length)throw Error('Record '+(i+1)+' does not match the header width.');
  rows.push({record:i+1,values});
 }
 return {headers,labels,rows,delimiter};
}
export function sharedKeys(before,after){
 return before.headers.flatMap((id,index)=>after.headers.includes(id)?[{id,label:before.labels[index]}]:[]);
}
const encode=new TextEncoder();
export function spreadsheet(head,rows,limit=10*1024*1024){
 const parts=['\uFEFF'];let size=3;
 for(const row of [head,...rows]){
  const line=row.map(x=>encodeCsvField(String(x),',')).join(',')+'\r\n';
  size+=encode.encode(line).length;if(size>limit)throw Error('A report exceeds the export limit. Compare fewer rows.');
  parts.push(line);
 }
 return parts.join('');
}
function group(table,key,trim,side){
 const i=table.headers.indexOf(key),by=new Map(),blank=[];
 for(const row of table.rows){
  let value=row.values[i];if(trim)value=value.trim();
  if(!value.trim()){blank.push([side,row.record,value,'Blank key']);continue;}
  const list=by.get(value);if(list)list.push(row);else by.set(value,[row]);
 }
 return {by,blank};
}
export function reconcile(before,after,{key,trim=true}={}){
 if(typeof trim!=='boolean'||!before.headers.includes(key)||!after.headers.includes(key))throw Error('Choose a column that exists in both files.');
 const l=group(before,key,trim,'Earlier'),r=group(after,key,trim,'Later');
 const labels=new Map(before.headers.map((k,i)=>[k,before.labels[i]]));
 const columns=before.headers.flatMap((k,i)=>after.headers.includes(k)&&k!==key?[{id:k,label:before.labels[i],left:i,right:after.headers.indexOf(k)}]:[]);
 const conflicts=[...l.blank,...r.blank],added=[],removed=[],changes=[];
 let changed=0,unchanged=0,duplicateKeys=0;
 for(const id of new Set([...l.by.keys(),...r.by.keys()])){
  const left=l.by.get(id)||[],right=r.by.get(id)||[];
  if(left.length>1||right.length>1){
   duplicateKeys++;
   for(const row of left)conflicts.push(['Earlier',row.record,id,'Duplicate key in one or both files']);
   for(const row of right)conflicts.push(['Later',row.record,id,'Duplicate key in one or both files']);
   continue;
  }
  if(!left.length){added.push(right[0].values);continue;}
  if(!right.length){removed.push(left[0].values);continue;}
  let dirty=false;
  for(const col of columns){
   const a=left[0].values[col.left],b=right[0].values[col.right];
   if(a===b)continue;
   if(changes.length>=100000)throw Error('Over 100,000 individual cell changes. Compare smaller files.');
   changes.push([id,col.label,a,b]);dirty=true;
  }
  if(dirty)changed++;else unchanged++;
 }
 return {added,removed,changes,conflicts,summary:{
  key:labels.get(key),trimKeySpaces:trim,earlierRows:before.rows.length,laterRows:after.rows.length,
  added:added.length,removed:removed.length,changed,unchanged,changedCells:changes.length,conflictRows:conflicts.length,duplicateKeys,
  addedColumns:after.labels.filter((_,i)=>!before.headers.includes(after.headers[i])),
  removedColumns:before.labels.filter((_,i)=>!after.headers.includes(before.headers[i])),
  note:'Cell comparisons use shared, non-key columns only. Earlier and later duplicate groups are never matched.'
 }};
}
