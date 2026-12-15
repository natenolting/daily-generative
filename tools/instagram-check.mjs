import { connectInstagram } from './instagram-api.mjs';
import { readFile } from 'node:fs/promises';
try {
  const config = JSON.parse(await readFile(new URL('../config/instagram.json', import.meta.url), 'utf8'));
  const { account, limit } = await connectInstagram({
    token: process.env.INSTAGRAM_ACCESS_TOKEN,
    accountId: config.accountId,
    username: config.username,
    version: config.apiVersion,
    host: config.apiHost,
  });
  console.log(JSON.stringify({ verified: true, account, quotaUsage: limit.data?.[0]?.quota_usage, published: false }, null, 2));
} catch (error) { console.error(error.message); process.exitCode = 1; }
