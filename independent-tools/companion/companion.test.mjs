import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,mkdir,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {validatePreset,presets} from '../review/conversion-presets.mjs';
const cli=join(dirname(fileURLToPath(import.meta.url)),'yhconvert.mjs');
const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:20000});
test('portable presets are strict and round trip',()=>{for(const p of presets)assert.deepEqual(validatePreset(JSON.parse(JSON.stringify(p))),p);assert.throws(()=>validatePreset({version:1,name:'bad',to:'exe',quality:90,maxEdge:100}));assert.throws(()=>validatePreset({...presets[0],quality:101}));});
test('checksum and errors',async()=>{const dir=await mkdtemp(join(tmpdir(),'yh-test-'));try{const p=join(dir,'input file.txt');await writeFile(p,'abc');const r=run('checksum',p);assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout)[0].sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');assert.notEqual(run('convert','--invalid').status,0);assert.equal(run('formats').status,0);}finally{await rm(dir,{recursive:true,force:true});}});

test('native image conversion preserves original and refuses overwrite',async t=>{
 const available=spawnSync('ffmpeg',['-version'],{stdio:'ignore'}).status===0;if(!available){if(process.env.REQUIRE_FFMPEG==='1')assert.fail('FFmpeg unavailable');return t.skip('Optional native engine unavailable');}
 const dir=await mkdtemp(join(tmpdir(),'yh-image-'));try{
 const input=join(dir,'image.png'),p=join(dir,'preset.json');const gen=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=red:s=128x96','-frames:v','1','-threads','1',input],{encoding:'utf8',timeout:15000});assert.equal(gen.status,0,gen.stderr);
 const {readFile}=await import('node:fs/promises');const original=await readFile(input);await writeFile(p,JSON.stringify({...presets[1],maxEdge:64}));
 const r=run('convert','--preset',p,'--',input);assert.equal(r.status,0,r.stderr+' '+r.stdout);const output=JSON.parse(r.stdout)[0].output;const bytes=await readFile(output);assert.deepEqual([...bytes.subarray(0,2)],[255,216]);
 assert.deepEqual(await readFile(input),original);const repeat=run('convert','--preset',p,'--',input);assert.notEqual(repeat.status,0);assert.deepEqual(await readFile(output),bytes);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('recursive folder conversion skips generated outputs and unrelated files',async t=>{
 if(spawnSync('ffmpeg',['-version'],{stdio:'ignore'}).status!==0){if(process.env.REQUIRE_FFMPEG==='1')assert.fail('FFmpeg unavailable');return t.skip('Optional native engine unavailable');}
 const dir=await mkdtemp(join(tmpdir(),'yh-recursive-'));try{
 const input=join(dir,'input'),nested=join(input,'nested'),out=join(dir,'out'),preset=join(dir,'preset.json');await mkdir(nested,{recursive:true});await mkdir(out);
 const a=join(input,'a.png');const gen=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=blue:s=64x64','-frames:v','1','-threads','1',a],{encoding:'utf8',timeout:15000});assert.equal(gen.status,0,gen.stderr);
 await copyFile(a,join(nested,'b.png'));await copyFile(a,join(nested,'ignored-converted.png'));await writeFile(join(nested,'notes.txt'),'ignore');await writeFile(preset,JSON.stringify(presets[1]));
 assert.notEqual(run('convert','--preset',preset,'--',input).status,0);
 const r=run('convert','--recursive','--preset',preset,'--output-dir',out,'--',input);assert.equal(r.status,0,r.stderr+' '+r.stdout);const rows=JSON.parse(r.stdout);assert.equal(rows.length,2);assert.deepEqual(rows.map(x=>x.output).sort(),[join(out,'a-converted.jpg'),join(out,'b-converted.jpg')].sort());
 }finally{await rm(dir,{recursive:true,force:true});}
});
