import { connectInstagram } from './instagram-api.mjs';
try {
  const { account, limit } = await connectInstagram({
    token: process.env.INSTAGRAM_ACCESS_TOKEN,
    accountId: process.env.INSTAGRAM_ACCOUNT_ID || '17841474574518634',
    username: 'asinterpreted',
    version: process.env.INSTAGRAM_API_VERSION || 'v27.0',
    host: process.env.INSTAGRAM_API_HOST || undefined,
  });
  console.log(JSON.stringify({ verified: true, account, publishingQuota: limit, published: false }, null, 2));
} catch (error) { console.error(error.message); process.exitCode = 1; }
