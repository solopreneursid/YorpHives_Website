import {MiB} from './core.mjs';
export async function officeProcess(file,{operation}){
 if(!(file instanceof Blob)||file.size<1||file.size>2*MiB)throw Error('Choose a text or CSV file up to 2 MB.');
 const text=await file.text();const {ExcelJS,Document,Packer,Paragraph}=await import('./assets/office.mjs');
 if(operation==='csv-xlsx'){
  const {Papa}=await import('./assets/data.mjs');const parsed=Papa.parse(text,{skipEmptyLines:true});
  if(parsed.errors.length||parsed.data.length>10000||parsed.data.some(r=>r.length>100))throw Error('Malformed or oversized CSV (max 10,000 rows, 100 columns).');
  const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Data');
  for(const row of parsed.data)sheet.addRow(row.map(v=>String(v)));
  const bytes=await workbook.xlsx.writeBuffer();
  return {blob:new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),filename:'converted.xlsx',inputBytes:file.size};
 }
 if(operation==='text-docx'){
  const lines=text.split(/\r?\n/);if(lines.length>10000)throw Error('Too many lines.');
  const doc=new Document({sections:[{children:lines.map(t=>new Paragraph({text:t}))}]});
  const blob=await Packer.toBlob(doc);return {blob,filename:'converted.docx',inputBytes:file.size};
 }
 throw Error('Unsupported office operation.');
}
