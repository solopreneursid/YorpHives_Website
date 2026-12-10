import {readZipEntry} from './safe-zip.mjs';
// Return a new ZIP with numbered safe basenames; never write extracted paths to disk.
export async function collectArchive(archive,{limit=32*1048576,count=500,each=12*1048576}={}){
 if(!archive?.entries||!Number.isSafeInteger(limit)||limit<1||limit>32*1048576||!Number.isInteger(count)||count<1||count>500||!Number.isSafeInteger(each)||each<1||each>20*1048576)throw Error('Invalid archive batch limits.');
 const selected=[...archive.entries].filter(([name])=>!name.endsWith('/'));if(!selected.length||selected.length>count)throw Error('Select an archive containing 1–500 regular entries.');
 let total=0;for(const [name,e] of selected){if(/[\\:\x00-\x1f\x7f]/.test(name)||name.split('/').some(x=>!x||x==='.'||x==='..'||['__proto__','constructor','prototype'].includes(x)))throw Error('Unsafe archive path.');total+=e.uncompressed;if(total>limit)throw Error('Archive expansion exceeds the batch budget.');}
 const result=Object.create(null);let actual=0;for(const [i,[name]] of selected.entries()){const data=await readZipEntry(archive,name,Math.min(each,limit-actual));actual+=data.length;if(actual>limit)throw Error('Archive expansion exceeds the batch budget.');const safe=name.split('/').at(-1).replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,100).replace(/[. ]+$/,'')||'file';result[String(i+1).padStart(3,'0')+'-'+safe]=data;}
 return {entries:result,total:actual,count:selected.length};
}
