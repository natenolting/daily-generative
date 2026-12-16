import { appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { localDay } from './daily-publisher.mjs';
import { loadPublishingConfig } from './instruction-queue.mjs';
import { storeFromEnv } from './publishing-store.mjs';
import { GitHubIssues } from './readiness-notification.mjs';

export const target = Object.freeze({ date: '2026-12-17', instruction: '003-20261217', post: 3 });
const marker = '<!-- asinterpreted-003-scheduled-verification -->';
const title = 'As Interpreted: 003 scheduled publishing verification';

export function verificationDue(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(part => [part.type, part.value]));
  return localDay(now, timeZone) === target.date && Number(parts.hour) * 60 + Number(parts.minute) >= 645;
}

export function assessVerification({ state, receipt, config, runs }) {
  if (state?.accountId !== config.accountId || state?.username !== config.username)
    throw new Error('Unexpected publishing ledger identity');
  const entry = state.days?.[target.date];
  const published = entry?.instruction === target.instruction && entry.post === target.post &&
    entry.status === 'published' && /^\d+$/.test(entry.mediaId || '') &&
    /^https:\/\/www\.instagram\.com\/p\/[\w-]+\/?$/.test(entry.permalink || '') &&
    receipt?.status === 'published' && receipt.post === entry.post && receipt.date === target.date &&
    receipt.mediaId === entry.mediaId && receipt.permalink === entry.permalink &&
    Boolean(entry.manifestSha256) && receipt.manifestSha256 === entry.manifestSha256;
  const scheduled = runs.filter(run => run.event === 'schedule' && run.head_branch === 'main' &&
    localDay(new Date(run.created_at), config.timeZone) === target.date);
  const stages = ['readiness', 'publish'].map(name => {
    const jobs = scheduled.flatMap(run => (run.jobs || []).filter(job => job.name === name && job.conclusion !== 'skipped')
      .map(job => {
        const publishing = job.steps?.find(step => step.name === 'Run checked publishing mode');
        const publishedAt = Date.parse(entry?.publishedAt);
        const recordedHere = published && publishing?.completed_at &&
          publishedAt >= Date.parse(publishing.started_at) && publishedAt <= Date.parse(publishing.completed_at) + 5000;
        return { status: job.status, conclusion: job.conclusion, url: run.html_url, createdAt: run.created_at,
          ...(name === 'publish' && job.conclusion === 'success' ? {
            publication: recordedHere ? 'publication recorded during this run' : 'no new publication recorded during this run',
          } : {}) };
      }));
    return { name, successful: jobs.some(job => job.status === 'completed' && job.conclusion === 'success'), jobs };
  });
  const pending = stages.some(stage => stage.jobs.some(job => job.status !== 'completed'));
  const reasons = [];
  if (!published) reasons.push('003 has no matching completed publication and immutable receipt for December 17.');
  for (const stage of stages) if (!stage.successful) reasons.push(`No successful scheduled ${stage.name} job found for December 17.`);
  if (pending) reasons.push('One or more scheduled jobs are still in progress; their final outcome is not yet available.');
  return { ...target, ok: Boolean(published) && stages.every(stage => stage.successful) && !pending,
    published: Boolean(published), permalink: published ? entry.permalink : null, stages, pending, reasons };
}

async function collectRuns(github, timeZone) {
  const runs = [];
  // Both UTC dates cover the complete Chicago target day, including UTC midnight.
  for (let page = 1; ; page++) {
    const response = await github.request('GET', `actions/workflows/daily-instagram.yml/runs?event=schedule&created=2026-12-17..2026-12-18&per_page=100&page=${page}`);
    if (!Array.isArray(response.workflow_runs)) throw new Error('Unexpected workflow run response');
    runs.push(...response.workflow_runs);
    if (response.workflow_runs.length < 100) break;
  }
  const selected = runs.filter(run => run.head_branch === 'main' && localDay(new Date(run.created_at), timeZone) === target.date);
  for (const run of selected) {
    if (!Number.isSafeInteger(run.id)) throw new Error('Invalid workflow run ID');
    run.jobs = [];
    for (let page = 1; ; page++) {
      const response = await github.request('GET', `actions/runs/${run.id}/jobs?per_page=100&page=${page}`);
      if (!Array.isArray(response.jobs)) throw new Error('Unexpected workflow jobs response');
      run.jobs.push(...response.jobs);
      if (response.jobs.length < 100) break;
    }
  }
  return selected;
}

export function verificationBody(report, assignee) {
  if (!/^[\w-]+$/.test(assignee || '')) throw new Error('Invalid verification recipient');
  return `${marker}\n\n@${assignee} — **${report.ok ? 'Verified successfully' : 'Needs attention'}** for December 17, 2026.\n\n` +
    `003 publication: ${report.published ? report.permalink : 'not verified'}.\n\n` +
    report.stages.map(stage => `- Scheduled ${stage.name}: ${stage.successful ? 'successful' : 'not verified'}\n` +
      stage.jobs.map(job => `  - [Run](${job.url}) created ${job.createdAt}: ${job.status} / ${job.conclusion || 'pending'}${job.publication ? `; ${job.publication}` : ''}`).join('\n')).join('\n') +
    `\n\n${report.reasons.join('\n')}\n\nThis check only reads the production ledger, archive receipt, and Actions history. It never publishes or retries a post. The backup uses this same issue. Failed attempts remain visible in linked run history even if a later run succeeds.`;
}

export async function reportVerification(github, report, assignee) {
  const body = verificationBody(report, assignee);
  const issues = await github.list('issues?state=all');
  let issue = issues.find(issue => !issue.pull_request && issue.user?.login === 'github-actions[bot]' &&
    issue.title === title && issue.body?.includes(marker));
  if (!issue) issue = await github.request('POST', 'issues', { title, body, assignees: [assignee] });
  else if (issue.body !== body || (!report.ok && issue.state === 'closed'))
    await github.request('PATCH', `issues/${issue.number}`, { body, ...(!report.ok ? { state: 'open' } : {}) });
  if (report.ok && issue.state !== 'closed')
    await github.request('PATCH', `issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
  return issue.html_url;
}

async function main() {
  const [flag, ...extra] = process.argv.slice(2);
  if ((flag && flag !== '--notify') || extra.length) throw new Error('Usage: verify-scheduled-publication [--notify]');
  if (flag && process.env.GITHUB_REF !== 'refs/heads/main') throw new Error('Verification reports only run from main');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const config = await loadPublishingConfig(root);
  if (!verificationDue(new Date(), config.timeZone)) {
    console.log('One-time verification is inactive outside December 17, 2026 after 10:45 a.m. Central.');
    return;
  }
  const github = new GitHubIssues({ token: process.env.GH_TOKEN, repository: process.env.GITHUB_REPOSITORY });
  let report;
  try {
    const store = storeFromEnv();
    // Wait up to five minutes for already-running jobs; never start a publisher.
    for (let attempt = 0; attempt < 6; attempt++) {
      const stored = await store.get(`${config.username}/state.json`);
      if (!stored) throw new Error('Production ledger missing');
      const state = JSON.parse(stored.bytes.toString('utf8'));
      const entry = state.days?.[target.date];
      let receipt = null;
      if (entry?.package?.archivePrefix === `${config.username}/archive/post-003`) {
        const archived = await store.get(`${entry.package.archivePrefix}/publication.json`);
        if (archived) receipt = JSON.parse(archived.bytes.toString('utf8'));
      }
      report = assessVerification({ state, receipt, config, runs: await collectRuns(github, config.timeZone) });
      if (!report.pending || attempt === 5) break;
      await new Promise(resolve => setTimeout(resolve, 60000));
    }
  } catch (error) {
    // Do not expose SDK, API, or signed URL details in public reports.
    console.error('Cloud verification could not complete its read-only checks.');
    report = { ...target, ok: false, published: false, stages: [], pending: false,
      reasons: ['The verification could not read all required evidence. Inspect this workflow run; no publishing action was taken.'] };
  }
  const body = verificationBody(report, process.env.GITHUB_REPOSITORY_OWNER);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, body);
  if (flag) console.log(`Verification issue: ${await reportVerification(github, report, process.env.GITHUB_REPOSITORY_OWNER)}`);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Scheduled publication verification failed.'); process.exitCode = 1; });
}
