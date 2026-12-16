import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessVerification, verificationDue, reportVerification } from '../tools/verify-scheduled-publication.mjs';

const config = { accountId: '123', username: 'asinterpreted', timeZone: 'America/Chicago' };
const receipt = { date: '2026-12-17', post: 3, status: 'published', mediaId: '987',
  permalink: 'https://www.instagram.com/p/example/', manifestSha256: 'sha', publishedAt: '2026-12-17T16:17:00Z' };
const state = { ...config, days: { '2026-12-17': { ...receipt, instruction: '003-20261217' } } };
function run(name, time, overrides = {}) {
  return { event: 'schedule', head_branch: 'main', created_at: `2026-12-17T${time}:00Z`, html_url: 'https://github.com/example/repo/actions/runs/1',
    jobs: [{ name, status: 'completed', conclusion: 'success', steps: name === 'publish' ? [{ name: 'Run checked publishing mode',
      started_at: '2026-12-17T16:16:00Z', completed_at: '2026-12-17T16:18:00Z' }] : [] }], ...overrides };
}
const runs = [run('readiness', '14:00'), run('publish', '16:15')];

test('one-time verification is inactive before the deadline and on every other date/year', () => {
  assert.equal(verificationDue(new Date('2026-12-17T16:44:59Z'), config.timeZone), false);
  assert.equal(verificationDue(new Date('2026-12-17T16:45:00Z'), config.timeZone), true);
  assert.equal(verificationDue(new Date('2026-12-17T16:55:00Z'), config.timeZone), true);
  assert.equal(verificationDue(new Date('2026-12-18T06:00:00Z'), config.timeZone), false);
  assert.equal(verificationDue(new Date('2027-12-17T16:45:00Z'), config.timeZone), false);
});

test('003 requires a matching immutable receipt and successful actual schedule events', () => {
  const report = assessVerification({ config, state, receipt, runs });
  assert.equal(report.ok, true);
  assert.equal(report.permalink, receipt.permalink);
  assert.equal(report.stages[1].jobs[0].publication, 'publication recorded during this run');
  for (const badReceipt of [null, { ...receipt, mediaId: 'other' }, { ...receipt, manifestSha256: 'different' }])
    assert.equal(assessVerification({ config, state, receipt: badReceipt, runs }).ok, false);
  const wrong = structuredClone(state);
  wrong.days['2026-12-17'].instruction = '002-20261215';
  assert.equal(assessVerification({ config, state: wrong, receipt, runs }).published, false);
  assert.throws(() => assessVerification({ config, state: { ...state, accountId: 'wrong' }, receipt, runs }), /identity/);
});

test('manual, skipped, failed, wrong-day, and wrong-branch runs cannot prove scheduled delivery', () => {
  for (const override of [{ event: 'workflow_dispatch' }, { head_branch: 'feature' }, { created_at: '2026-12-16T14:00:00Z' },
    { jobs: [{ name: 'readiness', status: 'completed', conclusion: 'skipped' }] },
    { jobs: [{ name: 'readiness', status: 'completed', conclusion: 'failure' }] }]) {
    const report = assessVerification({ config, state, receipt, runs: [run('readiness', '14:00', override), runs[1]] });
    assert.equal(report.ok, false);
    assert.equal(report.stages[0].successful, false);
  }
});

test('backup success is accepted, pending jobs are awaited, and duplicate-safe runs are distinguished', () => {
  const backup = run('publish', '16:35', { jobs: [{ name: 'publish', status: 'completed', conclusion: 'success',
    steps: [{ name: 'Run checked publishing mode', started_at: '2026-12-17T16:36:00Z', completed_at: '2026-12-17T16:37:00Z' }] }] });
  const report = assessVerification({ config, state, receipt, runs: [...runs, backup] });
  assert.equal(report.ok, true);
  assert.equal(report.stages[1].jobs[1].publication, 'no new publication recorded during this run');
  backup.jobs[0].status = 'in_progress'; backup.jobs[0].conclusion = null;
  const pending = assessVerification({ config, state, receipt, runs: [...runs, backup] });
  assert.equal(pending.pending, true); assert.equal(pending.ok, false);
});

test('one assigned report issue is reused and a successful report closes it', async () => {
  const issues = [], calls = [];
  const github = { async list() { return issues; }, async request(method, endpoint, body) {
    calls.push({ method, endpoint, body });
    if (endpoint === 'issues') {
      const issue = { ...body, number: 1, state: 'open', user: { login: 'github-actions[bot]' }, html_url: 'https://github.com/example/repo/issues/1' };
      issues.push(issue); return issue;
    }
    Object.assign(issues[0], body); return issues[0];
  } };
  const missing = assessVerification({ config, state, receipt: null, runs: [] });
  await reportVerification(github, missing, 'natenolting');
  assert.deepEqual(issues[0].assignees, ['natenolting']);
  assert.match(issues[0].body, /Needs attention/);
  await reportVerification(github, missing, 'natenolting');
  assert.equal(calls.length, 1);
  const success = assessVerification({ config, state, receipt, runs });
  await reportVerification(github, success, 'natenolting');
  assert.equal(issues.length, 1); assert.equal(issues[0].state, 'closed');
  assert.match(issues[0].body, /Verified successfully/);
  const count = calls.length;
  await reportVerification(github, success, 'natenolting');
  assert.equal(calls.length, count);
});
