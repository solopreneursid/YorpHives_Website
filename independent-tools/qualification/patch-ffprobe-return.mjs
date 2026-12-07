// Internal qualification only; exact-source patch for @ffmpeg/core 0.12.10.
// The upstream JS binding calls _ffprobe but discards its normal integer return.
// The C implementation returns 0 on success or 1 on error without calling exit.
// Preserve the separate abort/exit path; never replace an error with success.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const before='function ffprobe(..._args){const args=[...Module["DEFAULT_ARGS_FFPROBE"],..._args];try{Module["_ffprobe"](args.length,stringsToPtr(args))}';
const after='function ffprobe(..._args){const args=[...Module["DEFAULT_ARGS_FFPROBE"],..._args];try{const status=Module["_ffprobe"](args.length,stringsToPtr(args));if(!Number.isInteger(status))throw Error("Invalid FFprobe return status");Module["ret"]=status}';
export function patch(source){
 if(typeof source!=='string'||source.split(before).length!==2||source.includes(after))throw Error('Unexpected FFprobe wrapper; inspect exact pinned upstream asset before patching.');
 return source.replace(before,after);
}
const sha=value=>createHash('sha256').update(value).digest('hex');
async function main(){
 const [path,report]=process.argv.slice(2);if(!path||!report)throw Error('Usage: patch-ffprobe-return.mjs CORE_JS REPORT_JSON');
 const original=await readFile(path,'utf8'),updated=patch(original);
 await writeFile(path,updated);
 await writeFile(report,JSON.stringify({package:'@ffmpeg/core',version:'0.12.10',scope:'loopback qualification only',upstreamSha256:sha(original),patchedSha256:sha(updated),change:'Preserve normal integer return value of _ffprobe; retain native abort/exit handling.'},null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
