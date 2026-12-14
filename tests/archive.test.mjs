import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createManifest } from '../tools/manifest.mjs';
import { verifyPackage, archivePackage, listArchive } from '../tools/archive.mjs';

test('archive verifies checksums, preserves bytes and rejects duplicate post numbers', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'daily-archive-'));
  try {
    const src = path.join(root, 'source'), archive = path.join(root, 'archive');
    await mkdir(src);
    // Valid PNG header fixture; this unit test checks integrity, not image decoding.
    const png = Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001', 'hex');
    const files = [
      { name: '00-card.png', bytes: png },
      { name: '01.png', bytes: png },
      { name: 'caption.txt', bytes: Buffer.from('Caption') },
    ];
    const manifest = createManifest({
      instruction: { id: 'bands', title: 'Bands', text: 'Draw bands.' },
      post: 12, seed: 'test', variations: 1, source: { commit: 'a'.repeat(40), dirty: false },
      browser: 'test', files,
    });
    for (const { name, bytes } of files) await writeFile(path.join(src, name), bytes);
    await writeFile(path.join(src, 'manifest.json'), JSON.stringify(manifest));
    await verifyPackage(src);
    const dest = await archivePackage(src, archive);
    assert.equal(dest, path.join(archive, 'post-012'));
    assert.deepEqual(await readFile(path.join(dest, '01.png')), png);
    assert.equal((await listArchive(archive))[0].post, 12);
    await assert.rejects(archivePackage(src, archive), /EEXIST/);
    await writeFile(path.join(src, 'caption.txt'), 'Tampered');
    await assert.rejects(verifyPackage(src), /mismatch/);
    await verifyPackage(dest);
    manifest.files[2].name = '../escape.txt';
    await writeFile(path.join(src, 'manifest.json'), JSON.stringify(manifest));
    await assert.rejects(verifyPackage(src), /Unexpected/);
    manifest.files[2].name = 'caption.txt';
    manifest.source.dirty = true;
    await writeFile(path.join(src, 'caption.txt'), 'Caption');
    await writeFile(path.join(src, 'manifest.json'), JSON.stringify(manifest));
    await assert.rejects(archivePackage(src, archive), /clean/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
