import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rehearseCarousel } from '../tools/instagram-rehearsal.mjs';

test('rehearsal prepares seven children and an ordered parent but never publishes', async () => {
  const calls = [];
  const api = {
    async post(endpoint, params) {
      assert.equal(endpoint, '123/media');
      calls.push(params);
      return { id: String(100 + calls.length) };
    },
    async get(id, params) { assert.equal(params.fields, 'status_code'); return { status_code: 'FINISHED' }; },
  };
  const result = await rehearseCarousel({ api, accountId: '123',
    store: { downloadUrl: async key => `https://example.invalid/${key}` },
    prepared: { caption: 'Unpublished draft', deliveries: Array.from({ length: 7 }, (_, i) => ({ key: `${i}.jpg` })) },
    sleep: async () => {},
  });
  assert.equal(calls.length, 8);
  assert.equal(calls[7].media_type, 'CAROUSEL');
  assert.equal(calls[7].children, '101,102,103,104,105,106,107');
  assert.equal(result.published, false);
  assert.equal(result.parentId, '108');
});
