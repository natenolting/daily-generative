import { chromium } from 'playwright';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { verifyPackage } from './archive.mjs';
import { gitProvenance, sha256 } from './manifest.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  scale: { type: 'string', default: '5' },
  out: { type: 'string' },
}});
const scale = Number(values.scale);
if (positionals.length !== 1 || !Number.isInteger(scale) || scale < 2 || scale > 5 || !values.out?.trim())
  throw new Error('Usage: print <archive-package> --out <new-directory> [--scale 2..5]');
const { manifest, files } = await verifyPackage(path.resolve(positionals[0]));
const source = gitProvenance(root);
if (source.dirty !== false || !source.commit) throw new Error('Print rendering requires a clean Git checkout');
const dest = path.resolve(values.out);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.waitForFunction(() => window.machineReady === true);
  const args = [manifest.instruction.id, manifest.post, manifest.seed, manifest.variations];
  // Refuse to reinterpret the artwork if the current normal render differs from the archive.
  const presentation = manifest.presentation || {};
  const normal = await page.evaluate(args => renderFrames(...args), [...args, presentation]);
  const names = ['00-card.png', ...Array.from({ length: manifest.variations }, (_, i) => String(i + 1).padStart(2, '0') + '.png')];
  const decode = url => Buffer.from(url.split(',')[1], 'base64');
  for (const [i, name] of names.entries()) {
    if (sha256(decode(normal.frames[i])) !== sha256(files.get(name)))
      throw new Error('Current renderer does not reproduce archived PNG: ' + name + '. Use a matching browser, fonts and source environment.');
  }
  const print = await page.evaluate(args => renderPrintFrames(...args), [...args, scale, presentation]);
  const outputs = names.map((name, i) => ({ name, bytes: decode(print.frames[i]) }));
  for (const { name, bytes } of outputs) {
    if (bytes.readUInt32BE(16) !== 1080 * scale || bytes.readUInt32BE(20) !== 1350 * scale)
      throw new Error('Unexpected print dimensions: ' + name);
  }
  await mkdir(path.dirname(dest), { recursive: true });
  await mkdir(dest);
  try {
    for (const { name, bytes } of outputs) await writeFile(path.join(dest, name), bytes, { flag: 'wx' });
    await writeFile(path.join(dest, 'print-manifest.json'), JSON.stringify({
      schemaVersion: 1, post: manifest.post, instruction: manifest.instruction.id,
      seed: manifest.seed, sourceArchiveManifestSha256: sha256(files.get('manifest.json')),
      source, browser: browser.version(), scale, width: 1080 * scale, height: 1350 * scale,
      files: outputs.map(({ name, bytes }) => ({ name, size: bytes.length, sha256: sha256(bytes) })),
    }, null, 2) + '\n', { flag: 'wx' });
  } catch (error) { await rm(dest, { recursive: true, force: true }); throw error; }
  console.log(dest);
} finally { await browser.close(); }
