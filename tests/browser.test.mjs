import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { cachedHeadlessShell } from '../tools/browser.mjs';

test('fallback picks the newest cached headless shell that is actually installed', async () => {
  const cache = await mkdtemp(path.join(tmpdir(), 'pw-cache-'));
  const name = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
  try {
    assert.equal(cachedHeadlessShell(cache), null);
    for (const [dir, installed] of [['chromium_headless_shell-1155', true], ['chromium_headless_shell-1259', true], ['chromium_headless_shell-1300', false], ['chromium-1400', true]]) {
      await mkdir(path.join(cache, dir, 'build'), { recursive: true });
      if (installed) await writeFile(path.join(cache, dir, 'build', name), '');
    }
    assert.equal(cachedHeadlessShell(cache), path.join(cache, 'chromium_headless_shell-1259', 'build', name));
    assert.equal(cachedHeadlessShell(path.join(cache, 'missing')), null);
  } finally { await rm(cache, { recursive: true, force: true }); }
});
