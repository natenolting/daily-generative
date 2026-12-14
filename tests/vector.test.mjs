import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('vector exports are deterministic, valid SVG and do not alter normal rendering', async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage();
    await page.goto(new URL('../index.html', import.meta.url).href);
    await page.waitForFunction(() => window.machineReady === true);
    await page.addScriptTag({ path: fileURLToPath(new URL('../tools/vector-renderer.js', import.meta.url)) });
    for (const [id, tag] of [['grid-walk','polyline'], ['bands','clipPath'], ['nearest','circle']]) {
      const normal = await page.evaluate(id => renderFrames(id, 1, 'vector-test', 2), id);
      const first = await page.evaluate(id => renderVectorFrames(id, 'vector-test', 2), id);
      const again = await page.evaluate(id => renderVectorFrames(id, 'vector-test', 2), id);
      assert.deepEqual(first, again);
      assert.equal(first.length, 2);
      assert.notEqual(first[0], first[1]);
      for (const svg of first) {
        const result = await page.evaluate(({svg,tag}) => {
          const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
          return { valid: !doc.querySelector('parsererror'), root: doc.documentElement.localName,
            viewBox: doc.documentElement.getAttribute('viewBox'),
            elements: doc.getElementsByTagName(tag).length,
            images: doc.getElementsByTagName('image').length };
        }, {svg,tag});
        assert.equal(result.valid, true);
        assert.equal(result.root, 'svg');
        assert.equal(result.viewBox, '0 0 1080 1350');
        assert.ok(result.elements > 0);
        assert.equal(result.images, 0);
      }
      assert.deepEqual(await page.evaluate(id => renderFrames(id, 1, 'vector-test', 2), id), normal);
    }
    await assert.rejects(page.evaluate(() => renderVectorFrames('unknown', 'test', 1)), /not been qualified/);
  } finally { await browser.close(); }
});
