import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDaily, localDay, waitUntilReady } from '../tools/daily-publisher.mjs';

const config = { accountId: '123', username: 'asinterpreted', instruction: '20261214', variations: 6,
  timeZone: 'America/Chicago', bootstrap: { date: '2026-12-15', post: 1, seed: 'test',
    permalink: 'https://www.instagram.com/p/FIRST/', publishedAt: '2026-12-15T16:36:13Z' } };
const clock = () => new Date('2026-12-16T16:15:00Z');

class MemoryStore {
  data = new Map(); counter = 0;
  async get(key) { const value = this.data.get(key); return value ? { bytes: Buffer.from(value.bytes), etag: value.etag } : null; }
  async put(key, bytes, { create = false, etag } = {}) {
    const old = this.data.get(key);
    if ((create && old) || (etag && etag !== old?.etag)) throw new Error('Storage conflict');
    const next = String(++this.counter);
    this.data.set(key, { bytes: Buffer.from(bytes), etag: next }); return next;
  }
  async immutable(key, bytes) {
    const old = await this.get(key);
    if (old) { assert.deepEqual(old.bytes, bytes); return; }
    await this.put(key, bytes, { create: true });
  }
  async downloadUrl(key) { return `https://media.example/${key}?temporary=1`; }
  state() { return JSON.parse(this.data.get('asinterpreted/state.json').bytes); }
}

function setup() {
  const store = new MemoryStore();
  let next = 100, prepareCount = 0;
  const api = { requests: [], published: [], losePublishResponse: false, failChildOnce: false,
    async post(endpoint, params) {
      this.requests.push({ method: 'POST', endpoint, params });
      if (endpoint.endsWith('/media_publish')) {
        const id = String(next++);
        this.published.push({ id, caption: 'Post 002 — deterministic caption', timestamp: clock().toISOString(), permalink: `https://www.instagram.com/p/POST${id}/` });
        if (this.losePublishResponse) { this.losePublishResponse = false; throw new Error('Network failure after Meta accepted publish'); }
        return { id };
      }
      if (this.failChildOnce) { this.failChildOnce = false; throw new Error('Child creation interrupted'); }
      return { id: String(next++) };
    },
    async get(endpoint, params) {
      this.requests.push({ method: 'GET', endpoint, params });
      if (endpoint.endsWith('/media')) return { data: this.published };
      if (params.fields === 'status_code') return { status_code: 'FINISHED' };
      return this.published.find(p => p.id === endpoint);
    },
  };
  const prepare = async entry => {
    prepareCount++;
    return { archivePrefix: `archive/post-${entry.post}`, caption: 'Post 002 — deterministic caption', manifestSha256: 'a'.repeat(64),
      deliveries: Array.from({ length: 7 }, (_, i) => ({ key: `${i}.jpg` })) };
  };
  const run = extra => runDaily({ config, store, api, prepare, now: clock, sourceCommit: 'b'.repeat(40), sleep: async () => {}, ...extra });
  return { store, api, run, prepared: () => prepareCount };
}

test('Central dates remain correct across UTC midnight and daylight saving time', () => {
  assert.equal(localDay(new Date('2026-12-16T03:00:00Z')), '2026-12-15');
  assert.equal(localDay(new Date('2026-07-02T04:30:00Z')), '2026-07-01');
  assert.equal(localDay(new Date('2026-07-02T05:30:00Z')), '2026-07-02');
});

test('daily publishing orders all seven children, checkpoints the receipt and skips duplicate days', async () => {
  const f = setup();
  const result = await f.run();
  assert.equal(result.status, 'published'); assert.equal(result.post, 2);
  const posts = f.api.requests.filter(r => r.method === 'POST');
  assert.equal(posts.length, 9);
  assert.equal(posts[7].params.media_type, 'CAROUSEL');
  assert.equal(posts[7].params.children, '100,101,102,103,104,105,106');
  assert.equal(posts[8].endpoint, '123/media_publish');
  assert.equal(f.store.state().nextPost, 3);
  assert.equal(f.store.state().lease, undefined);
  assert.equal(f.store.state().days['2026-12-16'].status, 'published');
  assert.ok(await f.store.get('archive/post-2/publication.json'));
  assert.equal((await f.run()).status, 'already-published');
  assert.equal(f.api.requests.filter(r => r.endpoint.endsWith('/media_publish')).length, 1);
  assert.equal(f.prepared(), 1);
});

test('bootstrap remembers the manually published first day and never republishes it', async () => {
  const f = setup();
  assert.equal((await f.run({ date: '2026-12-15' })).post, 1);
  assert.equal(f.api.requests.length, 0); assert.equal(f.prepared(), 0);
});

test('a lost publish response is reconciled from Instagram without a second publish call', async () => {
  const f = setup(); f.api.losePublishResponse = true;
  await assert.rejects(f.run(), /Network failure/);
  assert.equal(f.store.state().days['2026-12-16'].status, 'uncertain');
  const result = await f.run({ reconcileOnly: true });
  assert.equal(result.status, 'published');
  assert.equal(f.api.requests.filter(r => r.endpoint.endsWith('/media_publish')).length, 1);
});

test('an ambiguous result blocks republishing and blocks subsequent dates', async () => {
  const f = setup(); f.api.losePublishResponse = true;
  await assert.rejects(f.run()); f.api.published = [];
  await assert.rejects(f.run(), /uncertain publish result/);
  await assert.rejects(f.run({ date: '2026-12-17' }), /Resolve unfinished post/);
  assert.equal(f.api.requests.filter(r => r.endpoint.endsWith('/media_publish')).length, 1);
});

test('interrupted preparation resumes the reserved number rather than consuming another', async () => {
  const f = setup(); f.api.failChildOnce = true;
  await assert.rejects(f.run(), /Child creation interrupted/);
  assert.equal(f.store.state().nextPost, 3);
  await f.run(); assert.equal(f.prepared(), 1);
  assert.equal(f.store.state().nextPost, 3);
});

test('storage lease prevents overlapping runs from publishing', async () => {
  const f = setup(); await f.run({ date: '2026-12-15' });
  const stored = await f.store.get('asinterpreted/state.json');
  const state = JSON.parse(stored.bytes); state.lease = { owner: 'other-run', expiresAt: '2026-12-17T00:00:00Z' };
  await f.store.put('asinterpreted/state.json', Buffer.from(JSON.stringify(state)), { etag: stored.etag });
  await assert.rejects(f.run(), /holds the storage lease/);
  assert.equal(f.api.requests.length, 0);
});

test('reconcile-only never creates or publishes media', async () => {
  const f = setup();
  assert.equal((await f.run({ reconcileOnly: true })).status, 'nothing-to-reconcile');
  assert.equal(f.api.requests.length, 0);
});

test('container errors stop before publication', async () => {
  await assert.rejects(waitUntilReady({ get: async () => ({ status_code: 'EXPIRED' }) }, '123', async () => {}), /EXPIRED/);
});

test('queue empty pauses without a post reservation or Instagram request', async () => {
  const f = setup();
  const cfg = { ...config, queue: { schemaVersion: 1, whenEmpty: 'pause', entries: [] } };
  assert.equal((await f.run({ config: cfg })).status, 'queue-empty');
  assert.equal(f.store.state().nextPost, 2); assert.equal(f.prepared(), 0); assert.equal(f.api.requests.length, 0);
  assert.equal(f.store.state().days['2026-12-16'], undefined);
});

test('unpreserved queue items do not consume a post number', async () => {
  const f = setup();
  const cfg = { ...config, queue: { schemaVersion: 1, whenEmpty: 'pause', entries: [{ key: 'next', instruction: 'draft' }] } };
  assert.equal((await f.run({ config: cfg, isApproved: async () => false })).status, 'instruction-not-ready');
  assert.equal(f.store.state().nextPost, 2); assert.equal(f.api.requests.length, 0);
});

test('queued instruction stays reserved on failure and the next item is used on the following day', async () => {
  const f = setup();
  const cfg = { ...config, queue: { schemaVersion: 1, whenEmpty: 'pause', entries: [
    { key: 'arcs', instruction: 'arcs' }, { key: 'lines', instruction: 'lines' },
  ] } };
  f.api.failChildOnce = true;
  await assert.rejects(f.run({ config: cfg }));
  assert.equal(f.store.state().days['2026-12-16'].instruction, 'arcs');
  assert.equal(f.store.state().days['2026-12-16'].queueKey, 'arcs');
  await f.run({ config: cfg });
  assert.equal(f.store.state().days['2026-12-16'].status, 'published');
  await f.run({ config: cfg, date: '2026-12-17' });
  assert.equal(f.store.state().days['2026-12-17'].instruction, 'lines');
  assert.equal(f.store.state().days['2026-12-17'].post, 3);
  assert.equal((await f.run({ config: cfg, date: '2026-12-18' })).status, 'queue-empty');
  assert.equal(f.store.state().nextPost, 4);
});
