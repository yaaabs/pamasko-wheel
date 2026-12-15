import assert from 'node:assert/strict';
import { release } from '../src/config/release.ts';

const api = release.notes.replace('github.com/', 'api.github.com/repos/').replace('/tag/', '/tags/');
const metadata = await fetch(api, { signal: AbortSignal.timeout(15000) });
assert.ok(metadata.ok, `GitHub release lookup failed (HTTP ${metadata.status})`);
const { assets } = await metadata.json();
const asset = assets.find(item => item.name === release.filename);
assert.ok(asset, `Missing ${release.filename}`);
assert.equal(asset.browser_download_url, release.url);
assert.equal(asset.size, release.bytes);
assert.equal(asset.digest, 'sha256:' + release.sha256);

const download = await fetch(release.url, {
  headers: { Range: 'bytes=0-0' },
  signal: AbortSignal.timeout(15000),
});
await download.body?.cancel();
assert.equal(download.status, 206, 'Expected a public, range-readable APK');
assert.equal(download.headers.get('content-range'), 'bytes 0-0/' + release.bytes);
console.log(release.version, release.filename, 'matches the public release metadata and download size.');
