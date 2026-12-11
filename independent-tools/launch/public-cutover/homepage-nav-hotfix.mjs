import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, lstat, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const manifestPath = '.well-known/yorphives-release.json';
const originalFingerprint = '813b16c35a800fb2565e0d3f733eb9221d9946d729ce616fa1a4d2c40431bfd8';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = assets => sha(Object.entries(assets)
  .sort(([a], [b]) => a.localeCompare(b)).map(([key, digest]) => key + ':' + digest + '\n').join(''));
function replaceOnce(text, before, after) {
  assert.equal(text.split(before).length, 2, 'Expected exactly one: ' + before);
  return text.replace(before, after);
}

const [from, to, correctionRevision] = process.argv.slice(2);
assert.match(correctionRevision ?? '', /^[a-f0-9]{40}$/);
const source = resolve(from), output = resolve(to);
assert.notEqual(source, output);
assert.ok(!output.startsWith(source + '/') && !source.startsWith(output + '/'));
await assert.rejects(lstat(output), { code: 'ENOENT' });
const manifest = JSON.parse(await readFile(join(source, manifestPath)));
assert.equal(manifest.target, 'production');
assert.equal(manifest.assetFingerprint, originalFingerprint);
assert.equal(fingerprint(manifest.assets), originalFingerprint);
const files = [];
for (const path of await readdir(source, { recursive: true })) {
  const st = await lstat(join(source, path));
  assert.ok(st.isFile() || st.isDirectory(), path);
  if (st.isFile()) files.push(path);
}
assert.deepEqual(files.sort(), [...Object.keys(manifest.assets), manifestPath].sort());
for (const [path, hash] of Object.entries(manifest.assets)) {
  assert.ok(path.split('/').every(part => part && part !== '..' && part !== '.'));
  assert.equal(sha(await readFile(join(source, path))), hash, path);
}

// Replace the directory entry points at the source, not in click listeners.
// The old JS URL stays intact; a new name avoids stale code after the switch.
const navScript = 'studio-tools-nav-v1.js';
const originalHome = await readFile(join(source, 'index.html'), 'utf8');
const navHref = 'href="#tools"';
assert.equal(originalHome.split(navHref).length - 1, 10);
const homepage = replaceOnce(originalHome.replaceAll(navHref, 'href="/tools/"'),
  '<script type="module" src="studio.js"></script>',
  '<script type="module" src="' + navScript + '"></script>');
let script = await readFile(join(source, 'studio.js'), 'utf8');
script = replaceOnce(script, "const retiredRoutes=", "const freeToolsPath='/tools/';\nconst retiredRoutes=");
script = replaceOnce(script, "try{hash=decodeURIComponent(hash)}catch{hash=''}",
  "try{hash=decodeURIComponent(hash)}catch{hash=''}\n if(hash==='tools'){location.replace(freeToolsPath+location.search);return}");
script = replaceOnce(script,
  "event.preventDefault();location.hash='#tools';window.setTimeout(()=>$('tool-search')?.focus(),80);",
  "event.preventDefault();location.assign(freeToolsPath+'#ys-search');");
script = replaceOnce(script, "link.href='#tools';", "link.href=freeToolsPath;");
assert.match(await readFile(join(source, 'tools/index.html'), 'utf8'), /<input id="ys-search" type="search"/);
await cp(source, output, { recursive: true, errorOnExist: true, force: false });
await writeFile(join(output, 'index.html'), homepage);
await writeFile(join(output, navScript), script);
manifest.assets['index.html'] = sha(homepage);
manifest.assets[navScript] = sha(script);
manifest.assets = Object.fromEntries(Object.entries(manifest.assets).sort(([a], [b]) => a.localeCompare(b)));
manifest.assetFingerprint = fingerprint(manifest.assets);
manifest.homepageNavigation = { sourceSha: correctionRevision, previousFingerprint: originalFingerprint };
await writeFile(join(output, manifestPath), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ modified: ['index.html', manifestPath], added: [navScript],
  fingerprint: manifest.assetFingerprint, originHomepage: manifest.assets['index.html'] }));
