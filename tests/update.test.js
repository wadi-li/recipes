const test = require('node:test');
const assert = require('node:assert/strict');
const {parseRelease} = require('../ubuntu-touch/UpdateCore.js');
const hash = 'a'.repeat(64);
const manifest = {version:'1.0.9', build:10, sha256:hash};
test('release comparison and fixed download URL', () => {
  const release = parseRelease(JSON.stringify(manifest), 9);
  assert.equal(release.available, true);
  assert.equal(release.url, 'https://github.com/wadi-li/recipes/releases/download/v1.0.9-build10/recipes-1.0.9-build10-ubuntu-touch.click');
  assert.equal(parseRelease(JSON.stringify(manifest), 10).available, false);
  assert.equal(parseRelease(JSON.stringify(manifest), 11).available, false);
});
test('invalid descriptors are rejected', () => {
  for (const bad of [null, {}, {...manifest, version:'../../x'}, {...manifest, build:0},
    {...manifest, build:1.5}, {...manifest, build:'10'}, {...manifest, sha256:'bad'},
    {...manifest, sha256:[hash]}]) {
    assert.throws(() => parseRelease(JSON.stringify(bad), 9));
  }
  assert.throws(() => parseRelease('{', 9));
});
const {sha256} = require('../ubuntu-touch/Sha256.js');
const crypto = require('node:crypto');
test('SHA-256 agrees with Node for short and multiblock files', () => {
  for (const size of [0, 1, 3, 55, 56, 63, 64, 65, 1024, 100000]) {
    const bytes = crypto.randomBytes(size);
    const expected = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha256(Uint8Array.from(bytes).buffer), expected);
  }
});
