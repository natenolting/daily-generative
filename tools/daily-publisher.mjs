import { randomUUID } from 'node:crypto';
import { selectInstruction } from './instruction-queue.mjs';

export function localDay(now, timeZone = 'America/Chicago') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function validId(value) {
  if (!/^\d+$/.test(String(value || ''))) throw new Error('Meta returned an invalid media ID');
  return String(value);
}

export async function waitUntilReady(api, id, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const status = await api.get(validId(id), { fields: 'status_code' });
    if (status.status_code === 'FINISHED') return;
    if (['ERROR', 'EXPIRED', 'PUBLISHED'].includes(status.status_code)) throw new Error(`Container is ${status.status_code}; do not recreate automatically`);
    await sleep(5000);
  }
  throw new Error('Container processing timed out; retry this run to check it again');
}

// Checkpoints every external mutation. An uncertain publish is NEVER repeated.
export async function runDaily({ config, store, api, prepare, sourceCommit, now = () => new Date(),
  date = localDay(now(), config.timeZone), owner = randomUUID(), reconcileOnly = false, sleep, isApproved = async () => true }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error('Invalid publication date');
  const stateKey = `${config.username}/state.json`;
  let loaded = await store.get(stateKey);
  let state;
  if (!loaded) {
    const b = config.bootstrap;
    state = { schemaVersion: 1, accountId: config.accountId, username: config.username,
      nextPost: b.post + 1, days: { [b.date]: { ...b, status: 'published' } } };
    await store.put(stateKey, Buffer.from(JSON.stringify(state)), { create: true });
    loaded = await store.get(stateKey);
  }
  state = JSON.parse(loaded.bytes.toString('utf8'));
  if (state.schemaVersion !== 1 || state.accountId !== config.accountId || state.username !== config.username ||
      !Number.isSafeInteger(state.nextPost) || state.nextPost < 2 || !state.days) throw new Error('Invalid publishing state');
  let etag = loaded.etag;
  const save = async () => {
    etag = await store.put(stateKey, Buffer.from(JSON.stringify(state, null, 2) + '\n'), { etag });
  };
  if (state.lease && state.lease.owner !== owner && Date.parse(state.lease.expiresAt) > now().valueOf()) throw new Error('Another publishing run holds the storage lease');
  state.lease = { owner, expiresAt: new Date(now().valueOf() + 30 * 60000).toISOString() };
  await save();
  try {
    const pending = Object.values(state.days).find(day => day.status !== 'published');
    if (pending && pending.date !== date && !reconcileOnly) throw new Error(`Resolve unfinished post ${pending.post} for ${pending.date} before starting a new day`);
    const activeDate = reconcileOnly && pending ? pending.date : date;
    let entry = state.days[activeDate];
    if (entry?.status === 'published') return { status: 'already-published', post: entry.post, permalink: entry.permalink };
    if (!entry && reconcileOnly) return { status: 'nothing-to-reconcile' };
    if (!entry) {
      const selection = selectInstruction(config, state);
      if (!selection) return { status: 'queue-empty', published: false };
      if (!await isApproved(selection.instruction)) return { status: 'instruction-not-ready', instruction: selection.instruction, published: false };
      entry = { date, post: state.nextPost++, seed: date, ...selection,
        variations: config.variations, cardStyle: config.cardStyle,
        sourceCommit, status: 'reserved', children: [], createdAt: now().toISOString() };
      state.days[date] = entry;
      await save();
    }
    // Obtain a missing permalink after a successful publish, or reconcile a lost response.
    const finalize = async mediaId => {
      entry.mediaId = validId(mediaId);
      entry.status = 'published-unrecorded';
      await save();
      const media = await api.get(entry.mediaId, { fields: 'id,permalink,timestamp' });
      if (!/^https:\/\/www\.instagram\.com\/(p|reel)\/[\w-]+\/?$/.test(media.permalink || '')) throw new Error('Meta has not returned a publication permalink; reconcile this run');
      const receipt = { schemaVersion: 1, post: entry.post, date: entry.date, seed: entry.seed,
        status: 'published', mediaId: entry.mediaId, permalink: media.permalink,
        publishedAt: media.timestamp || entry.publishAttemptAt, manifestSha256: entry.package.manifestSha256 };
      await store.immutable(`${entry.package.archivePrefix}/publication.json`, Buffer.from(JSON.stringify(receipt, null, 2) + '\n'), 'application/json');
      Object.assign(entry, receipt);
      await save();
      return { status: 'published', post: entry.post, permalink: entry.permalink };
    };
    if (entry.mediaId) return await finalize(entry.mediaId);
    if (['publishing', 'uncertain'].includes(entry.status)) {
      // A container's FINISHED status alone does not prove publish never happened.
      const recent = await api.get(`${config.accountId}/media`, { fields: 'id,caption,permalink,timestamp', limit: '100' });
      const candidates = (recent.data || []).filter(media => media.caption === entry.package.caption &&
        Date.parse(media.timestamp) >= Date.parse(entry.publishAttemptAt) - 60000);
      if (candidates.length === 1) return await finalize(candidates[0].id);
      throw new Error(`Post ${entry.post} has an uncertain publish result. Check Instagram and reconcile later; no second publish was attempted`);
    }
    if (reconcileOnly) return { status: 'not-published', post: entry.post };
    if (entry.sourceCommit !== sourceCommit && !entry.package) throw new Error('Resume unfinished rendering using its original committed source');
    if (!entry.package) {
      entry.package = await prepare(entry);
      entry.status = 'prepared';
      await save();
    }
    if (entry.package.deliveries.length !== (entry.variations ?? config.variations) + 1) throw new Error('Incorrect delivery frame count');
    for (let i = entry.children.length; i < entry.package.deliveries.length; i++) {
      const imageUrl = await store.downloadUrl(entry.package.deliveries[i].key);
      const child = await api.post(`${config.accountId}/media`, { image_url: imageUrl, is_carousel_item: 'true' });
      entry.children.push(validId(child.id));
      await save();
    }
    for (const child of entry.children) await waitUntilReady(api, child, sleep);
    if (!entry.parentId) {
      const parent = await api.post(`${config.accountId}/media`, {
        media_type: 'CAROUSEL', children: entry.children.join(','), caption: entry.package.caption,
      });
      entry.parentId = validId(parent.id);
      await save();
    }
    await waitUntilReady(api, entry.parentId, sleep);
    entry.status = 'publishing';
    entry.publishAttemptAt = now().toISOString();
    await save(); // Persist intent BEFORE making the non-repeatable request.
    let published;
    try {
      published = await api.post(`${config.accountId}/media_publish`, { creation_id: entry.parentId });
    } catch (error) {
      entry.status = 'uncertain';
      await save();
      throw error;
    }
    return await finalize(published.id);
  } finally {
    delete state.lease;
    await save();
  }
}
