import { chromium } from 'playwright';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { verifyPackage } from './archive.mjs';
import { gitProvenance, sha256 } from './manifest.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
if (positionals.length !== 1 || !values.out?.trim())
  throw new Error('Usage: vector <archive-package> --out <new-directory>');
const { manifest, files } = await verifyPackage(path.resolve(positionals[0]));
const source = gitProvenance(root);
if (source.dirty !== false || !source.commit) throw new Error('Vector export requires a clean Git checkout');
const dest = path.resolve(values.out);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await page.waitForFunction(() => window.machineReady === true);
  const args = [manifest.instruction.id, manifest.post, manifest.seed, manifest.variations];
  const normal = await page.evaluate(args => renderFrames(...args), [...args, manifest.presentation || {}]);
  const names = ['00-card.png', ...Array.from({ length: manifest.variations }, (_, i) => String(i + 1).padStart(2, '0') + '.png')];
  for (const [i, name] of names.entries()) {
    if (sha256(Buffer.from(normal.frames[i].split(',')[1], 'base64')) !== sha256(files.get(name)))
      throw new Error('Current renderer does not reproduce archived PNG: ' + name);
  }
  await page.addScriptTag({ path: path.join(root, 'tools/vector-renderer.js') });
  const vectors = await page.evaluate(args => renderVectorFrames(...args), [manifest.instruction.id, manifest.seed, manifest.variations]);
  const outputs = vectors.map((svg, i) => ({ name: names[i+1].replace('.png', '.svg'), bytes: Buffer.from(svg) }));
  await mkdir(path.dirname(dest), { recursive: true });
  await mkdir(dest);
  try {
    for (const { name, bytes } of outputs) await writeFile(path.join(dest, name), bytes, { flag: 'wx' });
    await writeFile(path.join(dest, 'vector-manifest.json'), JSON.stringify({
      schemaVersion: 1, post: manifest.post, instruction: manifest.instruction.id, seed: manifest.seed,
      sourceArchiveManifestSha256: sha256(files.get('manifest.json')), source, browser: browser.version(),
      format: 'svg', artworkOnly: true, width: 1080, height: 1350,
      files: outputs.map(({ name, bytes }) => ({ name, size: bytes.length, sha256: sha256(bytes) })),
    }, null, 2) + '\n', { flag: 'wx' });
  } catch (error) { await rm(dest, { recursive: true, force: true }); throw error; }
  console.log(dest);
} finally { await browser.close(); }
