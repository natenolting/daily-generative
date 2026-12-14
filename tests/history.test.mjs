import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseline = JSON.parse(await readFile(new URL('./history-baseline.json', import.meta.url), 'utf8'));
const baselines = [baseline, ...(baseline.additional || [])];
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 20 * 1024 * 1024 });

test('approved instruction sources retain their original Git blob hashes', async () => {
  for (const baseline of baselines) for (const [file, expected] of Object.entries(baseline.instructions)) {
    const bytes = await readFile(path.join(root, file));
    const actual = createHash('sha1')
      .update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    assert.equal(actual, expected, file + ' changed; approved instructions are frozen');
  }
});

test('historical artwork matches archived source in the same browser', async () => {
  for (const baseline of baselines) {
  const dir = await mkdtemp(path.join(tmpdir(), 'daily-generative-baseline-'));
  let browser;
  try {
    // Restore the complete historical tree of browser assets, including catalog metadata.
    const files = git(['ls-tree', '-r', '--name-only', baseline.commit]).toString('utf8').trim().split('\n')
      .filter(file => file === 'index.html' || /^(lib|instructions)\//.test(file));
    for (const file of files) {
      const bytes = git(['show', baseline.commit + ':' + file]);
      const target = path.join(dir, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, bytes);
    }
    browser = await chromium.launch(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH } : {});
    const oldPage = await browser.newPage();
    const newPage = await browser.newPage();
    for (const [page, folder] of [[oldPage, dir], [newPage, root]]) {
      await page.goto(pathToFileURL(path.join(folder, 'index.html')).href);
      await page.waitForFunction(() => window.machineReady === true);
    }
    for (const file of Object.keys(baseline.instructions)) {
      const id = path.basename(file, '.js');
      for (const seed of baseline.seeds) {
        const args = [id, baseline.post, seed, baseline.variations];
        const render = page => page.evaluate(args => window.renderFrames(...args), args);
        const old = await render(oldPage);
        const current = await render(newPage);
        assert.equal(current.caption, old.caption, id + ' / ' + seed + ' caption');
        assert.equal(current.frames.length, old.frames.length);
        for (let i = 0; i < old.frames.length; i++) {
          const hash = frame => createHash('sha256').update(frame).digest('hex');
          assert.equal(hash(current.frames[i]), hash(old.frames[i]), id + ' / ' + seed + ' / frame ' + i);
        }
      }
    }
  } finally {
    try { await browser?.close(); }
    finally { await rm(dir, { recursive: true, force: true }); }
  }
  }
});
