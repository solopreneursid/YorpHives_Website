import {mkdir,writeFile} from 'node:fs/promises';
import {Document,Packer,Paragraph} from 'docx';
import ExcelJS from 'exceljs';
const target=process.argv[2];if(!target)throw Error('Fixture destination required');
await mkdir(target,{recursive:true});
await writeFile(target+'/fixture.docx',await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('YORPHIVES OFFICE REFERENCE'),new Paragraph('Synthetic conversion test.')] }]})));
const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Reference');
sheet.addRow(['YORPHIVES SPREADSHEET REFERENCE']);sheet.addRow(['Quantity','Price']);sheet.addRow([3,7]);
sheet.getColumn(1).width=42;await workbook.xlsx.writeFile(target+'/fixture.xlsx');
