import {editWav} from './pcm-wav.mjs';
self.onmessage=e=>{try{const {inputs,options}=e.data,r=editWav(inputs.map(x=>new Uint8Array(x)),options);self.postMessage({ok:true,...r},[r.bytes.buffer]);}catch(error){self.postMessage({ok:false,error:String(error?.message||error)});}};
