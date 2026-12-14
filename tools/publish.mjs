import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { verifyPackage, listArchive } from './archive.mjs';
import { postKey, savePublication } from './publication-record.mjs';

export async function recordPublished(root, post, url, date = new Date().toISOString()) {
  const { manifest, files } = await verifyPackage(path.join(root, postKey(post)));
  if (manifest.post !== post || manifest.publication?.status !== 'unpublished')
    throw new Error('Expected an unpublished archived post');
  return savePublication(root, post, files.get('manifest.json'), url, date);
}

export async function nextPost(root) {
  const posts = await listArchive(root);
  const next = (posts.at(-1)?.post || 0) + 1;
  if (!Number.isSafeInteger(next)) throw new Error('Post numbering exhausted');
  return next;
}

export async function publicationHistory(root) {
  return (await listArchive(root)).filter(p => p.publication?.status === 'published')
    .sort((a,b) => b.publication.publishedAt.localeCompare(a.publication.publishedAt) || b.post - a.post);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, post, url, date, ...extra] = process.argv.slice(2);
  const root = path.resolve(process.env.DAILY_GENERATIVE_ARCHIVE || fileURLToPath(new URL('../archive/', import.meta.url)));
  try {
    let result;
    if (command === 'record' && post && url && !extra.length)
      result = await recordPublished(root, Number(post), url, date);
    else if (command === 'next' && post === undefined) result = await nextPost(root);
    else if (command === 'history' && post === undefined) result = await publicationHistory(root);
    else throw new Error('Usage: publication record <post> <Instagram URL> [ISO timestamp] | next | history');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
