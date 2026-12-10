import {localizedTitles} from './tool-languages.mjs';
import {catalog} from './catalog.mjs';
import {studios} from './engine-studio/specs.mjs';
import {commercial} from './commercial/specs.mjs';
import {growthPages} from './growth-pages.mjs';
export const tools=Object.freeze([...catalog,['converter','File converter','Files','','','Convert supported files in batches.'],['file-workflows','File workflows','Files','','','Archives and checksums.'],['photo-workspace','Photo workspace','Image','','','Crop, rotate, flip, resize and convert images.']].map(([id,title,category,,,description])=>({id,title,category,description,path:'/tools/'+id+'/'})).concat(studios.map(t=>({...t,newStudio:true})),commercial,growthPages.map(({id,title,description})=>({id,title,description,path:'/tools/'+id+'/',category:'Everyday',everyday:true}))));
export const getTool=id=>tools.find(t=>t.id===id);
export const quick=['converter','photo-workspace','images-to-pdf','image-compress','image-convert','csv-cleaner','json-format','sha256'].map(getTool);
const norm=s=>String(s||'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const aliases={'image-compress':'reduce size kb photo','image-convert':'jpg jpeg png webp resize photo','sha256':'checksum hash integrity','converter':'batch file format conversion'};
export function searchTools(q){const words=norm(q).split(' ').filter(Boolean);if(!words.length)return quick;return tools.map(t=>({t,score:words.every(w=>norm([t.id,t.title,t.category,t.description,aliases[t.id],t.keywords,localizedTitles[t.id]?.hi,localizedTitles[t.id]?.es].join(' ')).includes(w))?words.reduce((n,w)=>n+(norm(t.title).includes(w)?4:1),0):0})).filter(x=>x.score).sort((a,b)=>b.score-a.score||a.t.title.localeCompare(b.t.title)).slice(0,18).map(x=>x.t);}
const ops={jpg:['photo-workspace','image-compress','image-convert','image-cropper'],png:['photo-workspace','image-compress','image-convert','image-cropper'],webp:['photo-workspace','image-compress','image-convert','image-cropper'],svg:['svg-to-png'],csv:['csv-json','csv-cleaner','csv-xlsx'],json:['json-format','json-csv'],xlsx:['xlsx-file-to-csv','xlsx-file-to-json'],docx:['docx-content-pdf'],txt:['word-counter','text-docx','case-converter'],zip:['zip-inspect','zip-extractor']};
export function recommendations(rows){
 if(!rows.length||rows.some(r=>!r.format))return [];
 const ids=[],all=predicate=>rows.every(r=>predicate(r.format)),max=1048576,total=rows.reduce((n,r)=>n+(r.bytes||0),0),each=Math.max(...rows.map(r=>r.bytes||0));
 if(all(f=>['jpg','png','webp'].includes(f))&&each<=12*max)ids.push('batch-image-fit');
 if(rows.length===1&&all(f=>f==='pdf'))ids.push('pdf-compress');
 if(rows.length===2&&all(f=>f==='csv')&&each<=2*max)ids.push('csv-reconcile');
 if(rows.length<=8&&all(f=>f==='wav')&&total<=24*max)ids.push('wav-audio');
 if(rows.every(r=>r.convertible))ids.push('converter');
 if(rows.length===1)ids.push(...(ops[rows[0].format]||[]),'file-format-inspector','sha256');
 else{
  if(all(f=>['jpg','png','webp'].includes(f)))ids.push('images-to-pdf','batch-image-converter');
  ids.push('batch-file-renamer','duplicate-file-finder');
 }
 return [...new Set(ids)].filter(id=>{
  if(['batch-image-converter','images-to-pdf'].includes(id))return each<=8*max&&total<=30*max;
  if(['batch-file-renamer','duplicate-file-finder'].includes(id))return each<=12*max&&total<=30*max;
  if(id==='photo-workspace')return rows.length===1&&each<=12*max;
  if(id==='image-cropper')return each<=12*max;
  if(['csv-json','csv-cleaner','csv-xlsx','json-format','json-csv','word-counter','text-docx','case-converter','docx-content-pdf','svg-to-png'].includes(id))return each<=2*max;
  if(['sha256','file-format-inspector','zip-inspect','zip-extractor','xlsx-file-to-csv','xlsx-file-to-json'].includes(id))return each<=8*max;
  return true;
 }).map(getTool).filter(Boolean);
}
export const RECENT='yorphives-recent-tools-v1',ENABLED='yorphives-recent-tools-enabled-v1';
export function readRecent(s){try{const a=JSON.parse(s.getItem(RECENT)||'[]');return Array.isArray(a)?[...new Set(a.filter(getTool))].slice(0,8):[];}catch{return [];}}
export function recordRecent(s,id){try{if(s.getItem(ENABLED)==='1'&&getTool(id))s.setItem(RECENT,JSON.stringify([id,...readRecent(s).filter(x=>x!==id)].slice(0,8)));}catch{}}
