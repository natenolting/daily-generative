import { mkdir, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { connectInstagram } from './instagram-api.mjs';
import { storeFromEnv } from './publishing-store.mjs';
import { localDay, runDaily } from './daily-publisher.mjs';
import { renderDailyPackage, makeJpegs, prepareDailyPackage, uploadArchive } from './daily-package.mjs';
import { verifyPackage } from './archive.mjs';
import { gitProvenance, sha256 } from './manifest.mjs';
import { loadPublishingConfig, selectInstruction, instructionIsPreserved } from './instruction-queue.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const config = await loadPublishingConfig(root);
  const [mode, ...extra] = process.argv.slice(2);
  if (!['check', 'preview', 'publish', 'reconcile'].includes(mode) || extra.length) throw new Error('Usage: daily-instagram check|preview|publish|reconcile');
  let result;
  if (mode === 'check') {
    const { account, limit } = await connectInstagram({ token: process.env.INSTAGRAM_ACCESS_TOKEN,
      accountId: config.accountId, username: config.username, host: config.apiHost, version: config.apiVersion });
    result = { status: 'connection-verified', account, quota: limit.data?.[0]?.quota_usage, published: false };
  } else {
    const source = gitProvenance(root);
    if (source.dirty !== false || !source.commit) throw new Error('Daily workflow requires a clean committed checkout');
    const date = localDay(new Date(), config.timeZone);
    const output = path.join(root, 'renders', `daily-${mode}-${date}-${randomUUID()}`);
    await mkdir(output, { recursive: true });
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `output=${output}\n`);
    if (mode === 'preview') {
      const entry = { seed: date, post: config.bootstrap.post + 1 };
      let previewState = { days: { [config.bootstrap.date]: { ...config.bootstrap, status: 'published' } } };
      // If storage is configured, preview the actual next number; otherwise label as provisional.
      if (process.env.R2_BUCKET) {
        const stored = await storeFromEnv().get(`${config.username}/state.json`);
        if (stored) { previewState = JSON.parse(stored.bytes.toString('utf8')); entry.post = previewState.nextPost; }
      }
      const selection = selectInstruction(config, previewState);
      if (!selection) result = { status: 'queue-empty', published: false };
      else {
        const dir = await renderDailyPackage({ root, output, config: { ...config, instruction: selection.instruction }, entry });
        const verified = await verifyPackage(dir);
        await makeJpegs(dir, verified.files, config.variations);
        if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'generated=true\n');
        result = { status: 'preview-only', date, post: entry.post, instruction: selection.instruction,
          provisionalPostNumber: !process.env.R2_BUCKET, provisionalQueueSelection: !process.env.R2_BUCKET, published: false };
      }
    } else {
      if (mode === 'publish' && process.env.INSTAGRAM_DAILY_ENABLED !== 'true') throw new Error('Daily publishing is disabled; set INSTAGRAM_DAILY_ENABLED=true only after setup and review');
      if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF !== 'refs/heads/main') throw new Error('Live publishing and reconciliation must run from main');
      const store = storeFromEnv();
      const { api, limit } = await connectInstagram({ token: process.env.INSTAGRAM_ACCESS_TOKEN,
        accountId: config.accountId, username: config.username, host: config.apiHost, version: config.apiVersion });
      if (mode === 'publish' && !limit.data?.length) throw new Error('Publishing quota could not be verified');
      for (const quota of limit.data || []) {
        if (mode === 'publish' && quota.quota_usage >= quota.config?.quota_total) throw new Error('Instagram publishing quota exhausted');
      }
      // Retain the exact first manually published set and receipt in the cloud archive.
      const firstPrefix = `${config.username}/archive/post-001`;
      let firstManifest = await store.get(`${firstPrefix}/manifest.json`);
      if (!firstManifest) {
        const first = await verifyPackage(path.join(root, 'review/post-001-v2'));
        if (sha256(first.files.get('manifest.json')) !== config.bootstrap.manifestSha256) throw new Error('First published package does not match its recorded receipt');
        await uploadArchive(store, path.join(root, 'review/post-001-v2'), firstPrefix);
        firstManifest = await store.get(`${firstPrefix}/manifest.json`);
      }
      if (!firstManifest || sha256(firstManifest.bytes) !== config.bootstrap.manifestSha256) throw new Error('Cloud archive for post 001 does not match its recorded receipt');
      result = await runDaily({ config, store, api, sourceCommit: source.commit,
        isApproved: id => instructionIsPreserved(root, id),
        reconcileOnly: mode === 'reconcile',
        prepare: async entry => {
          if (!await instructionIsPreserved(root, entry.instruction)) throw new Error('Selected instruction does not match its approved preservation baseline');
          return prepareDailyPackage({ root, output,
            config: { ...config, instruction: entry.instruction, variations: entry.variations ?? config.variations, cardStyle: entry.cardStyle ?? config.cardStyle }, entry, store });
        },
      });
    }
  }
  console.log(JSON.stringify(result, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `## As Interpreted\n\nStatus: **${result.status}**\n\n${result.permalink ? `Post: ${result.permalink}\n` : 'No public post created by this result.\n'}`);
  }
} catch (error) {
  // All network helpers sanitize their errors. Never print environment or SDK objects.
  console.error(error.message);
  process.exitCode = 1;
}
