import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFile(resolve(root,p),'utf8');

test('fresh homepage has one approved external support action in its header',async()=>{
 const html=await read('reimagined/index.html');
 const header=html.match(/<header class="site-header"[^>]*>([\s\S]*?)<\/header>/)?.[1];
 assert.ok(header);
 assert.match(header,/<a class="kofi-support" id="kofi-support" href="https:\/\/razorpay\.me\/@yorphives" target="_blank" rel="noopener noreferrer">Support us<\/a>/);
 assert.equal((header.match(/href="https:\/\/razorpay\.me\/@yorphives"/g)||[]).length,1);
 assert.doesNotMatch(header,/onclick=|<script[^>]*src="https?:/i);
});
test('tool and directory support actions remain hosted and do not load payment scripts',async()=>{
 const [build,dir,shell]=await Promise.all([read('scripts/build-site.mjs'),read('tools/index.html'),read('scripts/next-tool-shell.mjs')]);
 assert.match(build,/const action='<a class="header-kofi tool-kofi" href="https:\/\/razorpay\.me\/@yorphives" target="_blank" rel="noopener noreferrer">Support us<\/a>/);
 assert.match(build,/html=injectSiteSupport\(html,path\)/);
 assert.match(dir,/<a class="directory-support" href="https:\/\/razorpay\.me\/@yorphives" target="_blank" rel="noopener noreferrer">Support us<\/a>/);
 assert.match(shell,/class="tool-support" href="https:\/\/razorpay\.me\/@yorphives" target="_blank" rel="noopener noreferrer"/);
 assert.match(shell,/class="mobile-dock"/);
 assert.doesNotMatch(shell,/<script[^>]*src="https?:/i);
});
