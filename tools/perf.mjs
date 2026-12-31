// npm run perf: кадры и память в видимом окне настоящего Chrome, 1366×768, процессор замедлен в 4 раза.
import './browsers.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const { chromium } = await import('@playwright/test');
const { decemberRun } = await import('../src/core/may.ts');
const { newRun } = await import('../src/core/rules.ts');
const { encodeRun, encodeMeta, newMeta } = await import('../src/core/save.ts');
const { ALL_LESSONS } = await import('../src/core/firstWeek.ts');

const PORT = 4180, url = process.argv[2] ?? `http://localhost:${PORT}/`;
const server = process.argv[2] ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
let id = 1;
const p = (code, power) => ({ id: id++, code, power, age: 0, sticker: null, parts: [code], fresh: false, iced: false });
const base = { ...newRun(3), week: 7, themes: ['home', 'health', 'money', 'family', 'work', 'neigh', 'phone'], tutor: 3 };
// 15 дел на дверце, среди них чудовища; сегодня четыре пластиковых.
const door = { ...base, day: 2, phase: 'day', cells: [[], [], [p('mom', 9), p('dentist', 9), p('uncle', 9), p('tax', 5)], [p('gym', 8), p('diet', 4), p('clean', 8)], [p('lift', 3), p('drill', 2), p('leak', 9)], [p('dishes', 8), p('report', 8)], [p('nephew', 9), p('guests', 8), p('rent', 8)]] };
const night = { ...door, cells: [[], [], [], ...door.cells.slice(3)] };
const boss = { ...base, day: 6, phase: 'morning', spoons: 60, weekSpoons: 60, cells: [[], [], [], [], [], [], [p('tax', 20), p('dentist', 16), p('guests', 9), p('rent', 8), p('mom', 7)]] };
// Последнее воскресенье: дела из одних тем, трое боссов года – из других. Больше тем разом игра не держит.
const year = { ...decemberRun(), week: 28, day: 6, phase: 'morning', spoons: 80, weekSpoons: 80, cells: [[], [], [], [], [], [], [p('router', 9), p('garden', 8), p('drill', 2), p('hello', 6), p('fence', 3)]] };

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1400,900', '--window-position=40,40', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const rows = [], errors = [];
let memory = 0, heap = 0;
const taken = {};
async function scene(name, state, act) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(([r, m]) => { localStorage.setItem('starting-monday/run', r); localStorage.setItem('starting-monday/meta', m); }, [encodeRun({ state, checkpoint: state }), encodeMeta({ ...newMeta(), runs: 1, lessons: ALL_LESSONS })]);
  await page.bringToFront();
  await page.goto(`${url}?debug=1&go=1`);
  await page.waitForFunction(() => window.__sm?.scene !== 'busy' && window.__sm?.scene !== 'title');
  await page.waitForTimeout(2500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const f = (window.__f = []); let last = 0; const t = (n) => { if (last) f.push(n - last); last = n; if (window.__f) requestAnimationFrame(t); }; requestAnimationFrame(t); });
  await act(page);
  const frames = await page.evaluate(() => { const f = window.__f; window.__f = null; return f; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const sorted = frames.slice().sort((a, b) => a - b), at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  rows.push({ name, n: frames.length, median: 1000 / at(0.5), p95: at(0.95), worst: at(1) });
  heap = Math.max(heap, await page.evaluate(() => performance.memory.usedJSHeapSize / 1048576));
  // Память процесса страницы целиком: куча, картинки и буферы.
  try {
    const { processInfo } = await (await browser.newBrowserCDPSession()).send('SystemInfo.getProcessInfo');
    const ids = processInfo.filter((x) => x.type === 'renderer').map((x) => x.id);
    const out = execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | ForEach-Object { $_.PrivateMemorySize64 }`]).toString();
    taken[name] = Math.max(...out.trim().split(/\s+/).map((x) => +x / 1048576));
    memory = Math.max(memory, taken[name]);
  } catch { /* не Windows: остается куча */ }
  await page.close();
}
const at = (page, x, y) => page.evaluate(([a, b]) => window.__sm.at(a, b), [x, y]);

try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(url)).ok) break; } catch { /* сервер поднимается */ } await new Promise((r) => setTimeout(r, 150)); }
  await scene('15 дел на дверце, покой', door, (page) => page.waitForTimeout(4000));
  await scene('перенос по всей неделе', door, async (page) => {
    const c = await page.evaluate(() => window.__sm.card(window.__sm.state.cells[2][0].id));
    await page.mouse.move(c.x, c.y); await page.mouse.down();
    for (let i = 0; i < 160; i++) { const q = await at(page, 800 + 640 * Math.sin(i / 9), 460 + 90 * Math.sin(i / 5)); await page.mouse.move(q.x, q.y); await page.waitForTimeout(16); }
    const q = await at(page, 800, 100); await page.mouse.move(q.x, q.y); await page.mouse.up();
  });
  await scene('ночь со встречами', night, async (page) => { const q = await at(page, 1516, 800); await page.mouse.click(q.x, q.y); await page.waitForTimeout(6000); });
  await scene('бой: удержание, 110 мс на удар', boss, async (page) => { const q = await at(page, 836, 470); await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.waitForTimeout(5000); await page.mouse.up(); });
  await scene('31 декабря: трое боссов года', year, async (page) => { const q = await at(page, 836, 470); await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.waitForTimeout(5000); await page.mouse.up(); });

  // Лист грузит чужие темы и должен их вернуть: память после него входит в общий предел.
  await scene('лист «Как играть», все вкладки', door, async (page) => {
    const click = async (x, y) => { const q = await at(page, x, y); await page.mouse.click(q.x, q.y); await page.waitForTimeout(1300); };
    await click(1566, 52);
    for (const i of [1, 2, 3, 0]) await click(800 + (i - 1.5) * 342, 161);
    await click(1410, 95);
  });
  // Журнал показывает все восемь тем разом: самый тяжелый по памяти экран. Меряем, пока он открыт.
  await scene('журнал, все сорок портретов', door, async (page) => {
    const go = async (x, y, ms) => { const q = await at(page, x, y); await page.mouse.click(q.x, q.y); await page.waitForTimeout(ms); };
    await go(1026, 852, 900); await go(800, 350, 0);
    await page.waitForFunction(() => window.__sm.journal?.portraits === 40);
    for (let i = 0; i < 8; i++) { const q = await at(page, 180 + i * 100, 232 + (i % 5) * 128); await page.mouse.move(q.x, q.y); await page.waitForTimeout(350); }
  });

  // Первая загрузка по каналу 10 Мбит/с в чистом профиле.
  const fresh = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await fresh.newPage();
  const cdp = await fresh.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 1.25e6, uploadThroughput: 1.25e6 });
  let bytes = 0; const foreign = [];
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
  cdp.on('Network.requestWillBeSent', (e) => { if (!e.request.url.startsWith(new URL(url).origin) && !/^(data|blob):/.test(e.request.url)) foreign.push(e.request.url); });
  const t = Date.now();
  await page.goto(`${url}?debug=1`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  const first = Date.now() - t, firstBytes = bytes;
  const start = await at(page, 800, 520);
  await page.mouse.click(start.x, start.y);
  await page.waitForFunction(() => ['lesson', 'day'].includes(window.__sm.scene), null, { timeout: 30000 });
  const play = Date.now() - t, playBytes = bytes;
  await page.waitForFunction(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('-n.webp')).length >= 8, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const allBytes = bytes;
  await fresh.close();

  const ru = (x, d = 1) => x.toFixed(d).replace('.', ',');
  const ok = rows.every((r) => /^(лист|журнал)/.test(r.name) || (r.median >= 50 && r.p95 <= 33)) && memory <= 250 && first <= 3000 && playBytes <= 2.5 * 1048576 && allBytes <= 7 * 1048576 && !foreign.length && !errors.length;
  const text = `# Скорость

Команда: \`npm run perf\`. Видимое окно настоящего Chrome ${browser.version()}, 1366×768, процессор замедлен в 4 раза. Адрес: ${process.argv[2] ? url : 'сборка на этом компьютере'}.

| Сцена | Кадров в секунду, медиана | 95 % кадров не дольше, мс | Самый долгий, мс | Кадров | Память, МБ |
| --- | --- | --- | --- | --- | --- |
${rows.map((r) => `| ${r.name} | ${ru(r.median, 0)} | ${ru(r.p95)} | ${ru(r.worst, 0)} | ${r.n} | ${taken[r.name] ? ru(taken[r.name], 0) : '–'} |`).join('\n')}

Цель игровых сцен: медиана не ниже 50, 95 % кадров не дольше 33 мс. Лист и журнал здесь ради памяти: они догружают темы, и в момент загрузки кадры длиннее.

| Что | Получилось | Цель |
| --- | --- | --- |
| Память процесса страницы, МБ | ${ru(memory, 0)} | до 250 |
| Из них куча JavaScript, МБ | ${ru(heap, 0)} | – |
| Первый щелчок возможен, с, канал 10 Мбит/с | ${ru(first / 1000)} | до 3 |
| Первая карточка обучения на экране, с, если сразу нажать «Начать» | ${ru(play / 1000)} | – |
| Скачано до первого щелчка, МБ | ${ru(firstBytes / 1048576, 2)} | – |
| Скачано до первого дня, МБ | ${ru(playBytes / 1048576, 2)} | до 2,5 |
| Скачано всего, МБ | ${ru(allBytes / 1048576, 2)} | до 7 |
| Запросов на чужие домены | ${foreign.length} | 0 |

Замедление касается процессора, видеокарта та, что в компьютере: ${JSON.parse(JSON.stringify(await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo'))).gpu.devices.map((d) => d.deviceString || d.vendorString).filter(Boolean).join(', ') || 'не определена'}. На ноутбуке со встроенной графикой числа могут быть ниже.
`;
  writeFileSync('reports/performance.md', text);
  console.log(text, ok ? 'всё в целях' : 'есть промахи', errors, foreign);
  process.exitCode = ok ? 0 : 1;
} finally { await browser.close(); server?.kill(); }
