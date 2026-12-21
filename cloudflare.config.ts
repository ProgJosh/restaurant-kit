import { bindings, defineConfig } from 'cf/config';

// True only for `npm run dev`
const forDev = process.env.npm_lifecycle_event === 'dev';

export default defineConfig({
  worker: {
    name: 'dulang',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    env: {
      DB: bindings.d1({ name: 'dulang', id: 'a8171066-8a9a-4212-b1c1-9d27d1d06574' }),
      // From Cloudflare Access, for the staff pages. If either is empty, the live site lets nobody in.
      ACCESS_TEAM_DOMAIN: bindings.text('dulang-restaurant.cloudflareaccess.com'), // the Zero Trust team domain
      ACCESS_AUD: bindings.text('15f1fc76a3df6d87d585986ac0d4371b351b614c4189b90ef75ccaf53ab5490e'), // the Access application's Audience tag (the 'Dulang staff' application)
      // Turnstile spam check on the order and reservation forms (the 'Dulang order and reservation forms' widget).
      // The site key is public. The secret is uploaded at deploy, never written here. `npm run dev` uses test keys instead.
      TURNSTILE_SITE_KEY: bindings.text('0x4AAAAAAG6EAm8k1xb3npO5'),
      TURNSTILE_SECRET: bindings.secret(),
      // PayMongo online payment uses two more secrets, PAYMONGO_SECRET_KEY and PAYMONGO_WEBHOOK_SECRET. They are NOT declared for a
      // deploy: a declared secret must exist before every deploy, and these only exist once you have a PayMongo account. Upload them with
      // `npm run deploy -- --secrets-file .secrets/paymongo.json` (see the README). With none set, checkout offers cash only.
      // `npm run dev` does declare them (and PAYMONGO_API_BASE, a stand-in server for trying the flow), because that is the only way
      // the dev server reads them from .dev.vars. Never read a key through import.meta.env: the build copies it into the deployed code.
      ...(forDev ? { PAYMONGO_SECRET_KEY: bindings.secret(), PAYMONGO_WEBHOOK_SECRET: bindings.secret(), PAYMONGO_API_BASE: bindings.secret() } : {}),
    },
  },
});
