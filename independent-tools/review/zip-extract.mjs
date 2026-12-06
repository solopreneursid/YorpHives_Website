import {inspectZip,readZipEntry} from './safe-zip.mjs';
export async function extractEntry(file,name){
 if(!(file instanceof Blob)||file.size>12*1048576)throw Error('Choose ZIP up to 12 MB.');
 const a=inspectZip(await file.arrayBuffer()),e=a.entries.get(name);
 if(!e||name.endsWith('/')||!name||/[\\:\x00-\x1f\x7f]/.test(name)||name.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('Enter an exact safe file path from the ZIP inventory.');
 const data=await readZipEntry(a,name,12*1048576);const base=name.split('/').at(-1);
 if(base.length>180)throw Error('Entry filename too long.');
 return {blob:new Blob([data],{type:'application/octet-stream'}),filename:base,note:'Entry size and CRC verified. Extracted file contents are not executed.'};
}
