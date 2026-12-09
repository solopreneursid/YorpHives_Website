import {extract7z} from './sevenzip-reader.mjs';
self.onmessage=async e=>{try{const r=await extract7z(e.data.file,p=>self.postMessage({progress:p}));self.postMessage({ok:true,...r},[r.bytes.buffer]);}catch(error){self.postMessage({ok:false,error:String(error.message||error)});}};
