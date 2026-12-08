import {calendarDates} from './holiday-calendars.mjs';
// Independently maintained, bounded browser-local utilities. No APIs or third-party code.
const DAY=86400000;
function date(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Use YYYY-MM-DD dates.');const n=Date.parse(s+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error('Invalid calendar date.');return n;}
const str=(v,max=500000)=>{if(typeof v!=='string'||v.length>max)throw Error('Invalid or oversized text.');return v;};
export function businessDays({start,end,holidays='',weekend='sat-sun',boundary='inclusive',calendar='manual'}){
 const a=date(start),b=date(end);if(b<a||b-a>7305*DAY)throw Error('Choose an ordered range of at most 20 years.');
 const days={'sat-sun':[0,6],'fri-sat':[5,6],'sun':[0],'none':[]}[weekend];if(!days||!['inclusive','exclude-start','exclude-end','exclude-both'].includes(boundary))throw Error('Invalid working-week settings.');
 const h=str(holidays,24000).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(h.length>2000)throw Error('Maximum 2,000 holiday entries.');const set=new Set([...h,...calendarDates(calendar,start,end,weekend)].map(date));let work=0,weekends=0,excluded=0,total=0;
 for(let t=a+(boundary==='exclude-start'||boundary==='exclude-both'?DAY:0);t<=b-(boundary==='exclude-end'||boundary==='exclude-both'?DAY:0);t+=DAY){total++;if(days.includes(new Date(t).getUTCDay()))weekends++;else if(set.has(t))excluded++;else work++;}
 return {work,weekends,holidays:excluded,total};
}
const tokenize=s=>s.normalize('NFC').match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu)||[];
export function frequency({text,limit='20',phrase='1',sort='frequency',stop='',caseSensitive=false}){
 const n=Number(limit),p=Number(phrase);if(!Number.isInteger(n)||n<1||n>1000||![1,2,3].includes(p)||!['frequency','alphabetical'].includes(sort))throw Error('Invalid result settings.');
 const normalize=s=>caseSensitive?s:s.toLowerCase();const words=tokenize(normalize(str(text))),ignore=new Set(tokenize(normalize(str(stop,10000))));if(!words.length)throw Error('Enter text with words or numbers.');
 const counts=new Map();let counted=0;for(let i=0;i+p<=words.length;i++){const part=words.slice(i,i+p);if(part.some(w=>ignore.has(w)))continue;const key=part.join(' ');counts.set(key,(counts.get(key)||0)+1);counted++;}
 const rows=[...counts].sort((a,b)=>sort==='frequency'?b[1]-a[1]||a[0].localeCompare(b[0],'en'):a[0].localeCompare(b[0],'en')).slice(0,n);
 return {total:words.length,counted,unique:counts.size,rows};
}
function decimal(s,places,max){s=String(s).trim();if(!/^\d+(?:\.\d+)?$/.test(s)||s.length>32)throw Error('Enter a nonnegative decimal number.');const [a,b='']=s.split('.');if(b.length>places)throw Error('Too many decimal places.');const n=BigInt(a)*10n**BigInt(places)+BigInt(b.padEnd(places,'0')||'0');if(n>max)throw Error('Value exceeds the supported limit.');return n;}
export function reverseTax(total,rates){const gross=decimal(total,2,100000000000000n);const list=str(rates,200).split(/[,\n]/).map(s=>s.trim()).filter(Boolean);if(!list.length||list.length>20)throw Error('Enter 1–20 tax rates.');return list.map(rate=>{const r=decimal(rate,4,10000000n),den=1000000n+r;const base=(gross*1000000n+den/2n)/den;return {rate,base,tax:gross-base,total:gross};});}
export const money=n=>String(n/100n)+'.'+String(n%100n).padStart(2,'0');
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function bounded(v,depth=0){if(depth>64)throw Error('JSON nesting exceeds 64 levels.');if(typeof v==='number'&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))throw Error('JSON contains a non-finite or unsafe integer.');if(v&&typeof v==='object')for(const x of Object.values(v))bounded(x,depth+1);}
export function mergePatch(target,patch,depth=0){if(depth>64)throw Error('JSON nesting exceeds 64 levels.');if(!obj(patch))return patch;const out=Object.assign(Object.create(null),obj(target)?target:{});for(const [k,v] of Object.entries(patch)){if(v===null)delete out[k];else out[k]=mergePatch(out[k],v,depth+1);}return out;}
export function applyPatch(target,patch){const a=JSON.parse(str(target)),b=JSON.parse(str(patch));bounded(a);bounded(b);const result=mergePatch(a,b);return {text:JSON.stringify(result,null,2),before:JSON.stringify(a,null,2),changed:JSON.stringify(a)!==JSON.stringify(result)};}
export function hexConvert({text,mode='encode',separator='space',uppercase=false}){const s=str(text);if(mode==='encode'){if(/(?:[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF])/u.test(s))throw Error('Invalid Unicode surrogate.');const bytes=new TextEncoder().encode(s);const sep={space:' ',none:'',colon:':'}[separator];if(sep===undefined)throw Error('Invalid separator.');const value=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join(sep);return {text:uppercase?value.toUpperCase():value,bytes:bytes.length};}if(mode!=='decode')throw Error('Invalid conversion direction.');const clean=s.trim();if(!clean||!clean.split(/[\s:]+/).every(x=>x.length%2===0&&/^[a-f\d]+$/i.test(x)))throw Error('Enter complete hexadecimal byte pairs.');const bytes=Uint8Array.from(clean.replace(/[\s:]/g,'').match(/../g),v=>parseInt(v,16));return {text:new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes),bytes:bytes.length};}
export function frequencyCsv(rows){return 'word_or_phrase,count\r\n'+rows.map(([w,n])=>'"'+(/^[=+\-@\t\r]/.test(w)?"'":'')+w.replaceAll('"','""')+'",'+n).join('\r\n')+'\r\n';}
