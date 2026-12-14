import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createManifest } from '../tools/manifest.mjs';
import { enqueue, removeFromQueue } from '../tools/queue.mjs';
import { recordPublished } from '../tools/publish.mjs';
import { publicationPlan } from '../tools/instagram.mjs';

test('offline plan preserves order, excludes contact sheet and never publishes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'daily-instagram-'));
  try {
    const dir = path.join(root, 'post-001');
    await mkdir(dir);
    const png = Buffer.from('89504e470d0a1a0a0000000d494844520000043800000546', 'hex');
    const files = ['00-card.png', '01.png', '02.png', 'contact-sheet.png'].map(name => ({ name, bytes: png }));
    files.push({ name: 'caption.txt', bytes: Buffer.from('Caption\n') });
    const manifest = createManifest({ instruction: { id: 'bands', title: 'Bands', text: 'Draw bands.' },
      post: 1, seed: 'test', variations: 2, source: { commit: 'a'.repeat(40), dirty: false }, browser: 'test', files });
    for (const { name, bytes } of files) await writeFile(path.join(dir, name), bytes);
    await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
    await assert.rejects(publicationPlan(root, 1), /queued/);
    await enqueue(root, 1, '2099-01-01T00:00:00Z');
    await assert.rejects(publicationPlan(root, 1), /not yet due/);
    await removeFromQueue(root, 1);
    await enqueue(root, 1);
    const plan = await publicationPlan(root, 1);
    assert.equal(plan.networkRequests, 0);
    assert.equal(plan.published, false);
    assert.equal(plan.caption, 'Caption');
    assert.deepEqual(plan.frames.map(frame => frame.source), ['00-card.png', '01.png', '02.png']);
    assert.ok(plan.blockers.some(b => b.includes('ACCESS_TOKEN')));
    const configured = await publicationPlan(root, 1, { apiVersion: 'v27.0', accountId: '123', hasToken: true });
    assert.equal(configured.blockers.length, 1);
    await recordPublished(root, 1, 'https://www.instagram.com/p/example/', '2025-01-01T00:00:00Z');
    await assert.rejects(publicationPlan(root, 1), /unpublished/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
