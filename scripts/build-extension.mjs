#!/usr/bin/env node
// Packages the extension for every browser it supports. Chrome, Edge and Brave load the same MV3
// manifest; Firefox needs its own manifest because it requires a Gecko id. Nothing here touches the
// app itself: it only copies the extension sources into dist-extension/ and zips each build.
import {readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync} from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'checkfirst-extension');
const out = path.join(root, 'dist-extension');
const sourceFiles = ['content.js', 'extractor.js', 'popup.html', 'popup.js'];

function readManifest(file) {
  const full = path.join(src, file);
  if (!existsSync(full)) throw new Error(`missing ${file}`);
  return JSON.parse(readFileSync(full, 'utf8'));
}

const chromeManifest = readManifest('manifest.json');
const firefoxManifest = readManifest('manifest.firefox.json');
if (chromeManifest.version !== firefoxManifest.version) {
  console.error(`Version drift: chrome ${chromeManifest.version}, firefox ${firefoxManifest.version}`);
  process.exit(1);
}
if (!firefoxManifest.browser_specific_settings?.gecko?.id) {
  console.error('Firefox manifest needs browser_specific_settings.gecko.id');
  process.exit(1);
}
for (const f of sourceFiles) {
  if (!existsSync(path.join(src, f))) { console.error(`missing ${f}`); process.exit(1); }
}

rmSync(out, {recursive: true, force: true});
mkdirSync(out, {recursive: true});

const hasZip = spawnSync('zip', ['-v'], {stdio: 'ignore'}).status === 0;
const builds = [['chrome', chromeManifest], ['firefox', firefoxManifest]];

for (const [browser, manifest] of builds) {
  const dirName = `checkfirst-${browser}-${manifest.version}`;
  const dir = path.join(out, dirName);
  mkdirSync(dir, {recursive: true});
  for (const f of sourceFiles) cpSync(path.join(src, f), path.join(dir, f));
  writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (hasZip) {
    const zipped = spawnSync('zip', ['-qr', `${dirName}.zip`, dirName], {cwd: out, stdio: 'inherit'});
    if (zipped.status !== 0) { console.error(`zip failed for ${dirName}`); process.exit(1); }
  }
  console.log(`${hasZip ? 'packaged' : 'prepared'} ${dirName}${hasZip ? ` (+ ${dirName}.zip)` : ' (install zip is not available on this machine)'}`);
}

console.log(`\nChrome / Edge / Brave: chrome://extensions → Developer mode → Load unpacked → dist-extension/checkfirst-chrome-${chromeManifest.version}`);
console.log(`Firefox: about:debugging → This Firefox → Load Temporary Add-on → dist-extension/checkfirst-firefox-${firefoxManifest.version}/manifest.json`);
