// npm run test:e2e: Playwright с браузерами с диска проекта.
import './browsers.mjs';
import { spawnSync } from 'node:child_process';
const cli = new URL('../node_modules/@playwright/test/cli.js', import.meta.url);
const { fileURLToPath } = await import('node:url');
process.exit(spawnSync(process.execPath, [fileURLToPath(cli), ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
