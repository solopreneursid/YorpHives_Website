import {validBatch} from './universal-core.mjs';
import {relativeReviewPath} from './review-paths.mjs';
export function sendFiles(path,files,status){
 validBatch(files);if(!/^(?:\/tools\/[a-z0-9-]+|\/engine-studio\/(?:batch-image-fit|csv-reconcile|wav-audio|pdf-compress))\/$/.test(relativeReviewPath(path)??''))throw Error('Invalid destination.');
 const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 const child=window.open(path+'#yh-transfer='+token,'_blank');if(!child)throw Error('New tab blocked. Open the tool directly or allow popups.');
 let sent=false,finished=false;const finish=m=>{if(finished)return;finished=true;clearTimeout(timer);window.removeEventListener('message',receive);status(m);};
 function receive(e){if(e.origin!==location.origin||e.source!==child||e.data?.token!==token)return;
 if(e.data.type==='yh-ready'&&!sent){sent=true;try{child.postMessage({type:'yh-files',token,files},location.origin);}catch{finish('File transfer failed. Select files directly in the tool.');}}
 else if(sent&&e.data.type==='yh-accepted')finish('Files opened in the new tab. Nothing uploaded.');
 else if(sent&&e.data.type==='yh-rejected')finish('Tool rejected selection. Choose files again in the tool.');}
 const timer=setTimeout(()=>finish('Transfer timed out. Select files directly in the tool.'),15000);window.addEventListener('message',receive);status('Opening files in a new tab…');
}
export function receiveFiles(accept){
 const token=location.hash.slice(13),parent=window.opener;if(!location.hash.startsWith('#yh-transfer=')||!/^[0-9a-f]{32}$/.test(token)||!parent)return;
 history.replaceState(history.state,'',location.pathname+location.search);
 const finish=()=>{clearTimeout(timer);window.removeEventListener('message',receive);try{window.opener=null;}catch{}};
 async function receive(e){if(e.origin!==location.origin||e.source!==parent||e.data?.token!==token||e.data.type!=='yh-files')return;window.removeEventListener('message',receive);clearTimeout(timer);
 try{const files=e.data.files;validBatch(files);if(!files.every(f=>f instanceof File))throw Error('Invalid transfer');if(await accept(files)===false)throw Error('Tool rejected transfer');parent.postMessage({type:'yh-accepted',token},location.origin);}catch{try{parent.postMessage({type:'yh-rejected',token},location.origin);}catch{}}finally{finish();}}
 const timer=setTimeout(finish,15000);window.addEventListener('message',receive);parent.postMessage({type:'yh-ready',token},location.origin);
}
