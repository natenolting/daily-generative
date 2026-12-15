import { randomUUID } from 'node:crypto';
import { storeFromEnv } from './publishing-store.mjs';
try {
  if (!process.env.R2_BUCKET) {
    console.log('R2 storage is not configured yet. No storage or publishing action performed.');
  } else {
    const store = storeFromEnv();
    const key = `asinterpreted/checks/${randomUUID()}.json`;
    const first = Buffer.from('{"check":1}\n'), second = Buffer.from('{"check":2}\n');
    await store.put(key, first, { create: true, contentType: 'application/json' });
    const saved = await store.get(key);
    if (!saved || !saved.bytes.equals(first) || !saved.etag) throw new Error('Storage read-back failed');
    await store.put(key, second, { etag: saved.etag, contentType: 'application/json' });
    let conflict = false;
    try { await store.put(key, first, { etag: saved.etag }); }
    catch (error) { if (/Storage conflict/.test(error.message)) conflict = true; else throw error; }
    if (!conflict) throw new Error('Storage did not enforce conditional writes');
    const url = await store.downloadUrl(key);
    let response;
    try { response = await fetch(url, { signal: AbortSignal.timeout(30000) }); }
    catch { throw new Error('Temporary storage URL could not be fetched'); }
    if (!response.ok || !(Buffer.from(await response.arrayBuffer())).equals(second)) throw new Error('Temporary storage URL did not return the expected bytes');
    console.log('R2 verified: private object write/read, atomic conditional update, and temporary download URL. No Instagram post created.');
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
