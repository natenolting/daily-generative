import { matchingReceipt, chicagoClock } from '../tools/publication-receipt.mjs';

const repo = 'natenolting/daily-generative';
const username = 'asinterpreted';
async function github(env, endpoint, method = 'GET', body, fetcher = fetch) {
  const res = await fetcher('https://api.github.com/repos/' + repo + '/' + endpoint, {
    method, headers: {Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'asinterpreted-watchdog', 'Content-Type': 'application/json'},
    ...(body ? {body: JSON.stringify(body)} : {}), redirect: 'error', signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error('GitHub watchdog request failed: HTTP ' + res.status);
  return res.status === 204 ? null : res.json();
}
// Use a dedicated issue per Chicago date; no direct Instagram or R2 ledger writes.
async function alert(env, get, date, reason) {
  const title = 'Daily Instagram: publication unverified ' + date;
  const marker = '<!-- asinterpreted-watchdog:' + date + ' -->';
  const existing = await get('issues?state=all&per_page=100&creator=' + encodeURIComponent('natenolting'));
  if (Array.isArray(existing) && existing.some(issue => !issue.pull_request && issue.title === title && issue.body?.includes(marker))) return;
  const key = username + '/watchdog/' + date + '/alert.json';
  const claimed = await env.ARCHIVE.put(key, JSON.stringify({date}), {onlyIf:{etagDoesNotMatch:'*'}});
  if (!claimed) return;
  try {
    await get('issues','POST',{title,assignees:['natenolting'],body:marker + '\n\n@natenolting — No verified Instagram publication at or after 11:00 AM Central.\n\n' + reason + '\n\nCheck [Daily Instagram](https://github.com/' + repo + '/actions/workflows/daily-instagram.yml). Do not manually republish an uncertain result.'});
  } catch (error) {
    // Preserve the claim on ambiguous HTTP outcomes: avoid duplicate alerts.
    throw error;
  }
}
function queuedWork(queue, state) {
  if (queue?.schemaVersion !== 1 || !Array.isArray(queue.entries) || !['pause','repeat-last'].includes(queue.whenEmpty))
    throw new Error('Invalid production queue');
  const published = Object.values(state.days).filter(day=>day.status==='published');
  const consumed = new Set(published.map(day=>day.queueKey).filter(Boolean));
  for (const day of published.filter(day=>!day.queueKey && !day.queueSelection && day.instruction)) {
    const match=queue.entries.find(e=>e.key===e.instruction && e.instruction===day.instruction && !consumed.has(e.key));
    if(match) consumed.add(match.key);
  }
  return queue.whenEmpty==='repeat-last' || queue.entries.some(e=>!consumed.has(e.key));
}
async function readJson(bucket, key) {
  const object = await bucket.get(key);
  return object ? object.json() : null;
}
export async function watchdog(env, now = new Date(), fetcher = fetch) {
  const {date, minute} = chicagoClock(now);
  if (env.WATCHDOG_ENABLED !== 'true') return {status:'disabled',date};
  if (minute < 645 || minute >= 720) return {status:'outside-window',date};
  if (!env.ARCHIVE || !env.GITHUB_TOKEN) throw new Error('Watchdog bindings are missing');
  const get = (endpoint, method, body) => github(env, endpoint, method, body, fetcher);
  const notify = async reason => {
    if (minute >= 660) await alert(env,get,date,reason);
  };
  const state = await readJson(env.ARCHIVE, username + '/state.json');
  if (state?.schemaVersion !== 1 || state.username !== username || state.accountId !== '17841474574518634' || !state.days)
    throw new Error('Unexpected production ledger');
  const entry = state.days[date];
  if (entry?.status === 'published') {
    const prefix = username + '/archive/post-' + String(entry.post).padStart(3,'0');
    const receipt = await readJson(env.ARCHIVE, prefix + '/publication.json');
    if (!matchingReceipt(entry, receipt, date)) {
      await notify('Published ledger has no matching durable receipt; inspect manually.');
      throw new Error('Published ledger has no matching receipt; inspect manually');
    }
    return {status:'verified',date,post:entry.post,permalink:entry.permalink};
  }
  // Respect the repository's production kill switch. Missing/disabled is not a retry condition.
  const activation = await get('actions/variables/INSTAGRAM_DAILY_ENABLED');
  if (activation.value !== 'true') return {status:'publishing-disabled',date};
  const pending = Object.values(state.days).find(day => day.status !== 'published');
  if (pending && pending.date !== date) {
    await notify('An unfinished prior-day publication blocks the queue.');
    return {status:'prior-day-blocked',date};
  }
  if (!entry) {
    const queueResponse = await get('contents/config/instruction-queue.json?ref=main');
    if (queueResponse.encoding !== 'base64' || typeof queueResponse.content !== 'string') throw new Error('Unexpected queue response');
    const bytes = Uint8Array.from(atob(queueResponse.content.replace(/\s/g,'')), c=>c.charCodeAt(0));
    if (!queuedWork(JSON.parse(new TextDecoder().decode(bytes)),state)) return {status:'queue-empty',date};
  }
  await notify('No matching publication receipt yet. The watchdog will request safe recovery if no publishing run or lease is active.');
  if (state.lease && Date.parse(state.lease.expiresAt) > now.valueOf()) return {status:'lease-active',date};
  // Never create a new publication request while a previous result is uncertain.
  const mode = entry && (entry.mediaId || ['publishing','uncertain','published-unrecorded'].includes(entry.status)) ? 'reconcile' : 'publish';
  const response = await get('actions/workflows/daily-instagram.yml/runs?branch=main&per_page=50');
  if (!Array.isArray(response.workflow_runs)) throw new Error('Unexpected Actions response');
  if (response.workflow_runs.some(run => run.status !== 'completed')) return {status:'workflow-active',date};
  // Dispatch at most once per Chicago 15-minute slot using atomic R2 create.
  // Claim before dispatch: an ambiguous HTTP response must not cause immediate duplicate dispatch.
  const slot = Math.floor(minute / 15);
  const key = username + '/watchdog/' + date + '/' + slot + '.json';
  const claimed = await env.ARCHIVE.put(key, JSON.stringify({date,slot,mode}), {onlyIf:{etagDoesNotMatch:'*'}});
  if (!claimed) return {status:'already-requested',date};
  await get('actions/workflows/daily-instagram.yml/dispatches','POST',{ref:'main',inputs:{mode}});
  return {status:'recovery-requested',date,mode};
}
export default {
  async scheduled(controller, env) {
    const result = await watchdog(env, new Date());
    console.log(JSON.stringify(result));
  }
};
