import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://dulang.example', // change to the real domain
  output: 'static', // pages are prebuilt; API routes opt out with `prerender = false`
  adapter: cloudflare({ imageService: 'compile' }),
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
});
