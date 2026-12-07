import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {patch} from './patch-ffprobe-return.mjs';
const fixture='function ffprobe(..._args){const args=[...Module["DEFAULT_ARGS_FFPROBE"],..._args];try{Module["_ffprobe"](args.length,stringsToPtr(args))}catch(e){if(!e.message.startsWith("Aborted")){throw e}}return Module["ret"]}';
test('binding returns actual success and error values',()=>{
 for(const code of [0,1,-9]){const Module={DEFAULT_ARGS_FFPROBE:['./ffprobe'],ret:-1,_ffprobe:()=>code};const fn=runInNewContext(patch(fixture)+';ffprobe',{Module,stringsToPtr:()=>0});assert.equal(fn('input.wav'),code);}
});
test('native abort status is preserved, unexpected errors fail',()=>{
 const Module={DEFAULT_ARGS_FFPROBE:['./ffprobe'],ret:1,_ffprobe:()=>{throw Error('Aborted(native code called abort())');}};
 const fn=runInNewContext(patch(fixture)+';ffprobe',{Module,stringsToPtr:()=>0});assert.equal(fn(),1);
 Module._ffprobe=()=>undefined;assert.throws(()=>fn(),/Invalid FFprobe return status/);
 Module._ffprobe=()=>{throw Error('unexpected');};assert.throws(()=>fn(),/unexpected/);
});
test('patch fails closed on changed or duplicate upstream source',()=>{assert.throws(()=>patch('unknown'));assert.throws(()=>patch(fixture+fixture));assert.throws(()=>patch(patch(fixture)));});
