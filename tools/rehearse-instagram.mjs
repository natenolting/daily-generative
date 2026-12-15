import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { connectInstagram } from './instagram-api.mjs';
import { storeFromEnv } from './publishing-store.mjs';
import { localDay } from './daily-publisher.mjs';
import { prepareDailyPackage } from './daily-package.mjs';
import { rehearseCarousel } from './instagram-rehearsal.mjs';
import { gitProvenance, sha256 } from './manifest.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const [instruction, ...extra] = process.argv.slice(2);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(instruction || '') || extra.length) throw new Error('Supply one registered instruction slug for rehearsal');
  const config = JSON.parse(await readFile(path.join(root, 'config/instagram.json'), 'utf8'));
  const source = gitProvenance(root);
  if (source.dirty !== false || !source.commit) throw new Error('Rehearsal needs clean committed source');
  const store = storeFromEnv();
  const stateKey = `${config.username}/state.json`;
  const before = await store.get(stateKey);
  if (!before) throw new Error('Initialize the production ledger before rehearsal');
  const state = JSON.parse(before.bytes.toString('utf8'));
  if (state.accountId !== config.accountId || !Number.isSafeInteger(state.nextPost) || state.nextPost < 2) throw new Error('Unexpected production ledger');
  const { api } = await connectInstagram({ token: process.env.INSTAGRAM_ACCESS_TOKEN,
    accountId: config.accountId, username: config.username, host: config.apiHost, version: config.apiVersion });
  const rehearsalId = randomUUID();
  const date = localDay(new Date(), config.timeZone);
  const output = path.join(root, 'renders', `rehearsal-${date}-${rehearsalId}`);
  await mkdir(output, { recursive: true });
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `output=${output}\n`);
  const testConfig = { ...config, instruction, username: `${config.username}/rehearsals/${rehearsalId}` };
  const entry = { instruction, post: state.nextPost, seed: date, sourceCommit: source.commit };
  const prepared = await prepareDailyPackage({ root, output, config: testConfig, entry, store });
  const containers = await rehearseCarousel({ api, store, accountId: config.accountId, prepared });
  const after = await store.get(stateKey);
  if (!after || sha256(before.bytes) !== sha256(after.bytes)) throw new Error('Production ledger changed during rehearsal; inspect the concurrent run');
  const report = { rehearsalId, instruction, seed: date, provisionalPost: entry.post, sourceCommit: source.commit,
    ...containers, productionStateUnchanged: true, archivePrefix: prepared.archivePrefix,
    manifestSha256: prepared.manifestSha256 };
  const reportBytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  await writeFile(path.join(output, 'rehearsal-report.json'), reportBytes);
  await store.immutable(`${testConfig.username}/report.json`, reportBytes, 'application/json');
  console.log(JSON.stringify(report, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `## Instagram rehearsal\n\nInstruction: ${instruction}\n\nSeven-image carousel ready in Meta containers. **Not published.** Production state unchanged.\n\nRehearsal ID: ${rehearsalId}\n`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
