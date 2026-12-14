import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

let browser, page;
const errors = [];
const ids = ['grid-walk', 'bands', 'nearest'];

before(async () => {
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH } : {});
  page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('../index.html', import.meta.url).href);
  await page.waitForFunction(() => window.machineReady === true);
});

after(async () => { await browser?.close(); });

async function render(id, seed, count = 4) {
  return page.evaluate(([id, seed, count]) =>
    window.renderFrames(id, 1, seed, count), [id, seed, count]);
}

test('initial instructions are registered', async () => {
  const registered = await page.evaluate(() => INSTRUCTIONS.map(i => i.id));
  assert.equal(new Set(registered).size, registered.length);
  for (const id of ids) assert.ok(registered.includes(id), id);
});

for (const id of ids) {
  test(id + ': repeatable, distinct, correctly sized PNG frames', async () => {
    for (const seed of ['test', '2026-12-14', 'regression-3']) {
      const first = await render(id, seed);
      const second = await render(id, seed);
      assert.deepEqual(second, first);
      assert.equal(first.frames.length, 5);
      assert.equal(new Set(first.frames.slice(1)).size, 4);
      assert.ok(first.caption.includes(seed));
      for (const frame of first.frames) {
        assert.ok(frame.startsWith('data:image/png;base64,'));
        const bytes = Buffer.from(frame.split(',')[1], 'base64');
        assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(bytes.readUInt32BE(16), 1080);
        assert.equal(bytes.readUInt32BE(20), 1350);
      }
      const alternate = await render(id, seed + '-alternate');
      assert.notDeepEqual(alternate.frames.slice(1), first.frames.slice(1));
    }
  });
}

test('interleaving instructions preserves rendered output', async () => {
  for (const id of ids) {
    const baseline = await render(id, 'isolation', 2);
    for (const other of ids.filter(other => other !== id)) {
      await render(other, 'interleaved', 2);
    }
    assert.deepEqual(await render(id, 'isolation', 2), baseline);
  }
  assert.deepEqual(errors, []);
});
