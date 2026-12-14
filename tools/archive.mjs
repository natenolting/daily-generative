import { readFile, writeFile, mkdir, readdir, lstat, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { sha256 } from './manifest.mjs';
import { readPublication } from './publication-record.mjs';

const pad = n => String(n).padStart(3, '0');
const fail = message => { throw new Error(message); };
async function regularFile(dir, name) {
  const file = path.join(dir, name);
  if (!(await lstat(file)).isFile()) fail('Not a regular file: ' + name);
  return readFile(file);
}

export async function verifyPackage(dir) {
  const raw = await regularFile(dir, 'manifest.json');
  const m = JSON.parse(raw.toString('utf8'));
  if (m.schemaVersion !== 1 || !Number.isSafeInteger(m.post) || m.post < 1 ||
      !Number.isInteger(m.variations) || m.variations < 1 || m.variations > 9 ||
      typeof m.seed !== 'string' || !m.seed.trim() ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(m.instruction?.id || '') ||
      typeof m.instruction?.title !== 'string' || typeof m.instruction?.text !== 'string' ||
      typeof m.rendererVersion !== 'string' || !Array.isArray(m.files))
    fail('Invalid render manifest');
  const expected = new Set(['00-card.png', 'caption.txt',
    ...Array.from({ length: m.variations }, (_, i) => String(i + 1).padStart(2, '0') + '.png')]);
  if (m.files.some(f => f?.name === 'contact-sheet.png')) expected.add('contact-sheet.png');
  const files = new Map();
  for (const entry of m.files) {
    if (!entry || !expected.delete(entry.name)) fail('Unexpected or duplicate manifest filename');
    const bytes = await regularFile(dir, entry.name);
    if (bytes.length !== entry.size || sha256(bytes) !== entry.sha256)
      fail('Checksum or size mismatch: ' + entry.name);
    if (entry.name.endsWith('.png')) {
      if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
          bytes.toString('ascii', 12, 16) !== 'IHDR') fail('Invalid PNG header: ' + entry.name);
    }
    files.set(entry.name, bytes);
  }
  if (expected.size) fail('Missing files: ' + [...expected].join(', '));
  files.set('manifest.json', raw);
  return { manifest: m, files };
}

export async function archivePackage(source, archiveRoot) {
  const { manifest, files } = await verifyPackage(source);
  if (manifest.source?.dirty !== false || !/^[a-f0-9]{40}$/.test(manifest.source?.commit || ''))
    fail('Archive requires a clean, identified Git source revision');
  await mkdir(archiveRoot, { recursive: true });
  const dest = path.join(archiveRoot, 'post-' + pad(manifest.post));
  await mkdir(dest); // exclusive: never replace an archived post
  try {
    for (const [name, bytes] of files) await writeFile(path.join(dest, name), bytes, { flag: 'wx' });
    await verifyPackage(dest);
  } catch (error) {
    await rm(dest, { recursive: true, force: true });
    throw error;
  }
  return dest;
}

export async function listArchive(root) {
  const entries = await readdir(root, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const posts = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^post-\d+$/.test(entry.name)) continue;
    const { manifest: m, files } = await verifyPackage(path.join(root, entry.name));
    if (entry.name !== 'post-' + pad(m.post)) fail('Archive directory does not match post number: ' + entry.name);
    posts.push({ post: m.post, instruction: m.instruction.id, title: m.instruction.title,
      seed: m.seed, variations: m.variations, publication: await readPublication(root, m.post, files.get('manifest.json')) || m.publication, directory: entry.name });
  }
  return posts.sort((a, b) => a.post - b.post);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, source, ...extra] = process.argv.slice(2);
  const root = path.resolve(process.env.DAILY_GENERATIVE_ARCHIVE || fileURLToPath(new URL('../archive/', import.meta.url)));
  try {
    if (command === 'add' && source && !extra.length) console.log(await archivePackage(path.resolve(source), root));
    else if (command === 'verify' && source && !extra.length) {
      await verifyPackage(path.resolve(source)); console.log('Package verified');
    } else if (command === 'list' && !source) console.log(JSON.stringify(await listArchive(root), null, 2));
    else fail('Usage: archive add <render-dir> | verify <package-dir> | list');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
