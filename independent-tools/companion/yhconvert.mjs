#!/usr/bin/env node
// Local CLI, Node 22+, no network calls; optional installed FFmpeg.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,stat,lstat,readdir,mkdtemp,copyFile,rm} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,basename,dirname,extname,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {presets,validatePreset} from '../review/conversion-presets.mjs';
const M=1048576;
const imageExt=new Set(['.jpg','.jpeg','.png','.webp']);
const eligible=p=>imageExt.has(extname(p).toLowerCase())&&!/-converted$/i.test(basename(p,extname(p)));
async function expandInputs(inputs,recursive){
 const found=new Set();let inspected=0;
 async function visit(p,depth){if(++inspected>10000||depth>20)throw Error('Directory traversal exceeds safety limits.');const s=await lstat(p);if(s.isSymbolicLink())return;if(s.isDirectory()){if(!recursive)throw Error('Directory requires --recursive: '+p);for(const name of (await readdir(p)).sort())await visit(join(p,name),depth+1);}else if(s.isFile()&&eligible(p)){found.add(p);if(found.size>100)throw Error('At most 100 input images per invocation.');}else if(depth===0)throw Error('Unsupported input: '+p);}
 for(const p of inputs)await visit(resolve(p),0);if(!found.size)throw Error('No eligible images found.');return [...found];
}
async function regular(p){const s=await stat(p);if(!s.isFile()||!s.size)throw Error('Not a nonempty regular file: '+p);return s;}
async function checksum(p){await regular(p);const hash=createHash('sha256');for await(const b of createReadStream(p))hash.update(b);return {file:p,sha256:hash.digest('hex')};}
function ffmpegAvailable(){const r=spawnSync('ffmpeg',['-version'],{stdio:'ignore',timeout:5000,windowsHide:true});return r.status===0;}
async function convert(p,preset,dir){
 const input=resolve(p),s=await regular(input);if(s.size>20*M||!['.jpg','.jpeg','.png','.webp'].includes(extname(input).toLowerCase()))throw Error('Only JPEG, PNG and WebP inputs up to 20 MB are supported.');
 const header=Buffer.alloc(12);const {open}=await import('node:fs/promises');const f=await open(input,'r');try{await f.read(header,0,12,0);}finally{await f.close();}
 const kind=header[0]===255&&header[1]===216?'jpg':header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':header.subarray(0,4).toString()==='RIFF'&&header.subarray(8,12).toString()==='WEBP'?'webp':null;if(!kind)throw Error('Unsupported input signature.');
 if(!ffmpegAvailable())throw Error('FFmpeg must be installed locally and available on PATH. No download attempted.');
 const target=join(dir||dirname(input),basename(input,extname(input))+'-converted.'+preset.to),work=await mkdtemp(join(tmpdir(),'yhconvert-')),out=join(work,'output.'+preset.to);
 try{const filter="scale=w='min("+preset.maxEdge+",iw)':h='min("+preset.maxEdge+",ih)':force_original_aspect_ratio=decrease";const codec={jpg:'mjpeg',png:'png',webp:'libwebp'}[preset.to];const opts=preset.to==='jpg'?['-q:v',String(Math.round(31-(preset.quality-10)*29/90))]:preset.to==='webp'?['-quality',String(preset.quality)]:[];
 const r=spawnSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-max_pixels','16000000','-i',input,'-map','0:v:0','-frames:v','1','-vf',filter,'-c:v',codec,...opts,'-map_metadata','-1','-fs',String(40*M),out],{timeout:60000,maxBuffer:65536,encoding:'utf8',windowsHide:true});
 if(r.error||r.status!==0)throw Error('Local FFmpeg conversion failed: '+(r.stderr||r.error?.message||'unknown error').slice(0,500));const output=await regular(out);if(output.size>=40*M)throw Error('Output exceeds limit.');await copyFile(out,target,constants.COPYFILE_EXCL);return {input,output:target,bytes:output.size};
 }finally{await rm(work,{recursive:true,force:true});}
}
async function main(args){
 const [command,...rest]=args;
 if(command==='formats'&&!rest.length)return {checksum:['SHA-256'],imageInput:['jpg','png','webp'],imageOutput:['jpg','png','webp'],ffmpegAvailable:ffmpegAvailable()};
 if(command==='presets'&&!rest.length)return presets;
 if(command==='checksum'&&rest.length){const rows=[];for(const p of rest)rows.push(await checksum(resolve(p)));return rows;}
 if(command==='convert'){
  const inputs=[];let preset=null,dir=null,recursive=false;
  for(let i=0;i<rest.length;i++){const v=rest[i];if(v==='--recursive'){if(recursive)throw Error('Duplicate --recursive');recursive=true;}else if(v==='--preset'){if(preset||!rest[i+1])throw Error('Provide one preset JSON path.');const file=resolve(rest[++i]);if((await regular(file)).size>8192)throw Error('Preset exceeds 8 KB.');preset=validatePreset(JSON.parse(await readFile(file,'utf8')));}else if(v==='--output-dir'){if(dir||!rest[i+1])throw Error('Provide one output directory.');dir=resolve(rest[++i]);if(!(await stat(dir)).isDirectory())throw Error('Output directory must exist.');}else if(v==='--'){inputs.push(...rest.slice(i+1));break;}else if(v.startsWith('-'))throw Error('Unknown option: '+v);else inputs.push(v);}
  if(!preset||!inputs.length||inputs.length>100)throw Error('convert requires --preset and 1–100 input files.');const results=[];for(const p of await expandInputs(inputs,recursive)){try{results.push(await convert(p,preset,dir));}catch(err){results.push({input:p,error:err.message});process.exitCode=1;}}return results;
 }
 throw Error('Usage: yhconvert formats | presets | checksum FILE... | convert --preset PRESET.json [--recursive] [--output-dir DIRECTORY] -- FILE_OR_DIRECTORY...');
}
try{console.log(JSON.stringify(await main(process.argv.slice(2)),null,2));}catch(err){console.error(JSON.stringify({error:err.message}));process.exitCode=1;}
