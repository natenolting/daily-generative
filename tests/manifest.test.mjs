import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createManifest, sha256, RENDERER_VERSION } from '../tools/manifest.mjs';

test('manifest preserves render inputs and hashes exact output bytes', () => {
  const bytes = Buffer.from('abc');
  const manifest = createManifest({
    instruction: { id: 'bands', title: 'Bands', text: 'Example', credit: null },
    post: 12, seed: 'example', variations: 1,
    source: { commit: 'a'.repeat(40), dirty: false },
    browser: 'test-browser', files: [{ name: 'caption.txt', bytes }],
    presentation: { cardStyle: 'artwork' },
    renderedAt: '2026-12-14T00:00:00.000Z',
  });
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.rendererVersion, RENDERER_VERSION);
  assert.equal(manifest.post, 12);
  assert.equal(manifest.seed, 'example');
  assert.deepEqual(manifest.presentation, { cardStyle: 'artwork' });
  assert.equal(manifest.variations, 1);
  assert.equal(manifest.source.dirty, false);
  assert.equal(manifest.instruction.id, 'bands');
  assert.equal(manifest.renderedAt, '2026-12-14T00:00:00.000Z');
  assert.deepEqual(manifest.files, [{ name: 'caption.txt', size: 3,
    sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' }]);
  assert.notEqual(sha256(bytes), sha256(Buffer.from('abd')));
  assert.deepEqual(manifest.publication, { status: 'unpublished', publishedAt: null, url: null });
});
