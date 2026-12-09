import {readXlsx,rowsToCsv,rowsToJson} from './office-reader.mjs';
import {writeTextWorkbook} from './xlsx-writer.mjs';
export async function spreadsheet(files,o){
 if(!files.length||files.length>8||files.some(f=>!(f instanceof Blob)||!f.size||f.size>8*1048576)||files.reduce((n,f)=>n+f.size,0)>24*1048576)throw Error('Choose up to 8 workbooks, 8 MB each and 24 MB total.');
 const sheet=Number(o.sheet||1);if(!Number.isSafeInteger(sheet)||sheet<1||sheet>100)throw Error('Invalid sheet number.');
 const read=async f=>(await readXlsx(await f.arrayBuffer(),sheet)).rows;
 if(o.operation==='spreadsheet-merger'){
  const combined=[];let header,chars=0;
  for(const f of files){const rows=await read(f);if(!rows.length||!rows[0].length)throw Error('Empty workbook.');const next=rows[0].map(String);if(!header){header=next;combined.push(header);}else if(JSON.stringify(header)!==JSON.stringify(next))throw Error('Workbook headers differ.');for(const r of rows.slice(1)){if(r.length>header.length)throw Error('Row exceeds header width.');const line=header.map((_,i)=>String(r[i]??''));chars+=line.reduce((n,v)=>n+v.length,0);if(chars>2000000||(combined.length+1)*header.length>200000)throw Error('Combined workbook content exceeds limits.');combined.push(line);if(combined.length>10000)throw Error('Combined row limit exceeded.');}}
  const {zipSync}=await import('./assets/data.mjs');return {blob:new Blob([writeTextWorkbook(combined,zipSync)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),filename:'merged.xlsx',note:'Cached values merged as text. Original styles and formulas are not retained.'};
 }
 if(files.length!==1)throw Error('Choose one workbook.');
 if(!['xlsx-file-to-csv','xlsx-file-to-json'].includes(o.operation))throw Error('Unknown spreadsheet operation.');const rows=await read(files[0]),csv=o.operation==='xlsx-file-to-csv';const text=csv?rowsToCsv(rows):rowsToJson(rows);if(text.length>10*1048576)throw Error('Export exceeds 10 MB.');
 return {blob:new Blob([text],{type:csv?'text/csv':'application/json'}),filename:csv?'sheet.csv':'sheet.json',note:'Cached values exported; formulas are not recalculated.'};
}
