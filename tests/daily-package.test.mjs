import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { makeJpegs } from '../tools/daily-package.mjs';
import { sha256 } from '../tools/manifest.mjs';

test('Instagram delivery converts copies to 1080x1350 JPEGs and leaves original PNG bytes unchanged', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'daily-jpeg-'));
  try {
    const png = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#000000' } }).png().toBuffer();
    const before = sha256(png);
    const files = new Map([['00-card.png', png], ['01.png', png]]);
    const jpegs = await makeJpegs(dir, files, 1);
    assert.deepEqual(jpegs.map(item => item.name), ['00-card.jpg', '01.jpg']);
    for (const item of jpegs) {
      const info = await sharp(item.bytes).metadata();
      assert.equal(info.format, 'jpeg'); assert.equal(info.width, 1080); assert.equal(info.height, 1350);
      assert.ok(item.bytes.length < 8 * 1024 * 1024);
    }
    assert.equal(sha256(files.get('00-card.png')), before);
    assert.equal(sha256(files.get('01.png')), before);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
