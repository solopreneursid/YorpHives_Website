// First-party text-only DOCX writer. ECMA-376 package with a WordprocessingML body.
import {makeZip} from './zip-write.mjs';
const enc=new TextEncoder();
const MAX_INPUT=2*1048576,MAX_XML=10*1048576;
const CONTENT_TYPES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const RELATIONSHIPS='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
function text(value){
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\uD800-\uDFFF]/u.test(value))throw Error('The input contains a character that cannot be written to a Word document.');
 return value.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
}
export async function writeTextDocx(input){
 if(typeof input!=='string'||input.length>MAX_INPUT)throw Error('Choose plain text no larger than 2 MB.');
 const lines=input.split(/\r\n|[\r\n]/);
 if(lines.length>10000)throw Error('Too many lines. Word export supports up to 10,000.');
 const paragraphs=[];let size=0;
 for(const line of lines){
  const pieces=line.split('\t');
  const run=pieces.map(s=>s?'<w:t xml:space="preserve">'+text(s)+'</w:t>':'').join('<w:tab/>');
  const xml=run?'<w:p><w:r>'+run+'</w:r></w:p>':'<w:p/>';
  size+=xml.length;if(size>MAX_XML)throw Error('Word document XML exceeds 10 MB.');paragraphs.push(xml);
 }
 const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>';
 const footer='<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
 const document=enc.encode(header+paragraphs.join('')+footer);
 if(document.length>MAX_XML)throw Error('Word document XML exceeds 10 MB.');
 const bytes=await makeZip({'[Content_Types].xml':enc.encode(CONTENT_TYPES),'_rels/.rels':enc.encode(RELATIONSHIPS),'word/document.xml':document});
 return new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
