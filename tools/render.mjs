// Render carousels from index.html in a headless browser.
//
//   node tools/render.mjs <instruction-id> [--seeds 6] [--seed test] [--post 1] [--out renders/test]
//   node tools/render.mjs --list
//
// Writes <out>/<id>/00-card.png, 01.png ... and caption.txt.
// Set CHROME_PATH to use a specific Chrome/Chromium binary.

import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : dflt;
};
const id = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const n = Math.min(9, Math.max(1, +opt('seeds', 6)));
const seed = opt('seed', 'test');
const postNo = +opt('post', 1);
const out = path.resolve(root, opt('out', 'renders/test'));

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.waitForFunction(() => window.machineReady === true, null, { timeout: 15000 })
  .catch(() => { throw new Error('Page never became ready:\n' + errors.join('\n')); });

if (args.includes('--list') || !id) {
  const ids = await page.evaluate(() => INSTRUCTIONS.map(i => i.id));
  console.log(ids.join('\n'));
  await browser.close();
  process.exit(id || args.includes('--list') ? 0 : 1);
}

const t0 = Date.now();
const result = await page.evaluate(([id, postNo, seed, n]) => renderFrames(id, postNo, seed, n), [id, postNo, seed, n])
  .catch(e => { throw new Error(`Render failed for "${id}": ${e.message}\n${errors.join('\n')}`); });
const ms = Date.now() - t0;

const dir = path.join(out, id);
await mkdir(dir, { recursive: true });
for (const [i, url] of result.frames.entries()) {
  const name = i === 0 ? '00-card.png' : String(i).padStart(2, '0') + '.png';
  await writeFile(path.join(dir, name), Buffer.from(url.split(',')[1], 'base64'));
}
await writeFile(path.join(dir, 'caption.txt'), result.caption + '\n');
await browser.close();

if (errors.length) console.error('Console errors:\n' + errors.join('\n'));
console.log(`${id}: ${result.frames.length} frames in ${ms} ms -> ${path.relative(root, dir)}`);
