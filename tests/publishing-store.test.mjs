import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PublishingStore } from '../tools/publishing-store.mjs';

const settings = { bucket: 'asinterpreted', endpoint: 'https://example.r2.cloudflarestorage.com', accessKeyId: 'id', secretAccessKey: 'secret' };
test('persistent storage writes enforce atomic create and compare-and-swap', async () => {
  const sent = [];
  const store = new PublishingStore({ ...settings, client: { send: async command => {
    sent.push(command.input); return { ETag: 'new-etag' };
  } } });
  assert.equal(await store.put('state.json', Buffer.from('one'), { create: true }), 'new-etag');
  await store.put('state.json', Buffer.from('two'), { etag: 'old-etag' });
  assert.equal(sent[0].IfNoneMatch, '*'); assert.equal(sent[1].IfMatch, 'old-etag');
});

test('storage conflicts and backend errors are sanitized', async () => {
  const store = new PublishingStore({ ...settings, client: { send: async () => {
    const error = new Error('https://secret-signed-url/?token=secret'); error.$metadata = { httpStatusCode: 412 }; throw error;
  } } });
  await assert.rejects(store.put('state.json', Buffer.from('x'), { etag: 'stale' }), /Storage conflict/);
  await assert.rejects(store.get('state.json'), error => {
    assert.equal(error.message, 'Storage read failed'); return true;
  });
});

test('immutable archives accept identical retries and reject different bytes', async () => {
  let puts = 0;
  const store = new PublishingStore({ ...settings, client: { send: async command => {
    if (command.constructor.name === 'GetObjectCommand') return { Body: { transformToByteArray: async () => Buffer.from('original') }, ETag: 'etag' };
    puts++; return {};
  } } });
  await store.immutable('archive/01.png', Buffer.from('original'));
  assert.equal(puts, 0);
  await assert.rejects(store.immutable('archive/01.png', Buffer.from('changed')), /Immutable archive conflict/);
});
