import { bindings, defineConfig } from 'cf/config';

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
    },
  },
});
