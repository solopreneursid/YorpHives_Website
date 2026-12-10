import test from 'node:test';
import assert from 'node:assert/strict';
import {compareFeeds,run,sample,spec} from './feed-change-auditor.mjs';
import {importTable} from '../engine-studio/reconcile.mjs';

const hdr = ['id','title','description','link','image_link','availability','price','gtin'];
const clean = ['009','Travel mug','Black steel mug','https://example.com/mug','https://example.com/mug.jpg','in_stock','16.00 USD','4006381333931'];
const makeFeed = (rows,{delimiter=',',columns=hdr}={})=>[columns,...rows].map(row=>row.map(raw=>{
 const s=String(raw??'');
 return s.includes(delimiter)||/["\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}).join(delimiter)).join('\r\n')+'\r\n';
const rowWith=(arr,field,value)=>arr.map((v,i)=>i===hdr.indexOf(field)?value:v);

test('sample integrates all six auditable outcomes and produces a usable CSV download',async()=>{
 const output=await run(sample());
 const assertMetric=(key,n)=>assert.equal(new Map(output.metrics).get(key),n);
 assertMetric('New issues',2);
 assertMetric('Resolved issues',1);
 assertMetric('Price fields changed',1);
 assertMetric('Availability fields changed',1);
 assertMetric('Products added',1);
 assertMetric('Products removed',1);
 assertMetric('Ambiguous records',4);
 assert.equal(spec.title,'Google Shopping Feed Change Auditor');
 assert.equal(output.downloads[0].name,'google-feed-change-fix-list.csv');
 const downloaded=importTable(await output.downloads[0].blob.text());
 assert.equal(downloaded.rows.length,13);
 assert.deepEqual(downloaded.headers.slice(0,6),['status','priority','product id','field','earlier record','later record']);
 assert.ok(downloaded.rows.some(({values:v})=>v[0]==='Changed value'&&v[2]==='001'&&v[7]==='29.99 USD'&&v[8]==='31.49 USD'));
});

test('TSV, BOMs and quoted descriptions work; equivalent decimal representations do not count',()=>{
 const product=rowWith(clean,'description','Black steel\r\nmug with "comfort grip"');
 const next=rowWith(product,'price','00016.0 USD');
 const r=compareFeeds('\uFEFF'+makeFeed([product],{delimiter:'\t'}),makeFeed([next]));
 assert.equal(r.counts.changedProducts,0);
 assert.equal(r.rows.length,0);
});

test('ambiguous IDs are never paired; removed products are not counted as fixed issues',()=>{
 const one=rowWith(clean,'title','');
 const other=rowWith(clean,'id','9');
 const repeated=rowWith(other,'price','29.00 EUR');
 const r=compareFeeds(makeFeed([one,other]),makeFeed([other,repeated]));
 assert.equal(r.counts.ambiguousRows,3);
 assert.equal(r.counts.removed,1);
 assert.equal(r.counts.resolvedIssues,0);
 assert.equal(r.counts.changedProducts,0);
 assert.equal(r.rows.filter(e=>e[0]==='Ambiguous ID').length,3);
});

test('prices, local URL checks, supplied GTINs, conditional availability and existing findings',()=>{
 const old=rowWith(clean,'image_link','file:///tmp/should-not-read');
 const next=['009','Travel mug','Black steel mug','ftp://example.com','file:///tmp/should-not-read','backorder','1.234 EUR','4006381333932'];
 const r=compareFeeds(makeFeed([old]),makeFeed([next]),'USD');
 assert.equal(r.counts.existingIssues,1);
 assert.equal(r.counts.newIssues,5);
 assert.equal(r.counts.availabilityChanges,1);
 assert.equal(r.counts.priceChanges,1);
 assert.ok(r.rows.some(x=>x[0]==='New issue'&&x[3]==='gtin'));
 assert.ok(r.rows.some(x=>x[0]==='New issue'&&x[3]==='availability_date'));
 assert.ok(!r.rows.some(x=>x[9].includes('Google has approved')));
});

test('optional sale-price comparison and structured text alternatives are handled',()=>{
 const headers=[...hdr,'sale_price','structured_title','structured_description'];
 const old=[...clean,'14.00 USD','',''];
 const newRow = [clean[0],'','',...clean.slice(3),'16.00 EUR','default:"A short title"','default:"Short description"'];
 const r=compareFeeds(makeFeed([old],{columns:headers}),makeFeed([newRow],{columns:headers}));
 assert.equal(r.counts.priceChanges,1);
 assert.equal(r.counts.newIssues,1);
 assert.equal(r.rows[0][3],'sale_price');
});

test('spreadsheet formula markers are escaped, and malformed files are rejected',async()=>{
 const row=rowWith(clean,'id','=1+1');
 const files={earlier:[new File([makeFeed([])],'before.csv')],later:[new File([makeFeed([row])],'after.csv')]};
 const r=await run({files,values:{currency:'usd'}});
 assert.match(await r.downloads[0].blob.text(),/,'=1\+1,/);
 assert.throws(()=>compareFeeds('sku,title\n1,Product\n',makeFeed([row])),/id column is required/);
 assert.throws(()=>compareFeeds(makeFeed([row]),makeFeed([row]),'US'),/three uppercase letters/);
 await assert.rejects(run({files:{...files,later:[new File([Uint8Array.of(0xff)],'invalid.csv')]},values:{}}),/not valid UTF-8/);
 await assert.rejects(run({files:{...files,later:[]},values:{}}),/Choose the later feed/);
});
