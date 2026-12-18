import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { makeJpegs, toJpeg } from '../tools/daily-package.mjs';
import { sha256 } from '../tools/manifest.mjs';

function makePng(width, height, pixel) {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) png.data.set(pixel(x, y), (y * width + x) * 4);
  return PNG.sync.write(png);
}

// Sampling factors per component from the JPEG's start-of-frame marker.
function frame(bytes) {
  for (let i = 2; i < bytes.length;) {
    const marker = bytes[i + 1], length = bytes.readUInt16BE(i + 2);
    if (marker === 0xc0 || marker === 0xc2) {
      const count = bytes[i + 9];
      return { baseline: marker === 0xc0, sampling: Array.from({ length: count }, (_, c) => bytes[i + 11 + c * 3]) };
    }
    i += 2 + length;
  }
  throw new Error('No start-of-frame marker');
}

test('Instagram delivery converts copies to 1080x1350 JPEGs and leaves original PNG bytes unchanged', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'daily-jpeg-'));
  try {
    const png = makePng(1080, 1350, () => [0, 0, 0, 255]);
    const before = sha256(png);
    const files = new Map([['00-card.png', png], ['01.png', png]]);
    const jpegs = await makeJpegs(dir, files, 1);
    assert.deepEqual(jpegs.map(item => item.name), ['00-card.jpg', '01.jpg']);
    for (const item of jpegs) {
      const info = jpeg.decode(item.bytes);
      assert.equal(info.width, 1080); assert.equal(info.height, 1350);
      assert.deepEqual(frame(item.bytes), { baseline: true, sampling: [0x11, 0x11, 0x11] });
      assert.ok(item.bytes.length < 8 * 1024 * 1024);
    }
    assert.equal(sha256(files.get('00-card.png')), before);
    assert.equal(sha256(files.get('01.png')), before);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('JPEG conversion flattens transparency onto black and keeps colour faithful', () => {
  const pixel = (x, y) => x < 32 ? [255, 255, 255, 0] : [x * 2 % 256, y * 3 % 256, 200, 255];
  const out = jpeg.decode(toJpeg(makePng(96, 64, pixel)));
  let error = 0;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) {
    const want = pixel(x, y), i = (y * 96 + x) * 4;
    const expected = want[3] === 0 ? [0, 0, 0] : want.slice(0, 3);
    for (let c = 0; c < 3; c++) error = Math.max(error, Math.abs(out.data[i + c] - expected[c]));
  }
  assert.ok(error < 24, `largest channel error ${error}`);
  // Transparent area is black, not the hidden white.
  assert.ok(out.data[(10 * 96 + 10) * 4] < 8);
});
