import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {storeZip,makeZip} from './zip-write.mjs';
import {crc32,inspectZip,readZipEntry,readZipText} from './safe-zip.mjs';
import {archiveConvert} from './archive-convert.mjs';
import {writeTextDocx} from './word-write.mjs';
import {writeTextWorkbook} from './xlsx-writer.mjs';
const e=new TextEncoder();
const specimen='YorpHives archive & office validation. Français 東京 😀';
test('ZIP writer has interoperable CRC, stable timestamps, Unicode names and zero-length entries',async()=>{
 const made=storeZip(new Map([['dossier/café.txt',e.encode(specimen)],['empty.txt',new Uint8Array()]]));
 assert.equal(crc32([e.encode('123456789')]),0xcbf43926);assert.equal(made[0],80);assert.equal(made[1],75);
 const z=inspectZip(made);assert.equal(z.entries.size,2);
 assert.equal(z.entries.get('dossier/café.txt').method,0);assert.equal(await readZipText(z,'dossier/café.txt'),specimen);
 assert.equal((await readZipEntry(z,'empty.txt')).length,0);assert.deepEqual(made,storeZip(new Map([['dossier/café.txt',e.encode(specimen)],['empty.txt',new Uint8Array()]])));
});
test('native raw deflate interoperates with the bounded standard reader',async()=>{
 const original=e.encode(specimen.repeat(120));
 const packed=await makeZip({'summary.txt':original}),z=inspectZip(packed);
 assert.equal(z.entries.get('summary.txt').method,8);assert.ok(packed.length<original.length);assert.deepEqual(await readZipEntry(z,'summary.txt'),original);
});
test('writer rejects non-portable names before producing bytes',()=>{
 assert.throws(()=>storeZip({'bad:name.txt':new Uint8Array([1])}),/Unsafe/);
 assert.throws(()=>storeZip(new Map([['Report.txt',new Uint8Array()],['report.txt',new Uint8Array()]])),/collide/);
 assert.throws(()=>storeZip(new Map([['docs',new Uint8Array()],['docs/file.txt',new Uint8Array()]])),/file and folder/);
});
test('ZIP, TAR and compressed TAR round-trip file contents independently',async()=>{
 const original=await makeZip({'folder/notes.txt':e.encode(specimen)});
 const tar=await archiveConvert(new Blob([original]),'zip','tar'),tgz=await archiveConvert(tar.blob,'tar','tgz');
 const back=await archiveConvert(tgz.blob,'tgz','zip'),a=inspectZip(await back.blob.arrayBuffer());
 assert.equal(await readZipText(a,'folder/notes.txt'),specimen);
 if(process.env.OWNED_FORMAT_FIXTURES){const d=process.env.OWNED_FORMAT_FIXTURES;await mkdir(d,{recursive:true});await writeFile(join(d,'roundtrip.zip'),new Uint8Array(await back.blob.arrayBuffer()));await writeFile(join(d,'sample.tgz'),new Uint8Array(await tgz.blob.arrayBuffer()));}
});
test('DOCX exports XML-safe characters, tabs, spaces and blank paragraphs',async()=>{
 const doc=await writeTextDocx(' First & line \t 😀\r\n\r\nSecond <line> 東京');
 const p=inspectZip(await doc.arrayBuffer());
 assert.deepEqual([...p.entries.keys()],['[Content_Types].xml','_rels/.rels','word/document.xml']);
 const xml=await readZipText(p,'word/document.xml');
 assert.match(xml,/xml:space="preserve"> First &amp; line <\/w:t><w:tab\/>/);
 assert.match(xml,/<w:p\/><w:p><w:r><w:t xml:space="preserve">Second &lt;line&gt; 東京/);
 await assert.rejects(()=>writeTextDocx('bad\0text'),/cannot be written/);
 if(process.env.OWNED_FORMAT_FIXTURES){const d=process.env.OWNED_FORMAT_FIXTURES;await mkdir(d,{recursive:true});await writeFile(join(d,'original.docx'),new Uint8Array(await doc.arrayBuffer()));}
});
test('original XLSX writer’s XML goes through the new ZIP writer unchanged',async()=>{
 const bytes=await writeTextWorkbook([['Name','Amount'],['François','00123'],['Formula as text','=1+2']],makeZip);
 const p=inspectZip(bytes);
 const xml=await readZipText(p,'xl/worksheets/sheet1.xml');
 assert.match(xml,/00123/);assert.match(xml,/t="inlineStr"/);assert.doesNotMatch(xml,/<f[ >]/);
 if(process.env.OWNED_FORMAT_FIXTURES){const d=process.env.OWNED_FORMAT_FIXTURES;await mkdir(d,{recursive:true});await writeFile(join(d,'original.xlsx'),bytes);}
});
