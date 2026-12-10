// Independent acceptance fixtures; not packaged in the Free Tools runtime.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {run} from './feed-change-auditor.mjs';

// Policy sources: Google Merchant Center Help:
// https://support.google.com/merchants/answer/6324461 (GTIN lengths/check digit)
// https://support.google.com/merchants/answer/6324448 (availability)
// https://support.google.com/merchants/answer/6324470 (availability dates)
// https://support.google.com/merchants/answer/6324371 (ISO 4217 price)
// https://support.google.com/merchants/answer/6324471 (sale must be lower)
const FIELDS=['id','title','description','link','image_link','availability','availability_date','price','sale_price','gtin'];
const product=(id,delta={})=>({
 id,title:'Copper mat, "small"',description:'Small mat',link:'https://products.example/mat',
 image_link:'https://products.example/mat.png',availability:'in_stock',availability_date:'',
 price:'12.95 USD',sale_price:'',gtin:'',...delta
});
function encode(points,{columns=FIELDS,separator=','}={}){
 const val=(x)=>{const s=String(x??'');return s.includes(separator)||/["\r\n]/.test(s)
  ?'"'+s.replaceAll('"','""')+'"':s;};
 return [columns.join(separator),...points.map(p=>columns.map(k=>val(p[k])).join(separator))].join('\r\n')+'\r\n';
}
const file=(text,name='feed.csv')=>new File([text],name,{type:'text/csv'});
const get=(report,key)=>new Map(report.metrics).get(key);
const is=(rows,status,id,field)=>rows.filter(r=>r.Status===status&&r['Product ID']===id&&r.Field===field);
async function execute(earlier,later,{currency='',earlierEncoding,laterEncoding}={}){
 const a=file(encode(earlier,earlierEncoding),'data-before.csv');
 const b=file(encode(later,laterEncoding),'data-after.tsv');
 const result=await run({files:{earlier:[a],later:[b]},values:{currency}});
 assert.equal(result.downloads.length,1);
 assert.equal(result.downloads[0].name,'google-feed-change-fix-list.csv');
 // Use Python's independent CSV decoder, not the app's writer or reader.
 const report=JSON.parse(execFileSync('python3',['-c',
   'import csv, io, json, sys; print(json.dumps(list(csv.DictReader(io.StringIO(sys.stdin.buffer.read().decode("utf-8-sig"), newline="")))))'],
   {input:Buffer.from(await result.downloads[0].blob.arrayBuffer()),encoding:'utf-8'}));
 return [result,report];
}

test('feed accuracy: valid 8-, 12-, 13-, and 14-digit GTINs are not falsely flagged',async()=>{
 // Hand-checked reference values with check digits 4, 2, 6 and 7 respectively.
 const a=[
  product('gtin8',{gtin:'96385074'}),
  product('gtin12',{gtin:'036000291452'}),
  product('gtin13',{gtin:'3234567890126'}),
  product('gtin14',{gtin:'10012345000017'})
 ];
 const [data,rows]=await execute(a,a);
 assert.equal(get(data,'New issues'),0);
 assert.equal(get(data,'Existing issues'),0);
 assert.equal(rows.length,0);
});

test('feed accuracy: GTIN checksum, length, letters, and list entries are audited independently',async()=>{
 const a=[product('checksum',{gtin:'036000291452'}),product('length'),product('letters'),product('list')];
 const b=[
  product('checksum',{gtin:'036000291453'}),
  product('length',{gtin:'123456789'}),
  product('letters',{gtin:'9638507x'}),
  product('list',{gtin:'3234567890126,96385075'})
 ];
 const [data,rows]=await execute(a,b);
 assert.equal(get(data,'New issues'),4);
 assert.equal(get(data,'Products with tracked changes'),4);
 assert.deepEqual(rows.filter(r=>r.Status==='New issue').map(r=>[r['Product ID'],r.Field,r['Later value']]),[
  ['checksum','gtin','036000291453'],['length','gtin','123456789'],['letters','gtin','9638507x'],['list','gtin','3234567890126,96385075']
 ]);
});

test('feed accuracy: 80 synthetic GTIN check-digit mutations are all detected',async()=>{
 let s=0x12753a91;
 const digit=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return String(s%10);};
 function complete(len){
  let payload='36';while(payload.length<len-1)payload+=digit();
  // Independent oracle: align payload at the right of canonical 13-digit body,
  // then apply left-indexed weights known for the GTIN-14 body.
  const canonical=payload.padStart(13,'0');
  const total=[...canonical].reduce((p,d,i)=>p+Number(d)*(i%2===0?3:1),0);
  return payload+String((10000-total)%10);
 }
 const clean=[], changed=[];
 for(const len of [8,12,13,14]){
  for(let i=0;i<20;i++){
   const id=len+'-'+i, gtin=complete(len);
   clean.push(product(id,{gtin}));
   changed.push(product(id,{gtin:gtin.slice(0,-1)+String((Number(gtin.at(-1))+1)%10)}));
  }
 }
 const [data,rows]=await execute(clean,changed);
 assert.equal(get(data,'New issues'),80);
 assert.equal(get(data,'Existing issues'),0);
 assert.equal(get(data,'Products with tracked changes'),80);
 assert.equal(rows.filter(r=>r.Status==='New issue'&&r.Field==='gtin').length,80);
});

test('feed accuracy: preorder and backorder require dates; ISO time zones and implied UTC date work',async()=>{
 const iso=product('iso',{availability:'preorder',availability_date:'2027-01-19T08:15-0800'});
 const dateOnly=product('dateOnly',{availability:'backorder',availability_date:'2027-01-24'});
 const a=[product('pre'),product('back'),product('unsupported'),iso,dateOnly];
 const b=[product('pre',{availability:'preorder'}),product('back',{availability:'backorder'}),
  product('unsupported',{availability:'soon'}),iso,dateOnly];
 const [data,rows]=await execute(a,b);
 assert.equal(get(data,'New issues'),3);
 assert.equal(get(data,'Availability fields changed'),3);
 assert.deepEqual(rows.filter(r=>r.Status==='New issue').map(r=>[r['Product ID'],r.Field]),[
  ['pre','availability_date'],['back','availability_date'],['unsupported','availability']
 ]);
 assert.equal(is(rows,'Existing issue','dateOnly','availability_date').length,0);
});

test('feed accuracy: nonblank malformed availability dates do not pass',async()=>{
 const a=[product('bad-text'),product('impossible-day'),product('bad-time'),product('time-zone')];
 const b=[
  product('bad-text',{availability:'preorder',availability_date:'not-a-date'}),
  product('impossible-day',{availability:'backorder',availability_date:'2027-02-30T13:00Z'}),
  product('bad-time',{availability:'preorder',availability_date:'2027-01-19T25:00Z'}),
  product('time-zone',{availability:'backorder',availability_date:'2027-01-19T12:00-9500'})
 ];
 const [data,rows]=await execute(a,b);
 assert.equal(get(data,'New issues'),4);
 for(const x of b)assert.equal(is(rows,'New issue',x.id,'availability_date').length,1);
});

test('feed accuracy: numeric price equivalence, real currency change, exact decimal sale comparison',async()=>{
 const a=[
  product('format',{price:'009.00 USD',sale_price:'07.00 USD'}),
  product('currency',{price:'10.00 USD'}),
  product('same',{price:'12.95 USD',sale_price:'12.94 USD'}),
  product('higher',{price:'9.50 USD',sale_price:'8.99 USD'}),
  product('other',{price:'20.00 USD',sale_price:'15.00 USD'})
 ];
 const b=[
  product('format',{price:'9.0 USD',sale_price:'7.00 USD'}),
  product('currency',{price:'10.00 EUR'}),
  product('same',{price:'12.95 USD',sale_price:'12.95 USD'}),
  product('higher',{price:'9.50 USD',sale_price:'10.02 USD'}),
  product('other',{price:'20.00 USD',sale_price:'15.00 GBP'})
 ];
 const [data,rows]=await execute(a,b,{currency:'USD'});
 assert.equal(get(data,'Products with tracked changes'),4);
 assert.equal(get(data,'Price fields changed'),4);
 assert.equal(get(data,'New issues'),5);
 assert.equal(rows.some(r=>r['Product ID']==='format'),false);
 assert.equal(is(rows,'New issue','currency','price')[0].Priority,'Review');
 assert.equal(is(rows,'New issue','same','sale_price')[0].Priority,'Needs fix');
 assert.equal(is(rows,'New issue','higher','sale_price')[0].Priority,'Needs fix');
 assert.deepEqual(is(rows,'New issue','other','sale_price').map(r=>r.Priority),['Review','Needs fix']);
});

test('feed accuracy: a fabricated currency is not a valid ISO 4217 price, even without a market preset',async()=>{
 const a=[product('fake'),product('real',{price:'1100 JPY'}),product('fake-sale')];
 const b=[product('fake',{price:'10 ZZZ'}),product('real',{price:'1100 JPY'}),product('fake-sale',{price:'12 XYZ',sale_price:'8 XYZ'})];
 const [data,rows]=await execute(a,b);
 assert.equal(get(data,'New issues'),3);
 assert.equal(is(rows,'New issue','fake','price').length,1);
 assert.equal(is(rows,'New issue','fake-sale','price').length,1);
 assert.equal(is(rows,'New issue','fake-sale','sale_price').length,1);
 assert.equal(rows.some(r=>r['Product ID']==='real'),false);
});

test('feed accuracy: cross-delimiter input gives correct added/removed/fixed/new/persisting counts',async()=>{
 const a=[
  product(' 001 ',{title:'',description:'Prior product'}),
  product('persist',{description:''}),
  product('removed',{price:'oops'}),
  product('quoted',{link:'https://products.example/old-link',title:'Mat, "Blue"\nSecond line'})
 ];
 const b=[
  product('001',{title:'New\ttitle'}),
  product('persist',{description:''}),
  product('added',{price:'9,20 USD'}),
  product('quoted',{link:'https://products.example/a,b',title:'Mat, "Blue"\nSecond line',image_link:''})
 ];
 const [data,rows]=await execute(a,b,{laterEncoding:{separator:'\t'}});
 assert.deepEqual([
  get(data,'New issues'),get(data,'Resolved issues'),get(data,'Existing issues'),
  get(data,'Products added'),get(data,'Products removed'),get(data,'Products with tracked changes')
 ],[2,1,1,1,1,1]);
 const repaired=is(rows,'Resolved issue','001','title')[0];
 assert.equal(repaired['Later value'],'New\ttitle');
 assert.equal(repaired['Earlier record'],'2');
 assert.equal(repaired['Later record'],'2');
 assert.equal(is(rows,'Changed value','quoted','link')[0]['Later value'],'https://products.example/a,b');
 assert.equal(is(rows,'Changed value','quoted','link')[0]['Later record'],'5');
 assert.equal(is(rows,'Resolved issue','removed','price').length,0);
 assert.equal(is(rows,'New issue','added','price')[0]['Later value'],'9,20 USD');
});

test('feed accuracy: duplicate IDs, blank IDs, and leading zeros do not fabricate matches',async()=>{
 const a=[product('dup'),product('dup',{price:'13 USD'}),product('0001'),product('Case'),product('')];
 const b=[product('dup',{price:'20 USD'}),product('1'),product('case'),product('')];
 const [data,rows]=await execute(a,b);
 assert.equal(get(data,'Ambiguous records'),5);
 assert.equal(get(data,'Products with tracked changes'),0);
 assert.deepEqual(rows.filter(r=>r.Status==='Removed product').map(r=>r['Product ID']),['0001','Case']);
 assert.deepEqual(rows.filter(r=>r.Status==='Added product').map(r=>r['Product ID']),['1','case']);
 assert.equal(is(rows,'Ambiguous ID','dup','id').length,3);
});

test('feed accuracy: optional field added to one export does not invent price history; CSV remains spreadsheet-safe',async()=>{
 const a=[product('=1+2')],b=[product('=1+2',{sale_price:'bogus,sale'})];
 const [data,rows]=await execute(a,b,{earlierEncoding:{columns:FIELDS.filter(x=>x!=='sale_price')}});
 assert.equal(get(data,'Products with tracked changes'),0);
 assert.equal(get(data,'Price fields changed'),0);
 assert.equal(get(data,'New issues'),1);
 assert.equal(rows[0]['Product ID'],"'=1+2");
 assert.equal(rows[0]['Later value'],'bogus,sale');
});

test('feed accuracy: invalid UTF-8 and repeated headers fail, without a report',async()=>{
 const ok=file(encode([product('check')]));
 const bad=new File([new Uint8Array([0x69,0xc0,0xaf])],'invalid.csv');
 await assert.rejects(run({files:{earlier:[bad],later:[ok]}}),/earlier feed is not valid UTF-8/);
 const headers=file('id,id,title\r\n5,6,X\r\n');
 await assert.rejects(run({files:{earlier:[ok],later:[headers]}}),/Later feed: Column names must be unique/);
});
