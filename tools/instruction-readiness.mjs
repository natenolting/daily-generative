import { fileURLToPath } from 'node:url';
import { appendFile } from 'node:fs/promises';
import { loadPublishingConfig, instructionReadiness } from './instruction-queue.mjs';
import { storeFromEnv } from './publishing-store.mjs';
import { localDay } from './daily-publisher.mjs';
import { GitHubIssues, notifyInstructionReadiness } from './readiness-notification.mjs';

try {
  const [flag, ...extra] = process.argv.slice(2);
  if ((flag && flag !== '--notify') || extra.length) throw new Error('Usage: instruction-readiness [--notify]');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const config = await loadPublishingConfig(root);
  const date = localDay(new Date(), config.timeZone);
  const stored = await storeFromEnv().get(`${config.username}/state.json`);
  const readiness = stored ? await instructionReadiness(root, config, JSON.parse(stored.bytes.toString('utf8')), date)
    : { ready: false, status: 'not-initialized', date, reason: 'The production ledger needs initialization before daily publishing.' };
  let notification = { notified: false };
  if (flag === '--notify') {
    if (process.env.GITHUB_REF !== 'refs/heads/main') throw new Error('Readiness notifications only run from main');
    notification = await notifyInstructionReadiness({
      github: new GitHubIssues({ token: process.env.GH_TOKEN, repository: process.env.GITHUB_REPOSITORY }),
      assignee: process.env.GITHUB_REPOSITORY_OWNER, readiness,
    });
  }
  console.log(JSON.stringify({ ...readiness, ...notification, published: false }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `## As Interpreted readiness\n\nDate: ${date}\n\nStatus: **${readiness.status}**\n\n${readiness.reason || `Selected: ${readiness.instruction || 'already published today'}`}\n\nQueued remaining: ${readiness.queuedRemaining ?? 'unknown'}\n\n${notification.issueUrl ? `Notification: ${notification.issueUrl}\n` : ''}`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
