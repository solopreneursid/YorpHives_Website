import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('first public pilot has explicit live status and clear scope',()=>{const html=read('reimagined/index.html');assert.equal((html.match(/id="taxpulse-public-pilot"/g)||[]).length,1);assert.match(html,/Live · public pilot/);assert.match(html,/https:\/\/taxpulse\.yorphives\.com\//);assert.match(html,/Planning estimates only/);assert.match(html,/2 live public pilots/);assert.match(html,/id="venture-products"/);});
test('live overlay embeds the exact reviewed CSS and client source',()=>{const worker=read('release-evidence/taxpulse-pilot-root-worker.mjs');for(const [constant,path] of [['STYLE','reimagined/hqventures-pilot.v1.css'],['CLIENT','reimagined/hqventures-pilot.v1.js']])assert.ok(worker.includes('const '+constant+'='+JSON.stringify(read(path))+';'));});

test('Life Guide links to the dedicated beta host once',()=>{const html=read('reimagined/index.html');assert.equal(html.split('href="https://globalgov.yorphives.com/"').length,2);});
