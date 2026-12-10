import test from 'node:test';
import assert from 'node:assert/strict';
import {readPdf,get,kindName} from './pdf-syntax.mjs';
import {optimizePdf} from './pdf-compress.mjs';
const T=new TextEncoder();
function classic({catalog='/Type /Catalog /Pages 2 0 R',trailer='',body='q\n0 0 m 10 10 l S\nQ\n'.repeat(220)}={}){
 const nodes=[`<< ${catalog} >>`,'<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] /Contents 4 0 R >>',`<< /Length 5 0 R >>\nstream\n${body}endstream`,String(body.length)];
 let pdf='%PDF-1.4\n',offset=[0];
 for(const [i,n] of nodes.entries()){offset.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+n+'\nendobj\n';}
 const at=pdf.length;
 pdf+='xref\n0 6\n0000000000 65535 f \n'+offset.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('');
 pdf+='trailer\n<< /Size 6 /Root 1 0 R '+trailer+' >>\nstartxref\n'+at+'\n%%EOF\n';
 return {bytes:T.encode(pdf),body,boundary:at};
}
test('lossless compression handles indirect stream length and retains exact page operators',async()=>{
 const {bytes,body}=classic(),d=await readPdf(bytes);
 assert.equal(get(d.objects.get(4).node,'Length').kind,'ref');
 const r=await optimizePdf(bytes,{mode:'lossless'});
 assert.equal(r.compressedStreams,1);
 assert.ok(r.smaller&&r.outputSize<r.inputSize);
 const after=await readPdf(new Uint8Array(await r.blob.arrayBuffer()));
 assert.equal(after.root.id,1);
 assert.equal(kindName(get(after.objects.get(4).node,'Filter')),'FlateDecode');
 const exact=await new Response(new Blob([after.objects.get(4).stream.bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
 assert.equal(exact,body);
 assert.equal(after.objects.get(5).node.v,body.length);
});
test('does not repair bad PDF indexes or emit a download when a file cannot be reduced',async()=>{
 const good=classic({body:'q\nQ\n'}),s=new TextDecoder().decode(good.bytes);
 const r=await optimizePdf(good.bytes,{mode:'lossless'});
 assert.equal(r.smaller,false);assert.equal(r.blob,undefined);
 await assert.rejects(readPdf(T.encode(s.replace('startxref\n'+good.boundary,'startxref\n99999'))),/startxref/i);
 await assert.rejects(readPdf(good.bytes.subarray(0,-8)),/valid cross-reference/);
});
test('files with signature permissions, encryption, or incremental xrefs are not changed',async()=>{
 for(const [opts,error] of [
  [{catalog:'/Type /Catalog /Pages 2 0 R /Perms << >>'},/Signed PDF/],
  [{trailer:'/Encrypt 6 0 R'},/encrypted/],
  [{trailer:'/Prev 22'},/incremental/]
 ])await assert.rejects(optimizePdf(classic(opts).bytes),error);
});
