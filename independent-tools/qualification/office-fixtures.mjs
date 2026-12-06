import {mkdir,writeFile} from 'node:fs/promises';
import {Document,Packer,Paragraph} from 'docx';
import {zipSync} from 'fflate';
import {writeTextWorkbook} from '../review/xlsx-writer.mjs';
const target=process.argv[2];if(!target)throw Error('Fixture destination required');
await mkdir(target,{recursive:true});
await writeFile(target+'/fixture.docx',await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('YORPHIVES OFFICE REFERENCE'),new Paragraph('Synthetic conversion test.')] }]})));
await writeFile(target+'/fixture.xlsx',writeTextWorkbook([['YORPHIVES SPREADSHEET REFERENCE'],['Quantity','Price'],['3','7']],zipSync));
