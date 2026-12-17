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
  const state = await readJson(env.ARCHIVE, username + '/state.json');
  if (state?.schemaVersion !== 1 || state.username !== username || state.accountId !== '17841474574518634' || !state.days)
    throw new Error('Unexpected production ledger');
  const entry = state.days[date];
  if (entry?.status === 'published') {
    const prefix = username + '/archive/post-' + String(entry.post).padStart(3,'0');
    const receipt = await readJson(env.ARCHIVE, prefix + '/publication.json');
    if (!matchingReceipt(entry, receipt, date)) throw new Error('Published ledger has no matching receipt; inspect manually');
    return {status:'verified',date,post:entry.post,permalink:entry.permalink};
  }
  // Respect the repository's production kill switch. Missing/disabled is not a retry condition.
  const activation = await get('actions/variables/INSTAGRAM_DAILY_ENABLED');
  if (activation.value !== 'true') return {status:'publishing-disabled',date};
  const pending = Object.values(state.days).find(day => day.status !== 'published');
  if (pending && pending.date !== date) return {status:'prior-day-blocked',date};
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
