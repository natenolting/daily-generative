import { waitUntilReady } from './daily-publisher.mjs';

// Creates unpublished media containers only. There is deliberately no publish call.
export async function rehearseCarousel({ api, store, accountId, prepared, sleep }) {
  const children = [];
  for (const item of prepared.deliveries) {
    const imageUrl = await store.downloadUrl(item.key);
    const child = await api.post(`${accountId}/media`, { image_url: imageUrl, is_carousel_item: 'true' });
    if (!/^\d+$/.test(String(child.id || ''))) throw new Error('Invalid rehearsal child container ID');
    children.push(String(child.id));
    await waitUntilReady(api, String(child.id), sleep);
  }
  const parent = await api.post(`${accountId}/media`, {
    media_type: 'CAROUSEL', children: children.join(','), caption: prepared.caption,
  });
  if (!/^\d+$/.test(String(parent.id || ''))) throw new Error('Invalid rehearsal parent container ID');
  await waitUntilReady(api, String(parent.id), sleep);
  return { children, parentId: String(parent.id), status: 'ready-to-publish', published: false };
}
