// Registers the PayMongo webhook ONCE and saves the keys for the deploy. Run it after you have put your PayMongo
// secret key in .env.local:  PAYMONGO_SECRET_KEY=sk_test_...
//   npm run paymongo:webhook -- https://your-site.example
// It never prints a key. It writes .secrets/paymongo.json (git-ignored), which you then upload with:
//   npm run deploy -- --secrets-file .secrets/paymongo.json
// (JSON, not .env, because the deploy expands $ signs inside .env values.)
// PayMongo advises creating the webhook once, so this refuses to run again while that file exists.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const site = (process.argv[2] ?? '').replace(/\/+$/, '');
if (!/^https:\/\/[^/]+$/.test(site)) {
  console.error('Give the public https address of the site, for example: npm run paymongo:webhook -- https://dulang.example.workers.dev');
  process.exit(1);
}
const file = '.secrets/paymongo.json';
if (existsSync(file)) {
  console.error(`${file} already exists, so the webhook was made before. Delete the webhook in the PayMongo dashboard and that file first if you really want a new one.`);
  process.exit(1);
}

// .env.local, or the environment
const fromFile = existsSync('.env.local') ? Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {};
const key = process.env.PAYMONGO_SECRET_KEY || fromFile.PAYMONGO_SECRET_KEY;
if (!key?.startsWith('sk_')) {
  console.error('Put your PayMongo secret key in .env.local first, as PAYMONGO_SECRET_KEY=sk_test_...');
  process.exit(1);
}
const api = process.env.PAYMONGO_API_BASE || 'https://api.paymongo.com/v1';

const response = await fetch(`${api}/webhooks`, {
  method: 'POST',
  headers: { authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`, 'content-type': 'application/json' },
  body: JSON.stringify({ data: { attributes: { url: `${site}/api/paymongo/webhook`, events: ['checkout_session.payment.paid'] } } }),
}).catch(() => null);
const body = await response?.json().catch(() => null);
const signing = body?.data?.attributes?.secret_key;
if (!response?.ok || !signing) {
  console.error(`PayMongo did not create the webhook (${response?.status ?? 'no answer'}): ${body?.errors?.[0]?.detail ?? 'unknown error'}`);
  process.exit(1);
}

mkdirSync('.secrets', { recursive: true });
writeFileSync(file, `${JSON.stringify({ PAYMONGO_SECRET_KEY: key, PAYMONGO_WEBHOOK_SECRET: signing }, null, 2)}\n`, { mode: 0o600 });
console.log(`Webhook ${body.data.id} created for ${site}/api/paymongo/webhook.`);
console.log(`The keys are saved in ${file}. Deploy with: npm run deploy -- --secrets-file ${file}`);
