import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InstagramApi, connectInstagram } from '../tools/instagram-api.mjs';

test('Instagram tokens use Authorization headers and never appear in URLs or errors', async () => {
  const token = 'private-test-token'; let seen;
  const api = new InstagramApi({ token, fetchImpl: async (url, options) => {
    seen = { url: String(url), options };
    return { ok: false, status: 400, json: async () => ({ error: { code: 190, message: `bad token ${token}` } }) };
  } });
  await assert.rejects(api.get('123', { fields: 'id' }), error => {
    assert.equal(error.message.includes(token), false); assert.match(error.message, /code 190/); return true;
  });
  assert.equal(seen.url.includes(token), false);
  assert.equal(seen.options.headers.Authorization, `Bearer ${token}`);
  assert.equal(seen.options.redirect, 'error');
});

test('identity mismatch prevents use of a token for another account', async () => {
  await assert.rejects(connectInstagram({ token: 'secret', accountId: '123', username: 'asinterpreted', host: 'https://graph.facebook.com',
    fetchImpl: async () => ({ ok: true, json: async () => ({ id: '123', username: 'someoneelse' }) }),
  }), /identity does not match/);
});

test('connection check verifies expected account and reads quota without posting', async () => {
  const requests = [];
  const result = await connectInstagram({ token: 'secret', accountId: '123', username: 'asinterpreted', host: 'https://graph.facebook.com',
    fetchImpl: async (url, options) => {
      requests.push({ url: String(url), method: options.method });
      return { ok: true, json: async () => url.pathname.endsWith('/content_publishing_limit') ? { data: [{ quota_usage: 0 }] } : { id: '123', username: 'asinterpreted' } };
    },
  });
  assert.equal(result.account.username, 'asinterpreted');
  assert.equal(requests.length, 2); assert.ok(requests.every(r => r.method === 'GET'));
});

test('publish requests are never retried after an uncertain network result', async () => {
  let calls = 0;
  const api = new InstagramApi({ token: 'secret', fetchImpl: async () => { calls++; throw new Error('private URL or headers'); } });
  await assert.rejects(api.post('123/media_publish', { creation_id: '456' }), /reconcile/);
  assert.equal(calls, 1);
});
