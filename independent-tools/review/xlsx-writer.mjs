// Original bounded OOXML writer: text-only cells, no formulas, macros or external relationships.
const esc=s=>{s=String(s);if(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\uD800-\uDFFF]/u.test(s))throw Error('Workbook contains invalid XML characters.');return s.replace(/[&<>"'\r]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;','\r':'&#13;'}[c]));};
const xml=s=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s;
function col(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
export function writeTextWorkbook(rows,zipSync){
 if(!Array.isArray(rows)||!rows.length||rows.length>10000||rows.some(r=>!Array.isArray(r)||r.length>100))throw Error('Use 1–10,000 rows and at most 100 columns.');
 let total=0,cells=0,xmlBytes=0;const encoder=new TextEncoder(),parts=[];
 function append(s){xmlBytes+=encoder.encode(s).byteLength;if(xmlBytes>11000000)throw Error('Workbook XML exceeds supported readback limit.');parts.push(s);}
 for(const [i,r] of rows.entries()){append('<row r="'+(i+1)+'">');for(const [j,v] of r.entries()){const s=String(v);total+=s.length;if(++cells>200000||s.length>32767||total>2000000)throw Error('Workbook content exceeds limits.');append('<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(s)+'</t></is></c>');}append('</row>');}const data=parts.join('');
 const files={
  '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
  '_rels/.rels':xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
  'xl/workbook.xml':xml('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels':xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
  'xl/worksheets/sheet1.xml':xml('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+data+'</sheetData></worksheet>')
 };
 return zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,new TextEncoder().encode(v)])),{level:6});
}
