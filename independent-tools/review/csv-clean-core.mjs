// Adapted from first-party YorpHives wave2-core.mjs at 2680e59fa93e70fb22c8633413a9970ee258bb87.
const MB=1048576;
export function parseCsv(text,delimiter=','){
 if(![',','\t',';','|','\x1e','\x1f'].includes(delimiter))throw Error('Unsupported CSV delimiter.');
 const source=String(text).replace(/^\uFEFF/,'');
 if(source.length>8*MB)throw Error('CSV text is too large.');
 const rows=[],row=[];let field='',quoted=false,atStart=true,afterQuote=false,cells=0;
 function pushField(){if(row.length>=200||++cells>500000)throw Error('CSV exceeds 200 columns or 500,000 cells.');row.push(field);field='';}
 function pushRow(){if(rows.length>=20000)throw Error('CSV has more than 20,000 rows.');pushField();rows.push([...row]);row.length=0;}
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(quoted){
   if(c==='"'&&source[i+1]==='"'){field+='"';i++;}
   else if(c==='"'){quoted=false;afterQuote=true;}
   else field+=c;
  }else if(c==='"'&&atStart){quoted=true;atStart=false;}
  else if(c===delimiter){pushField();atStart=true;afterQuote=false;}
  else if(c==='\r'||c==='\n'){
   if(c==='\r'&&source[i+1]==='\n')i++;
   pushRow();atStart=true;afterQuote=false;
  }else{
   if(afterQuote&&!/\s/.test(c))throw Error('Invalid characters after a CSV closing quote.');
   if(c==='"'&&!atStart)throw Error('Unexpected quote inside a CSV field.');
   if(!afterQuote)field+=c;
   atStart=false;
  }
 }
 if(quoted)throw Error('CSV has an unclosed quoted value.');
 if(field||row.length||(!source.endsWith('\n')&&!source.endsWith('\r')&&source.length)){pushRow();}
 if(rows.length>20000)throw Error('CSV has more than 20,000 rows.');
 return rows;
}
export const csvCell=value=>{value=String(value);if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value))value="'"+value;return /[",\r\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value;};
export function cleanCsv(text,options={}){
 const rows=parseCsv(text);
 if(!rows.length)throw Error('The CSV file is empty.');
 const trim=options.trim!==false&&options.trim!=='false',dropBlank=options.dropBlank!==false&&options.dropBlank!=='false',dropDuplicates=options.dropDuplicates!==false&&options.dropDuplicates!=='false';
 const cleaned=rows.map(row=>row.map(cell=>trim?cell.trim():cell));
 const blank=row=>row.every(value=>!value);
 const headerIndex=dropBlank?cleaned.findIndex(row=>!blank(row)):0;
 if(headerIndex<0)throw Error('The CSV file has no header or data.');
 const header=cleaned[headerIndex],width=header.length,source=cleaned.slice(headerIndex+1);
 const unique=new Set(),data=[];
 for(const row of source){
  if(dropBlank&&blank(row))continue;
  if(row.length!==width)throw Error('Rows have different column counts. Fix the CSV structure before cleaning.');
  const key=JSON.stringify(row);
  if(dropDuplicates&&unique.has(key))continue;
  unique.add(key);data.push(row);
 }
 const final=[header,...data].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
 return {text:final,removed:cleaned.length-1-data.length,rows:data.length,columns:width};
}

// Original delimiter chooser ignores separators inside quoted fields.
export function detectCsvDelimiter(text){
 const allowed=[',','\t',';','|','\x1e','\x1f'],rows=[];let quoted=false,counts=Object.fromEntries(allowed.map(x=>[x,0]));
 let populated=false;
 for(let i=0;i<Math.min(text.length,131072)&&rows.length<16;i++){
  const c=text[i];
  if(c==='"'){
   if(quoted&&text[i+1]==='"'){i++;continue;}
   quoted=!quoted;populated=true;continue;
  }
  if(quoted)continue;
  if(c==='\n'||c==='\r'){
   if(c==='\r'&&text[i+1]==='\n')i++;
   if(populated)rows.push(counts);
   counts=Object.fromEntries(allowed.map(x=>[x,0]));populated=false;continue;
  }
  if(Object.hasOwn(counts,c)){counts[c]++;populated=true;}
  else if(c.trim())populated=true;
 }
 if(!quoted&&populated)rows.push(counts);
 let choice=',',best=0;
 for(const key of allowed){
  const reference=rows[0]?.[key]||0;if(!reference)continue;
  const matching=rows.filter(r=>r[key]===reference).length;
  const score=matching/rows.length*100+Math.min(reference,24)*.2;
  if(score>best){best=score;choice=key;}
 }
 return choice;
}
