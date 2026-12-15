const marker = '<!-- asinterpreted-readiness -->';
const issueTitle = 'As Interpreted: daily publishing needs attention';
const fromWorkflow = item => item.user?.login === 'github-actions[bot]';
const dayMarker = date => `<!-- readiness-date:${date} -->`;

export class GitHubIssues {
  constructor({ token, repository, fetchImpl = fetch }) {
    if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repository || '')) throw new Error('GitHub notification credentials or repository are missing');
    this.token = token; this.repository = repository; this.fetch = fetchImpl;
  }
  async request(method, endpoint, body) {
    let response;
    try {
      response = await this.fetch(`https://api.github.com/repos/${this.repository}/${endpoint}`, {
        method, headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
        ...(body ? { body: JSON.stringify(body) } : {}), redirect: 'error', signal: AbortSignal.timeout(30000),
      });
    } catch { throw new Error('GitHub readiness notification request failed'); }
    if (!response.ok) throw new Error(`GitHub readiness notification failed: HTTP ${response.status}`);
    return response.json();
  }
  async list(endpoint) {
    const all = [];
    for (let page = 1; ; page++) {
      const batch = await this.request('GET', `${endpoint}${endpoint.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      if (!Array.isArray(batch)) throw new Error('Unexpected GitHub list response');
      all.push(...batch);
      if (batch.length < 100) return all;
    }
  }
}

export async function notifyInstructionReadiness({ github, readiness, assignee }) {
  if (!/^[\w-]+$/.test(assignee || '') || !/^\d{4}-\d{2}-\d{2}$/.test(readiness.date)) throw new Error('Invalid readiness notification recipient or date');
  const issues = await github.list('issues?state=open');
  const issue = issues.find(issue => !issue.pull_request && fromWorkflow(issue) && issue.title === issueTitle && issue.body?.includes(marker));
  if (readiness.ready) {
    if (issue) await github.request('PATCH', `issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
    return { notified: false, closedResolvedIssue: Boolean(issue) };
  }
  const body = `${marker}\n${dayMarker(readiness.date)}\n\n@${assignee} — the ${readiness.date} publishing check needs attention before **10:15 a.m. Central**.\n\n${readiness.reason}\n\n${readiness.status === 'queue-empty' ? 'Add a new instruction to the inbox, then draft, approve, preserve, and queue it. No post number will be consumed while the queue is empty.' : 'Review the workflow and resolve this blocker before resuming daily publication.'}\n\nThe check will remind you once per day while this remains unresolved.`;
  if (!issue) {
    const created = await github.request('POST', 'issues', {
      title: issueTitle, body, assignees: [assignee],
    });
    return { notified: true, issueUrl: created.html_url };
  }
  if (issue.body.includes(dayMarker(readiness.date))) return { notified: false, alreadyNotifiedToday: true, issueUrl: issue.html_url };
  const comments = await github.list(`issues/${issue.number}/comments`);
  if (comments.some(comment => fromWorkflow(comment) && comment.body?.includes(dayMarker(readiness.date)))) return { notified: false, alreadyNotifiedToday: true, issueUrl: issue.html_url };
  await github.request('POST', `issues/${issue.number}/comments`, { body });
  return { notified: true, issueUrl: issue.html_url };
}
