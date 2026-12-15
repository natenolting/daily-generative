import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notifyInstructionReadiness } from '../tools/readiness-notification.mjs';

function fakeGitHub() {
  const issues = [], comments = [], calls = [];
  return { calls, issues, comments,
    async list(endpoint) { return endpoint.startsWith('issues?') ? issues : comments; },
    async request(method, endpoint, body) {
      calls.push({ method, endpoint, body });
      if (endpoint === 'issues') {
        const issue = { ...body, user: { login: 'github-actions[bot]' }, number: 1, html_url: 'https://github.com/example/repo/issues/1' };
        issues.push(issue); return issue;
      }
      if (endpoint.endsWith('/comments')) comments.push({ ...body, user: { login: 'github-actions[bot]' } });
      return {};
    },
  };
}
const missing = { date: '2026-12-17', ready: false, status: 'queue-empty', reason: 'No approved instruction is queued.' };

test('empty queue pings the owner once per date using one tracked issue', async () => {
  const github = fakeGitHub();
  const args = { github, assignee: 'natenolting', readiness: missing };
  assert.equal((await notifyInstructionReadiness(args)).notified, true);
  assert.deepEqual(github.issues[0].assignees, ['natenolting']);
  assert.match(github.issues[0].body, /@natenolting/);
  assert.equal((await notifyInstructionReadiness(args)).alreadyNotifiedToday, true);
  assert.equal(github.calls.length, 1);
  const tomorrow = { ...args, readiness: { ...missing, date: '2026-12-18' } };
  assert.equal((await notifyInstructionReadiness(tomorrow)).notified, true);
  assert.equal(github.issues.length, 1); assert.equal(github.comments.length, 1);
  assert.equal((await notifyInstructionReadiness(tomorrow)).alreadyNotifiedToday, true);
  assert.equal(github.comments.length, 1);
});

test('a ready queue closes its earlier alert without opening a new one', async () => {
  const github = fakeGitHub();
  await notifyInstructionReadiness({ github, assignee: 'natenolting', readiness: missing });
  const result = await notifyInstructionReadiness({ github, assignee: 'natenolting', readiness: { ...missing, ready: true, status: 'ready' } });
  assert.equal(result.closedResolvedIssue, true);
  assert.equal(github.calls[1].method, 'PATCH'); assert.equal(github.calls[1].body.state, 'closed');
  assert.equal(github.issues.length, 1);
});
