import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { verifyPackage } from './archive.mjs';
import { sha256 } from './manifest.mjs';
import { readPublication } from './publication-record.mjs';

function postKey(post) {
  if (!Number.isSafeInteger(post) || post < 1) throw new Error('Post must be a positive integer');
  return 'post-' + String(post).padStart(3, '0');
}

function scheduleDate(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      !Number.isFinite(Date.parse(value))) throw new Error('Schedule requires an ISO timestamp with seconds and timezone');
  const day = value.slice(0, 10);
  const calendar = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(calendar.valueOf()) || calendar.toISOString().slice(0, 10) !== day)
    throw new Error('Invalid calendar date');
  return new Date(value).toISOString();
}

const queueDir = root => path.join(root, 'queue');
const entryPath = (root, post) => path.join(queueDir(root), postKey(post) + '.json');

async function archived(root, post) {
  const { manifest, files } = await verifyPackage(path.join(root, postKey(post)));
  if (manifest.post !== post) throw new Error('Archive post number mismatch');
  if (manifest.publication?.status !== 'unpublished') throw new Error('Post is not unpublished');
  return { manifest, hash: sha256(files.get('manifest.json')), published: await readPublication(root, post, files.get('manifest.json')) };
}

export async function enqueue(root, post, scheduledAt = null) {
  const schedule = scheduleDate(scheduledAt);
  const { manifest, hash, published } = await archived(root, post);
  if (published) throw new Error('Post already published');
  const entry = {
    schemaVersion: 1, post, instruction: manifest.instruction.id, title: manifest.instruction.title,
    manifestSha256: hash, queuedAt: new Date().toISOString(), scheduledAt: schedule,
  };
  await mkdir(queueDir(root), { recursive: true });
  await writeFile(entryPath(root, post), JSON.stringify(entry, null, 2) + '\n', { flag: 'wx' });
  return entry;
}

export async function listQueue(root, { dueOnly = false, now = new Date() } = {}) {
  const names = await readdir(queueDir(root)).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const entries = [];
  for (const name of names.filter(n => /^post-\d+\.json$/.test(n))) {
    const entry = JSON.parse(await readFile(path.join(queueDir(root), name), 'utf8'));
    if (entry.schemaVersion !== 1 || name !== postKey(entry.post) + '.json' ||
        scheduleDate(entry.scheduledAt) !== entry.scheduledAt)
      throw new Error('Invalid queue entry: ' + name);
    const { hash, published } = await archived(root, entry.post);
    if (published) continue;
    if (entry.manifestSha256 !== hash) throw new Error('Archived manifest changed: ' + name);
    const due = entry.scheduledAt !== null && Date.parse(entry.scheduledAt) <= now.valueOf();
    if (!dueOnly || due) entries.push({ ...entry, status: entry.scheduledAt === null ? 'queued' : due ? 'due' : 'scheduled' });
  }
  return entries.sort((a, b) => (a.scheduledAt || '9999').localeCompare(b.scheduledAt || '9999') || a.post - b.post);
}

export async function removeFromQueue(root, post) {
  await unlink(entryPath(root, post));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, post, scheduledAt, ...extra] = process.argv.slice(2);
  const root = path.resolve(process.env.DAILY_GENERATIVE_ARCHIVE || fileURLToPath(new URL('../archive/', import.meta.url)));
  try {
    let result;
    if (command === 'add' && post && !extra.length) result = await enqueue(root, Number(post), scheduledAt ?? null);
    else if (command === 'remove' && post && scheduledAt === undefined) {
      await removeFromQueue(root, Number(post)); result = { removed: Number(post) };
    } else if ((command === 'list' || command === 'due') && post === undefined) result = await listQueue(root, { dueOnly: command === 'due' });
    else throw new Error('Usage: queue add <post> [ISO timestamp] | remove <post> | list | due');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
