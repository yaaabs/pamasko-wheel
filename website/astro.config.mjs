import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  site: process.env.SITE_URL,
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
    // Resolve TypeScript settings within the standalone website.
    tsconfig: fileURLToPath(new URL('./tsconfig.json', import.meta.url)),
  },
});
