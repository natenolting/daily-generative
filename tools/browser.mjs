import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

function playwrightCache() {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) return process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (process.platform === 'darwin') return path.join(homedir(), 'Library/Caches/ms-playwright');
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || homedir(), 'ms-playwright');
  return path.join(homedir(), '.cache/ms-playwright');
}

/**
 * Find the newest headless shell already in Playwright's browser cache, even
 * if it belongs to a different Playwright version than this project's.
 * @param {string} [cache] Playwright's browser cache directory.
 * @returns {string|null} Path to the executable, or null if none is installed.
 */
export function cachedHeadlessShell(cache = playwrightCache()) {
  if (!existsSync(cache)) return null;
  const name = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
  const revisions = readdirSync(cache)
    .map(dir => ({ dir, revision: Number(/^chromium_headless_shell-(\d+)$/.exec(dir)?.[1]) }))
    .filter(r => r.revision)
    .sort((a, b) => b.revision - a.revision);
  for (const { dir } of revisions) {
    for (const build of readdirSync(path.join(cache, dir))) {
      const file = path.join(cache, dir, build, name);
      if (existsSync(file)) return file;
    }
  }
  return null;
}

/**
 * Launch Chromium for rendering. Uses CHROME_PATH when set. Otherwise tries
 * Playwright's own browser, and if that can't start (not downloaded, or
 * blocked), falls back to the newest headless shell in Playwright's cache.
 * @param {import('playwright').BrowserType} chromium
 * @returns {Promise<import('playwright').Browser>}
 */
export async function launchBrowser(chromium) {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    return await chromium.launch();
  } catch (error) {
    const fallback = cachedHeadlessShell();
    if (!fallback) throw error;
    console.error(`Playwright's Chromium did not start; using ${fallback}`);
    return chromium.launch({ executablePath: fallback });
  }
}
