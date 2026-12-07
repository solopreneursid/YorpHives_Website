// Preview-only launch metadata. No public indexing, claims or payment activation.
import {catalog} from './catalog.mjs';
const extras=[['converter','File converter','Files','Convert supported files locally in batches.'],['file-workflows','File workflows','Files','Create ZIP archives, calculate checksums and inspect supported media.'],['pdf-workspace','PDF workspace','PDF','Organize, rotate, duplicate and watermark PDF pages.'],['photo-workspace','Photo workspace','Image','Crop, rotate, flip, resize and convert images.']];
export const launchCandidates=Object.freeze([...catalog.map(([slug,title,category,,,description])=>({slug,title,category,description})),...extras.map(([slug,title,category,description])=>({slug,title,category,description}))].map(x=>Object.freeze({...x,path:'/tools/'+x.slug+'/',indexingApproved:false,related:catalog.filter(t=>t[2]===x.category&&t[0]!==x.slug).slice(0,4).map(t=>'/tools/'+t[0]+'/')})));
export function launchMetadata(){
 const paths=new Set();
 for(const x of launchCandidates){if(!/^[a-z0-9-]+$/.test(x.slug)||paths.has(x.path)||!x.title||!x.description||x.indexingApproved)throw Error('Invalid launch candidate');paths.add(x.path);}
 for(const x of launchCandidates)if(x.related.some(p=>!paths.has(p)))throw Error('Unresolved related tool');
 return {version:1,mode:'preview',indexingApproved:false,canonicalOriginApproved:false,candidates:launchCandidates};
}
