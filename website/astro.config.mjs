import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  site: process.env.SITE_URL,
  output: 'static',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // Resolve TypeScript settings within the standalone website.
    tsconfig: fileURLToPath(new URL('./tsconfig.json', import.meta.url)),
  },
});
