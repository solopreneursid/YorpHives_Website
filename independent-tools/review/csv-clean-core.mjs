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
 const header=cleaned.shift();const width=header.length;
 if(cleaned.some(row=>row.length!==width))throw Error('Rows have different column counts. Fix the CSV structure before cleaning.');
 const unique=new Set(),data=[];
 for(const row of cleaned){
  if(dropBlank&&row.every(x=>!x))continue;
  const key=JSON.stringify(row);
  if(dropDuplicates&&unique.has(key))continue;
  unique.add(key);data.push(row);
 }
 const final=[header,...data].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
 return {text:final,removed:cleaned.length-data.length,rows:data.length,columns:width};
}
