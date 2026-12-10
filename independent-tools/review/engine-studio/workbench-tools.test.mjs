import test from 'node:test';
import assert from 'node:assert/strict';
import {importTable,sharedKeys,reconcile,spreadsheet} from './reconcile.mjs';
import {mixWav} from './audio-studio.mjs';
import {parseWav} from '../pcm-wav.mjs';
function pcm({rate=8000,frames=8000,channels=1,sample=1000}={}){
 const b=new Uint8Array(44+frames*channels*2),d=new DataView(b.buffer);
 for(const [p,s] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])b.set(new TextEncoder().encode(s),p);
 d.setUint32(4,b.length-8,true);d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);
 d.setUint32(24,rate,true);d.setUint32(28,rate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);d.setUint32(40,b.length-44,true);
 for(let i=44;i<b.length;i+=2)d.setInt16(i,sample,true);
 return b;
}
test('reconcile exactly matches IDs and excludes both sides of ambiguous IDs',()=>{
 const old=importTable('ID,Name,Note\r\n001,A,red\r\n2,B,blue\r\n3,C,green\r\n4,D,cyan\r\n4,Other,cyan\r\n,Unknown,gray\r\n5,Five,white\r\n');
 const next=importTable('id;Name;Zone\n1;A;west\n2;B;east\n3;"C, Inc";east\n4;D;east\n6;New;west\n5;Five;north\n');
 assert.deepEqual(sharedKeys(old,next),[{id:'id',label:'ID'},{id:'name',label:'Name'}]);
 const r=reconcile(old,next,{key:'id'});
 assert.deepEqual(r.added.map(row=>row[0]),['1','6']);assert.deepEqual(r.removed.map(row=>row[0]),['001']);
 assert.deepEqual(r.changes,[['3','Name','C','C, Inc']]);assert.equal(r.summary.unchanged,2);assert.equal(r.summary.duplicateKeys,1);
 assert.deepEqual(r.summary.addedColumns,['Zone']);assert.deepEqual(r.summary.removedColumns,['Note']);assert.equal(r.conflicts.length,4);
});
test('whitespace trim is optional; field text stays original and exported formula strings are escaped',()=>{
 const a=importTable('id,name\n 01,old\n'),b=importTable('id,name\n01,=1+2\n');
 assert.equal(reconcile(a,b,{key:'id'}).summary.changed,1);
 assert.equal(reconcile(a,b,{key:'id',trim:false}).summary.added,1);
 assert.match(spreadsheet(['id','name'],b.rows.map(r=>r.values)),/01,'=1\+2/);
 assert.throws(()=>importTable('ID,id\n1,2'),/unique/);
});
test('joins WAV clips with an actual crossfade and keeps endpoints',()=>{
 const r=mixWav([pcm({sample:10000}),pcm({sample:-10000})],{crossfade:.2});
 const v=parseWav(r.out),d=new DataView(v.data.buffer,v.data.byteOffset,v.data.byteLength);
 assert.equal(v.frames,14400);assert.equal(v.rate,8000);
 assert.equal(d.getInt16(0,true),10000);assert.equal(d.getInt16((v.frames-1)*2,true),-10000);
 assert.ok(Math.abs(d.getInt16(7200*2,true))<50);
 assert.equal(r.overview.bins.length,220);
});
test('trimming, fades, peak setting and error bounds are sample-accurate',()=>{
 const r=mixWav([pcm({sample:5000})],{start:.1,end:.7,fade:.05,normalize:true});
 const v=parseWav(r.out),d=new DataView(v.data.buffer,v.data.byteOffset,v.data.byteLength);
 assert.equal(v.frames,4800);assert.equal(d.getInt16(0,true),0);assert.equal(d.getInt16((v.frames-1)*2,true),0);
 assert.equal(d.getInt16(1000*2,true),29204);
 assert.throws(()=>mixWav([pcm(),pcm()],{crossfade:.9}),/shortest/);
 assert.throws(()=>mixWav([pcm(),pcm({channels:2})]),/matching channels/);
 assert.throws(()=>mixWav([pcm()],{end:5}),/trim range/);
 const matched=mixWav([pcm({rate:8000,frames:4000}),pcm({rate:16000,frames:8000})],{rate:44100});
 assert.equal(parseWav(matched.out).frames,44100);
});
