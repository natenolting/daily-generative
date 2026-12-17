// Render carousels from index.html in a headless browser.
//
//   node tools/render.mjs <instruction-id> [--seeds 6] [--seed test] [--post 1] [--out renders/test]
//   node tools/render.mjs --list
//
// Writes <out>/<id>/00-card.png, 01.png ... caption.txt and manifest.json (use a fresh output directory).
// Set CHROME_PATH to use a specific Chrome/Chromium binary. Without it, if
// Playwright's own Chromium can't start, the newest headless shell in
// Playwright's browser cache is used instead (see tools/browser.mjs).

import { chromium } from 'playwright';
import { launchBrowser } from './browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createManifest, gitProvenance } from './manifest.mjs';
import { contactSheet } from './contact-sheet.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values, positionals } = parseArgs({
  options: {
    list: { type: 'boolean' },
    'contact-sheet': { type: 'boolean', default: false },
    'card-style': { type: 'string', default: 'standard' },
    columns: { type: 'string', default: '3' },
    seeds: { type: 'string', default: '6' },
    seed: { type: 'string', default: 'test' },
    post: { type: 'string', default: '1' },
    out: { type: 'string', default: 'renders/test' },
  },
  allowPositionals: true,
});
if (positionals.length > 1 || (values.list && positionals.length))
  throw new Error('Supply one instruction ID or --list');
const id = positionals[0];
const cardStyle = values['card-style'];
if (!['standard', 'artwork'].includes(cardStyle)) throw new Error('--card-style must be standard or artwork');
const columns = Number(values.columns);
if (!Number.isInteger(columns) || columns < 2 || columns > 5)
  throw new Error('--columns must be an integer from 2 to 5');
const n = Number(values.seeds);
const seed = values.seed;
const postNo = Number(values.post);
if (!Number.isInteger(n) || n < 1 || n > 9)
  throw new Error('--seeds must be an integer from 1 to 9');
if (!Number.isSafeInteger(postNo) || postNo < 1)
  throw new Error('--post must be a positive integer');
if (!seed.trim()) throw new Error('--seed must not be empty');
if (!values.out.trim()) throw new Error('--out must not be empty');
const out = path.resolve(root, values.out);

const source = gitProvenance(root);
const browser = await launchBrowser(chromium);
try {
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.waitForFunction(() => window.machineReady === true, null, { timeout: 15000 })
  .catch(() => { throw new Error('Page never became ready:\n' + errors.join('\n')); });

if (values.list || !id) {
  const ids = await page.evaluate(() => INSTRUCTIONS.map(i => i.id));
  console.log(ids.join('\n'));
  process.exitCode = values.list ? 0 : 1;
} else {

const t0 = Date.now();
const result = await page.evaluate(args => renderFrames(...args), [id, postNo, seed, n, { cardStyle }])
  .catch(e => { throw new Error(`Render failed for "${id}": ${e.message}\n${errors.join('\n')}`); });
const ms = Date.now() - t0;

if (errors.length) throw new Error('Browser errors:\n' + errors.join('\n'));
const dir = path.join(out, id);
const instruction = await page.evaluate(id => {
  const { title, text, credit } = INSTRUCTIONS.find(i => i.id === id);
  return { id, title, text, credit: credit ?? null };
}, id);
const files = result.frames.map((url, i) => ({
  name: i === 0 ? '00-card.png' : String(i).padStart(2, '0') + '.png',
  bytes: Buffer.from(url.split(',')[1], 'base64'),
}));
files.push({ name: 'caption.txt', bytes: Buffer.from(result.caption + '\n') });
if (values['contact-sheet']) {
  const url = await contactSheet(page, result.frames, { title: instruction.title, seed, post: postNo, columns });
  files.push({ name: 'contact-sheet.png', bytes: Buffer.from(url.split(',')[1], 'base64') });
}
const manifest = createManifest({
  instruction, post: postNo, seed, variations: n, source,
  browser: browser.version(), files,
  presentation: { cardStyle },
});
await mkdir(out, { recursive: true });
await mkdir(dir); // refuse to overwrite an existing render or publication record
for (const { name, bytes } of files) {
  await writeFile(path.join(dir, name), bytes);
}
await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`${id}: ${result.frames.length} frames in ${ms} ms -> ${path.relative(root, dir)}`);
}
} finally {
  await browser.close();
}
