// Браузеры Playwright лежат рядом с проектом, на том же диске. В CI папки нет, там работает обычное место.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const local = fileURLToPath(new URL('../../.playwright', import.meta.url));
if (existsSync(local)) process.env.PLAYWRIGHT_BROWSERS_PATH ??= local;
