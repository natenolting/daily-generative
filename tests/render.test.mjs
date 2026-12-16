import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

let browser, page;
const errors = [];
const ids = ['grid-walk', 'bands', 'nearest', '20261214', '002-20261215', '003-20261217'];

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

test('invalid inputs are rejected without changing valid output', async () => {
  const baseline = await render('bands', 'validation', 2);
  for (const args of [
    ['bands', 0, 'validation', 2],
    ['bands', 1.5, 'validation', 2],
    ['bands', 1, '', 2],
    ['bands', 1, 'validation', 0],
    ['bands', 1, 'validation', 10],
    ['bands', 1, 'validation', 1.5],
    ['missing', 1, 'validation', 2],
  ]) {
    await assert.rejects(page.evaluate(args => window.renderFrames(...args), args));
  }
  assert.deepEqual(await render('bands', 'validation', 2), baseline);
});

test('downloads use the rendered post number even after editing controls', async () => {
  await page.locator('#postNo').fill('12');
  await page.locator('#slides').fill('1');
  await page.locator('#render').click();
  await page.locator('#postNo').fill('99');
  await page.evaluate(() => {
    window.testDownloads = [];
    window.originalAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      window.testDownloads.push(this.download);
    };
  });
  try {
    await page.locator('#download').click();
    await page.waitForFunction(() => window.testDownloads.length === 2);
    assert.deepEqual(await page.evaluate(() => window.testDownloads),
      ['post-012-00.png', 'post-012-01.png']);
    await page.waitForFunction(() => !document.getElementById('download').disabled);
  } finally {
    await page.evaluate(() => {
      HTMLAnchorElement.prototype.click = window.originalAnchorClick;
    });
  }
});

test('card fitting keeps ordinary text at its original size and shrinks long text', async () => {
  const result = await page.evaluate(() => {
    P.push();
    try {
      P.textFont('Georgia');
      return [
        fitCardText(P, 'Short instruction.', 900, 910, 56, 78),
        fitCardText(P, 'Draw a line across the surface. '.repeat(35), 900, 910, 56, 78)
      ];
    } finally { P.pop(); }
  });
  assert.equal(result[0], 56);
  assert.ok(result[1] >= 18 && result[1] < 56);
});

test('custom ink supplies drawing defaults without changing other instructions', async () => {
  const baseline = await render('bands', 'palette', 1);
  const pixel = await page.evaluate(() => {
    INSTRUCTIONS.push({
      id: 'test-palette', title: 'Palette', text: 'Draw a rectangle.',
      ink: '#ff0000', bg: '#ffffff',
      draw(p) { p.noStroke(); p.rect(100, 100, 100, 100); }
    });
    try {
      renderFrames('test-palette', 1, 'palette', 1);
      return Array.from(P.drawingContext.getImageData(150, 150, 1, 1).data);
    } finally { INSTRUCTIONS.pop(); }
  });
  assert.deepEqual(pixel, [255, 0, 0, 255]);
  assert.deepEqual(await render('bands', 'palette', 1), baseline);
});

test('studio preview navigates frames and inspects original resolution', async () => {
  await page.locator('#postNo').fill('13');
  await page.locator('#slides').fill('3');
  await page.locator('#render').click();
  assert.equal(await page.locator('#strip button').count(), 4);
  assert.equal(await page.locator('#prev').isDisabled(), true);
  await page.locator('#next').click();
  assert.match(await page.locator('#frame-label').innerText(), /Execution 1/);
  await page.locator('#strip button').nth(3).click();
  assert.equal(await page.locator('#next').isDisabled(), true);
  assert.equal(await page.locator('#strip button').nth(3).getAttribute('aria-pressed'), 'true');
  await page.locator('#inspect').click();
  await page.waitForFunction(() => document.getElementById('full-image').naturalWidth === 1080);
  assert.equal(await page.locator('#full-image').evaluate(img => img.naturalHeight), 1350);
  await page.locator('#close-full').click();
  assert.equal(await page.locator('#full-dialog').evaluate(dialog => dialog.open), false);
  await page.locator('#render').click();
  assert.match(await page.locator('#frame-label').innerText(), /Instruction card/);
});

test('studio fits a narrow mobile viewport', async () => {
  const original = page.viewportSize();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('#preview').isVisible(), true);
  } finally { if (original) await page.setViewportSize(original); }
});

test('seed exploration preserves active render and loads a reproducible candidate', async () => {
  await page.locator('#instr').selectOption('bands');
  await page.locator('#postNo').fill('21');
  await page.locator('#slides').fill('2');
  await page.locator('#seed').fill('original');
  await page.locator('#render').click();
  const preview = await page.locator('#preview').getAttribute('src');
  const caption = await page.locator('#caption').inputValue();
  await page.locator('#explore-seeds').click();
  assert.equal(await page.locator('#seed-candidates .candidate').count(), 4);
  assert.equal(await page.locator('#preview').getAttribute('src'), preview);
  assert.equal(await page.locator('#caption').inputValue(), caption);
  const candidate = page.locator('#seed-candidates .candidate').first();
  const seed = await candidate.locator('p').innerText();
  const image = await candidate.locator('img').getAttribute('src');
  await candidate.getByRole('button', { name: 'Use seed' }).click();
  assert.equal(await page.locator('#seed').inputValue(), seed);
  await page.locator('#next').click();
  assert.equal(await page.locator('#preview').getAttribute('src'), image);
  await page.locator('#bookmark-current').click();
  assert.match(await page.locator('#bookmarks').innerText(), new RegExp(seed));
  await page.locator('#seed').fill('another');
  await page.locator('#render').click();
  await page.locator('#bookmarks').getByRole('button', { name: 'Load', exact: true }).last().click();
  assert.equal(await page.locator('#seed').inputValue(), seed);
  await page.locator('#bookmarks').getByRole('button', { name: 'Remove', exact: true }).last().click();
  await page.locator('#random-seed').click();
  assert.match(await page.locator('#seed').inputValue(), /^[0-9a-f]{16}$/);
});

test('instruction library filters without replacing the rendered artwork', async () => {
  await page.locator('#clear-filters').click();
  await page.locator('#instr').selectOption('bands');
  await page.locator('#render').click();
  const preview = await page.locator('#preview').getAttribute('src');
  await page.locator('#instruction-category').selectOption('Circles');
  assert.equal(await page.locator('#instr').inputValue(), 'nearest');
  const circleIds = await page.evaluate(() => INSTRUCTIONS
    .filter(instruction => INSTRUCTION_CATEGORIES[instruction.id]?.includes('Circles'))
    .map(instruction => instruction.id));
  assert.deepEqual(await page.locator('#instr option').evaluateAll(options => options.map(option => option.value)), circleIds);
  assert.match(await page.locator('#instruction-count').innerText(), new RegExp(`^${circleIds.length} of`));
  assert.match(await page.locator('#instruction-description').innerText(), /Circles/);
  assert.equal(await page.locator('#preview').getAttribute('src'), preview);
  await page.locator('#instruction-search').fill('does-not-exist');
  assert.equal(await page.locator('#render').isDisabled(), true);
  assert.equal(await page.locator('#explore-seeds').isDisabled(), true);
  await page.locator('#clear-filters').click();
  assert.equal(await page.locator('#render').isDisabled(), false);
  await page.locator('#instruction-search').fill('horizontal bands');
  assert.equal(await page.locator('#instr').inputValue(), 'bands');
  await page.locator('#clear-filters').click();
});

test('loading a bookmarked seed clears incompatible instruction filters', async () => {
  await page.locator('#instr').selectOption('bands');
  await page.locator('#seed').fill('filter-bookmark');
  await page.locator('#render').click();
  await page.locator('#bookmark-current').click();
  await page.locator('#instruction-category').selectOption('Circles');
  const entry = page.locator('#bookmarks li').filter({ hasText: 'filter-bookmark' });
  await entry.getByRole('button', { name: 'Load', exact: true }).click();
  assert.equal(await page.locator('#instruction-category').inputValue(), '');
  assert.equal(await page.locator('#instr').inputValue(), 'bands');
  assert.equal(await page.locator('#seed').inputValue(), 'filter-bookmark');
  await entry.getByRole('button', { name: 'Remove', exact: true }).click();
});

test('bundled EB Garamond loads offline and applies to the draft card and footer', async () => {
  await page.context().setOffline(true);
  try {
    await page.reload();
    await page.waitForFunction(() => window.machineReady === true);
    const used = await page.evaluate(() => {
      const fonts = {};
      const original = P.text;
      try {
        for (const id of ['20261214', 'bands']) {
          fonts[id] = [];
          P.text = function (...args) {
            fonts[id].push(this.drawingContext.font);
            return original.apply(this, args);
          };
          renderFrames(id, 1, 'offline-font', 1);
        }
      } finally { P.text = original; }
      return { fonts, loaded: document.fonts.check('56px "EB Garamond"') };
    });
    assert.equal(used.loaded, true);
    assert.ok(used.fonts['20261214'].length >= 4);
    assert.ok(used.fonts['20261214'].every(font => font.includes('EB Garamond')));
    assert.ok(used.fonts.bands.every(font => font.includes('Georgia')));
  } finally { await page.context().setOffline(false); }
});

test('artwork-style card omits the seed, uses artwork colors, and preserves all six artwork PNGs', async () => {
  const args = ['20261214', 1, 'test', 6];
  const original = await page.evaluate(args => renderFrames(...args), args);
  const styled = await page.evaluate(args => renderFrames(...args, { cardStyle: 'artwork' }), args);
  assert.deepEqual(styled.frames.slice(1), original.frames.slice(1));
  assert.equal(styled.caption, original.caption);
  assert.notEqual(styled.frames[0], original.frames[0]);
  assert.deepEqual(await page.evaluate(args => renderFrames(...args, { cardStyle: 'artwork' }), args), styled);
  const card = await page.evaluate(() => {
    const text = [], original = P.text;
    P.text = function (...args) { text.push(String(args[0])); return original.apply(this, args); };
    try {
      drawCard(P, INSTRUCTIONS.find(i => i.id === '20261214'), 1, 'test', 'artwork');
      const data = P.drawingContext.getImageData(0, 0, W, H).data;
      let white = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 255) white++;
      }
      return { text, corner: Array.from(data.slice(0, 4)), white };
    } finally { P.text = original; }
  });
  assert.deepEqual(card.corner, [0, 0, 0, 255]);
  assert.ok(card.white > 1000);
  assert.equal(card.text.length, 2);
  assert.ok(card.text.every(text => !text.includes('seed test')));
  await assert.rejects(page.evaluate(args => renderFrames(...args, { cardStyle: 'unknown' }), args));
});

test('high-density print rendering is deterministic and leaves standard output unchanged', async () => {
  for (const id of ['bands', '20261214']) {
  const args = [id, 1, 'print-test', 1];
  const normal = await page.evaluate(args => renderFrames(...args), args);
  const print = await page.evaluate(args => renderPrintFrames(...args, 2), args);
  const repeat = await page.evaluate(args => renderPrintFrames(...args, 2), args);
  assert.deepEqual(repeat, print);
  assert.equal(print.caption, normal.caption);
  for (const frame of print.frames) {
    const bytes = Buffer.from(frame.split(',')[1], 'base64');
    assert.equal(bytes.readUInt32BE(16), 2160);
    assert.equal(bytes.readUInt32BE(20), 2700);
  }
  assert.deepEqual(await page.evaluate(args => renderFrames(...args), args), normal);
  if (id === '20261214') {
    const styled = await page.evaluate(args => renderPrintFrames(...args, 2, { cardStyle: 'artwork' }), args);
    assert.deepEqual(styled.frames.slice(1), print.frames.slice(1));
    assert.notEqual(styled.frames[0], print.frames[0]);
  }
  }
});
