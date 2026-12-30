import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';
/** Полный адрес нужен только картинке для ссылки; в GitHub Actions его дает configure-pages. */
const site = (process.env.SITE_URL ?? '').replace(/\/$/, '');

export default defineConfig({
  plugins: [{ name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', site ? `${site}/` : './') }],
  base: './',
  // Запись голоса необязательна: без нее дела бормочут синтезом.
  define: { __VOICE__: JSON.stringify(existsSync('public/audio/voice.mp3')) },
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
