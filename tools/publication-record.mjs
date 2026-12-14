import { readFile, writeFile, mkdir, readdir, link, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { sha256 } from './manifest.mjs';

export function postKey(post) {
  if (!Number.isSafeInteger(post) || post < 1) throw new Error('Post must be a positive integer');
  return 'post-' + String(post).padStart(3, '0');
}

export function instagramUrl(value) {
  const url = new URL(value);
  const match = /^\/(p|reel)\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname);
  if (url.protocol !== 'https:' || !['instagram.com', 'www.instagram.com'].includes(url.hostname) ||
      url.username || url.password || url.port || !match) throw new Error('Expected an HTTPS Instagram post URL');
  return 'https://www.instagram.com/' + match[1] + '/' + match[2] + '/';
}

export function publicationDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))
    throw new Error('Publication date requires an ISO timestamp with timezone');
  const day = value.slice(0, 10);
  const date = new Date(value), calendar = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(date.valueOf()) || !Number.isFinite(calendar.valueOf()) ||
      calendar.toISOString().slice(0, 10) !== day) throw new Error('Invalid publication date');
  return date.toISOString();
}

const recordDir = root => path.join(root, 'published');
const recordPath = (root, post) => path.join(recordDir(root), postKey(post) + '.json');

export async function readPublication(root, post, rawManifest) {
  let raw;
  try { raw = await readFile(recordPath(root, post), 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  const record = JSON.parse(raw);
  if (record.schemaVersion !== 1 || record.post !== post ||
      record.manifestSha256 !== sha256(rawManifest) ||
      record.status !== 'published' || instagramUrl(record.url) !== record.url ||
      publicationDate(record.publishedAt) !== record.publishedAt)
    throw new Error('Invalid publication record for ' + postKey(post));
  return record;
}

export async function savePublication(root, post, rawManifest, url, publishedAt) {
  const normalized = instagramUrl(url);
  const timestamp = publicationDate(publishedAt);
  if (Date.parse(timestamp) > Date.now()) throw new Error('Publication date cannot be in the future');
  const dir = recordDir(root);
  await mkdir(dir, { recursive: true });
  // Single-user workflow: refuse a URL already recorded for another post.
  for (const name of await readdir(dir)) {
    if (!/^post-\d+\.json$/.test(name)) continue;
    const existing = JSON.parse(await readFile(path.join(dir, name), 'utf8'));
    if (existing.url === normalized) throw new Error('Instagram URL already recorded');
  }
  const record = { schemaVersion: 1, post, status: 'published', url: normalized,
    publishedAt: timestamp, recordedAt: new Date().toISOString(), manifestSha256: sha256(rawManifest) };
  const temp = path.join(dir, '.' + randomUUID() + '.tmp');
  try {
    await writeFile(temp, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
    await link(temp, recordPath(root, post)); // atomic, refuses existing records
  } finally {
    await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  return record;
}
