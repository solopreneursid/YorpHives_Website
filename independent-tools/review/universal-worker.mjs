import {convertOne,packResults} from './universal-core.mjs';
self.onmessage=async({data})=>{try{const result=data.kind==='zip'?await packResults(data.entries):await convertOne(data.file,data.from,data.to,data.settings,p=>self.postMessage({progress:p}));self.postMessage({result});}catch(e){self.postMessage({error:String(e?.message||e||'Conversion failed.')});}};
