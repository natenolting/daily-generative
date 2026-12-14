import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createManifest } from '../tools/manifest.mjs';
import { enqueue, listQueue } from '../tools/queue.mjs';
import { nextPost, recordPublished, publicationHistory } from '../tools/publish.mjs';

test('publication records preserve archive bytes and exclude published items from queue', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'daily-published-'));
  try {
    assert.equal(await nextPost(root), 1);
    const png = Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001', 'hex');
    const files = [{ name: '00-card.png', bytes: png }, { name: '01.png', bytes: png },
      { name: 'caption.txt', bytes: Buffer.from('Caption') }];
    for (const post of [2, 7]) {
      const dir = path.join(root, 'post-' + String(post).padStart(3, '0'));
      await mkdir(dir);
      for (const { name, bytes } of files) await writeFile(path.join(dir, name), bytes);
      await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(createManifest({
        instruction: { id: 'bands', title: 'Bands', text: 'Draw bands.' },
        post, seed: 'test', variations: 1, source: { commit: 'a'.repeat(40), dirty: false },
        browser: 'test', files,
      })));
    }
    assert.equal(await nextPost(root), 8);
    await enqueue(root, 7);
    const file = path.join(root, 'post-007', 'manifest.json');
    const original = await readFile(file);
    const date = '2025-01-02T10:00:00-06:00';
    await assert.rejects(recordPublished(root, 7, 'https://example.com/p/abc/', date));
    const record = await recordPublished(root, 7, 'https://instagram.com/p/abc/?igsh=example', date);
    assert.equal(record.url, 'https://www.instagram.com/p/abc/');
    assert.equal(record.publishedAt, '2025-01-02T16:00:00.000Z');
    assert.deepEqual(await readFile(file), original);
    assert.deepEqual(await listQueue(root), []);
    await assert.rejects(enqueue(root, 7), /already published/);
    await assert.rejects(recordPublished(root, 7, 'https://instagram.com/p/def/', date), /EEXIST/);
    await assert.rejects(recordPublished(root, 2, 'https://instagram.com/p/abc/', date), /already recorded/);
    await recordPublished(root, 2, 'https://instagram.com/p/ghi/', '2025-01-03T00:00:00Z');
    assert.deepEqual((await publicationHistory(root)).map(p => p.post), [2, 7]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
