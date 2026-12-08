// Internal only. Create archives from sanitized, explicitly selected files; verify only self-created archives.
// Arbitrary archive extraction is NOT supported by this candidate.
const limit=8*1048576;
export async function createVerified7z(files){
 if(!Array.isArray(files)||!files.length||files.length>12||files.some(f=>!(f instanceof Blob)||!f.size||f.size>limit)||files.reduce((s,f)=>s+f.size,0)>limit)throw Error('Select 1–12 nonempty files, up to 8 MB combined.');
 const {default:SevenZip}=await import('./sevenzip-assets/7zz.es6.js');const init=()=>SevenZip({noInitialRun:true,locateFile:p=>new URL('./sevenzip-assets/'+p,import.meta.url).href,print:()=>{},printErr:()=>{}});
 const names=files.map((f,i)=>String(i+1).padStart(2,'0')+'-'+(String(f.name||'file').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,100)||'file'));
 const src=[];for(const f of files)src.push(new Uint8Array(await f.arrayBuffer()));
 const call=(z,args)=>{try{const code=z.callMain(args);if(typeof code==='number'&&code!==0)throw Error('7z operation failed: '+code);}catch(e){if(e?.status!==0)throw e;}};
 const z=await init();for(let i=0;i<names.length;i++)z.FS.writeFile('/'+names[i],src[i]);call(z,['a','-t7z','-mx=1','-mmt=1','-y','/output.7z',...names]);
 const data=new Uint8Array(z.FS.readFile('/output.7z'));if(data.length<32||data.length>limit+1048576||![55,122,188,175,39,28].every((v,i)=>data[i]===v))throw Error('Invalid archive output.');
 const check=await init();check.FS.writeFile('/verify.7z',data);check.FS.mkdir('/verified');call(check,['x','-t7z','-y','-o/verified','/verify.7z',...names]);for(let i=0;i<names.length;i++){const got=check.FS.readFile('/verified/'+names[i]);if(got.length!==src[i].length||!got.every((v,j)=>v===src[i][j]))throw Error('7z round-trip mismatch.');}return {bytes:data,names};
}
