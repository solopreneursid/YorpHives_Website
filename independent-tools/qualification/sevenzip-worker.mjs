import {createVerified7z} from './sevenzip-local.mjs';
self.onmessage=async e=>{try{const r=await createVerified7z(e.data.files);self.postMessage({ok:true,...r},[r.bytes.buffer]);}catch(error){self.postMessage({ok:false,error:String(error.message||error)});}};
