import { execFileSync } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { verifyPackage } from './archive.mjs';
import { sha256 } from './manifest.mjs';

export const postFolder = post => `post-${String(post).padStart(3, '0')}`;
const typeFor = name => name.endsWith('.png') ? 'image/png' : name.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8';

export async function renderDailyPackage({ root, output, config, entry }) {
  const instruction = entry.instruction || config.instruction;
  execFileSync(process.execPath, [path.join(root, 'tools/render.mjs'), instruction,
    '--seed', entry.seed, '--post', String(entry.post), '--seeds', String(config.variations),
    '--card-style', config.cardStyle, '--out', output, '--contact-sheet'], { cwd: root, stdio: 'inherit' });
  return path.join(output, instruction);
}

/**
 * Convert a PNG to a baseline JPEG for Instagram: transparency flattened onto
 * black, quality 95, no chroma subsampling (4:4:4). Pure JavaScript, so it
 * needs no native image library.
 * @param {Buffer} pngBytes
 * @returns {Buffer}
 */
export function toJpeg(pngBytes) {
  const { width, height, data } = PNG.sync.read(pngBytes);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 255) continue;
    data[i] = Math.round(data[i] * alpha / 255);
    data[i + 1] = Math.round(data[i + 1] * alpha / 255);
    data[i + 2] = Math.round(data[i + 2] * alpha / 255);
    data[i + 3] = 255;
  }
  return Buffer.from(jpeg.encode({ width, height, data }, 95).data);
}

export async function makeJpegs(dir, files, count) {
  const result = [];
  await mkdir(path.join(dir, 'delivery'), { recursive: true });
  for (let i = 0; i <= count; i++) {
    const source = i === 0 ? '00-card.png' : `${String(i).padStart(2, '0')}.png`;
    const name = source.replace('.png', '.jpg');
    const bytes = toJpeg(files.get(source));
    if (bytes.length > 8 * 1024 * 1024) throw new Error('JPEG exceeds Instagram delivery limit');
    await writeFile(path.join(dir, 'delivery', name), bytes);
    result.push({ name, bytes, sha256: sha256(bytes) });
  }
  return result;
}

export async function uploadArchive(store, dir, prefix) {
  const verified = await verifyPackage(dir);
  if (verified.manifest.source?.dirty !== false) throw new Error('Only clean committed source can be archived for automatic publishing');
  // The manifest is uploaded last as the archive's completion marker.
  for (const [name, bytes] of verified.files) {
    if (name !== 'manifest.json') await store.immutable(`${prefix}/${name}`, bytes, typeFor(name));
  }
  await store.immutable(`${prefix}/manifest.json`, verified.files.get('manifest.json'), 'application/json');
  return verified;
}

export async function prepareDailyPackage({ root, output, config, entry, store }) {
  const archivePrefix = `${config.username}/archive/${postFolder(entry.post)}`;
  const saved = await store.get(`${archivePrefix}/manifest.json`);
  let dir, verified;
  if (saved) {
    const manifest = JSON.parse(saved.bytes.toString('utf8'));
    if (manifest.instruction?.id !== entry.instruction || manifest.post !== entry.post ||
        manifest.seed !== entry.seed || manifest.variations !== config.variations ||
        manifest.source?.commit !== entry.sourceCommit || manifest.presentation?.cardStyle !== config.cardStyle)
      throw new Error('Existing remote archive does not match the reserved post');
    const allowed = new Set(['caption.txt', 'contact-sheet.png', '00-card.png',
      ...Array.from({ length: config.variations }, (_, i) => `${String(i + 1).padStart(2, '0')}.png`)]);
    dir = path.join(output, 'restored');
    await mkdir(dir, { recursive: true });
    for (const item of manifest.files) {
      if (!allowed.delete(item.name)) throw new Error('Invalid remote archive filename');
      const file = await store.get(`${archivePrefix}/${item.name}`);
      if (!file) throw new Error('Incomplete remote archive');
      await writeFile(path.join(dir, item.name), file.bytes);
    }
    await writeFile(path.join(dir, 'manifest.json'), saved.bytes);
    verified = await verifyPackage(dir);
  } else {
    dir = await renderDailyPackage({ root, output, config, entry });
    verified = await verifyPackage(dir);
    if (verified.manifest.source.commit !== entry.sourceCommit) throw new Error('Rendered source does not match reservation');
    await uploadArchive(store, dir, archivePrefix);
  }
  const caption = verified.files.get('caption.txt').toString('utf8').trimEnd();
  if ([...caption].length > 2200) throw new Error('Caption exceeds Instagram limit');
  const deliveries = await makeJpegs(dir, verified.files, config.variations);
  for (const item of deliveries) {
    const key = `${config.username}/delivery/${postFolder(entry.post)}/${item.name}`;
    await store.immutable(key, item.bytes, 'image/jpeg');
    item.key = key;
  }
  return { archivePrefix, caption, manifestSha256: sha256(verified.files.get('manifest.json')),
    deliveries: deliveries.map(({ key, sha256, name }) => ({ key, sha256, name })) };
}
