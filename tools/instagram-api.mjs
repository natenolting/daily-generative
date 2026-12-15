// Never put access tokens in URLs, logs, returned objects, or error messages.
const HOSTS = ['https://graph.facebook.com', 'https://graph.instagram.com'];
export class InstagramApi {
  constructor({ token, host = HOSTS[0], version = 'v27.0', fetchImpl = fetch }) {
    if (!token?.trim()) throw new Error('INSTAGRAM_ACCESS_TOKEN is missing');
    if (!HOSTS.includes(host) || !/^v\d+\.\d+$/.test(version)) throw new Error('Invalid Instagram API configuration');
    this.token = token; this.host = host; this.version = version; this.fetch = fetchImpl;
  }
  async request(method, endpoint, params = {}) {
    if (!/^[a-zA-Z0-9_/-]+$/.test(endpoint)) throw new Error('Invalid API endpoint');
    const url = new URL(`${this.host}/${this.version}/${endpoint}`);
    const form = new URLSearchParams(params);
    if (method === 'GET') url.search = form.toString();
    let response;
    try {
      response = await this.fetch(url, {
        method, headers: { Authorization: `Bearer ${this.token}` },
        ...(method === 'POST' ? { body: form } : {}),
        signal: AbortSignal.timeout(60000), redirect: 'error',
      });
    } catch { throw new Error(`Meta ${method} ${endpoint}: network failure; reconcile before retrying a publish`); }
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.error) {
      const code = Number.isInteger(body.error?.code) ? body.error.code : 'unknown';
      throw new Error(`Meta ${method} ${endpoint}: HTTP ${response.status}, code ${code}`);
    }
    return body;
  }
  get(endpoint, params) { return this.request('GET', endpoint, params); }
  post(endpoint, params) { return this.request('POST', endpoint, params); }
}

export async function connectInstagram({ token, accountId, username, version = 'v27.0', host, fetchImpl }) {
  if (!/^\d+$/.test(accountId || '') || !/^[a-zA-Z0-9._]+$/.test(username || '')) throw new Error('Expected account ID and username are required');
  const attempts = [];
  for (const candidate of host ? [host] : HOSTS) {
    const api = new InstagramApi({ token, host: candidate, version, fetchImpl });
    try {
      const profile = await api.get(accountId, { fields: 'id,username' });
      if (String(profile.id) !== accountId || profile.username?.toLowerCase() !== username.toLowerCase()) {
        throw new Error('Instagram account identity does not match the configured account');
      }
      const limit = await api.get(`${accountId}/content_publishing_limit`, { fields: 'quota_usage,config' });
      return { api, account: { id: accountId, username: profile.username, host: candidate, version }, limit };
    } catch (error) { attempts.push(error.message); }
  }
  throw new Error(`Instagram connection check failed. ${attempts.join('; ')}`);
}
