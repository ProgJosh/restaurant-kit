import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'dulang',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    env: {
      DB: bindings.d1({ name: 'dulang', id: 'a8171066-8a9a-4212-b1c1-9d27d1d06574' }),
      // From Cloudflare Access, for the staff pages. While empty, the live site lets nobody in.
      ACCESS_TEAM_DOMAIN: bindings.text(''), // yourteam.cloudflareaccess.com
      ACCESS_AUD: bindings.text(''), // the Access application's Audience tag
    },
  },
});
