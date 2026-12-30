import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  // Запись голоса необязательна: без нее дела бормочут синтезом.
  define: { __VOICE__: JSON.stringify(existsSync('public/audio/voice.mp3')) },
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
