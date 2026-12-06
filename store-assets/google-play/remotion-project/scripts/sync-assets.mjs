import {createHash} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(process.argv[2] || path.join(project, '../pamasko-wheel/store-assets/google-play'));
const manifest = JSON.parse(readFileSync(path.join(source, 'capture-manifest.json'), 'utf8'));
const tutorial = JSON.parse(readFileSync(path.join(source, 'video/tutorial.json'), 'utf8'));
if (!['en-US', 'fil-PH'].includes(tutorial.locale)) throw Error('Unsupported capture locale');
if (!Array.isArray(tutorial.scenes) || tutorial.scenes.length === 0) throw Error('No tutorial scenes');
const output = path.join(project, 'public');
const imports = [];

// Only approved input locations are copied; never copy a whole repository or recordings folder.
for (const scene of tutorial.scenes) {
  if (!/^[a-zA-Z0-9-]+\.png$/.test(scene.screen)) throw Error('Invalid screenshot filename');
  if (!Number.isInteger(scene.seconds) || scene.seconds <= 0) throw Error('Invalid scene duration');
  const relative = `source-captures/${tutorial.locale}/${scene.screen}`;
  const capture = manifest.captures.find(item => item.path === relative);
  const input = path.join(source, relative);
  const hash = createHash('sha256').update(readFileSync(input)).digest('hex');
  if (!capture || capture.sha256 !== hash) throw Error(`Capture hash mismatch: ${relative}`);
  imports.push({from: relative, to: `screenshots/${scene.screen}`, sha256: hash});
}
imports.push({from: 'design/fonts/PamaskoDisplay.ttf', to: 'PamaskoDisplay.ttf'});
imports.push({from: 'design/fonts/OFL-Bricolage-Grotesque.txt', to: 'FONT-LICENSE.txt'});
imports.push({from: 'design/pamasko-mark-transparent.png', to: 'mark.png'});

for (const file of imports) {
  const target = path.join(output, file.to);
  mkdirSync(path.dirname(target), {recursive: true});
  const input = path.join(source, file.from);
  if (!existsSync(input)) throw Error(`Missing source asset: ${file.from}`);
  copyFileSync(input, target);
}
writeFileSync(path.join(output, 'tutorial.json'), JSON.stringify(tutorial, null, 2) + '\n');
writeFileSync(path.join(output, 'asset-provenance.json'), JSON.stringify({
  sourceFingerprint: manifest.source_sha256,
  nativeDeviceCapture: false,
  imports,
}, null, 2) + '\n');
console.log(`Imported ${imports.length} files after checking all screenshot hashes.`);
