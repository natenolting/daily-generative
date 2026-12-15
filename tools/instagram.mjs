import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { verifyPackage } from './archive.mjs';
import { postKey, readPublication } from './publication-record.mjs';
import { listQueue } from './queue.mjs';

export async function publicationPlan(root, post, config = {}) {
  const { manifest, files } = await verifyPackage(path.join(root, postKey(post)));
  if (manifest.post !== post || manifest.publication?.status !== 'unpublished' ||
      await readPublication(root, post, files.get('manifest.json')))
    throw new Error('Expected an unpublished archived post');
  const queued = (await listQueue(root)).find(item => item.post === post);
  if (!queued) throw new Error('Post must be explicitly queued first');
  if (queued.status === 'scheduled') throw new Error('Scheduled publication is not yet due');
  const caption = files.get('caption.txt').toString('utf8').trimEnd();
  const frames = ['00-card.png', ...Array.from({ length: manifest.variations }, (_, i) =>
    String(i + 1).padStart(2, '0') + '.png')];
  const blockers = [];
  if (!/^v\d+\.\d+$/.test(config.apiVersion || '')) blockers.push('Configure INSTAGRAM_API_VERSION');
  if (!/^\d+$/.test(config.accountId || '')) blockers.push('Configure INSTAGRAM_ACCOUNT_ID');
  if (!config.hasToken) blockers.push('Set INSTAGRAM_ACCESS_TOKEN in a secure environment');
  if ([...caption].length > 2200) blockers.push('Caption exceeds 2200 characters');
  for (const name of frames) {
    const bytes = files.get(name);
    if (bytes.readUInt32BE(16) !== 1080 || bytes.readUInt32BE(20) !== 1350)
      blockers.push('Unexpected artwork dimensions: ' + name);
  }
  return {
    mode: 'offline-dry-run', post, title: manifest.instruction.title,
    accountConfigured: /^\d+$/.test(config.accountId || ''),
    apiVersion: /^v\d+\.\d+$/.test(config.apiVersion || '') ? config.apiVersion : null,
    caption, frames: frames.map(name => ({ source: name, delivery: name.replace(/\.png$/, '.jpg') })),
    steps: ['Convert copies to JPEG without changing archived PNGs',
      'Host JPEG copies at Meta-accessible HTTPS URLs',
      'Create individual carousel media containers',
      'Create carousel parent with ordered child IDs and caption',
      'Confirm explicit authorization, publish parent, retrieve permalink and record result'],
    blockers: [...blockers, 'This command is offline only; configure the separate Daily Instagram workflow and private R2 storage for live publishing'],
    networkRequests: 0, published: false,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, post, ...extra] = process.argv.slice(2);
  const root = path.resolve(process.env.DAILY_GENERATIVE_ARCHIVE || fileURLToPath(new URL('../archive/', import.meta.url)));
  try {
    if (command !== 'plan' || !post || extra.length) throw new Error('Usage: instagram plan <post> (offline only)');
    console.log(JSON.stringify(await publicationPlan(root, Number(post), {
      apiVersion: process.env.INSTAGRAM_API_VERSION,
      accountId: process.env.INSTAGRAM_ACCOUNT_ID,
      hasToken: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN?.trim()),
    }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
