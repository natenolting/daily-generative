import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createManifest } from '../tools/manifest.mjs';
import { enqueue, listQueue, removeFromQueue } from '../tools/queue.mjs';

test('queue schedules verified archived posts without publishing them', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'daily-queue-'));
  try {
    const dir = path.join(root, 'post-012');
    await mkdir(dir);
    const png = Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001', 'hex');
    const files = [
      { name: '00-card.png', bytes: png },
      { name: '01.png', bytes: png },
      { name: 'caption.txt', bytes: Buffer.from('Caption') },
    ];
    const manifest = createManifest({
      instruction: { id: 'bands', title: 'Bands', text: 'Draw bands.' },
      post: 12, seed: 'test', variations: 1,
      source: { commit: 'a'.repeat(40), dirty: false }, browser: 'test', files,
    });
    for (const { name, bytes } of files) await writeFile(path.join(dir, name), bytes);
    const manifestPath = path.join(dir, 'manifest.json');
    const original = JSON.stringify(manifest);
    await writeFile(manifestPath, original);
    assert.deepEqual(await listQueue(root), []);
    await assert.rejects(enqueue(root, 13), /ENOENT/);
    await assert.rejects(enqueue(root, 12, '2027-02-30T10:00:00Z'), /calendar/);
    await assert.rejects(enqueue(root, 12, '2027-01-02T10:00:00'), /timezone/);
    await enqueue(root, 12, '2027-01-02T10:00:00-06:00');
    await assert.rejects(enqueue(root, 12), /EEXIST/);
    const before = new Date('2027-01-02T15:59:00Z');
    const after = new Date('2027-01-02T16:00:00Z');
    assert.equal((await listQueue(root, { now: before }))[0].status, 'scheduled');
    assert.deepEqual(await listQueue(root, { dueOnly: true, now: before }), []);
    assert.equal((await listQueue(root, { dueOnly: true, now: after }))[0].status, 'due');
    assert.equal(await readFile(manifestPath, 'utf8'), original);
    await writeFile(manifestPath, original + '\n');
    await assert.rejects(listQueue(root), /manifest changed/);
    await writeFile(manifestPath, original);
    await removeFromQueue(root, 12);
    await enqueue(root, 12);
    assert.equal((await listQueue(root))[0].status, 'queued');
    assert.deepEqual(await listQueue(root, { dueOnly: true }), []);
    await removeFromQueue(root, 12);
    assert.deepEqual(await listQueue(root), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});
