// Картинка для ссылки (1200×630), значок вкладки и снимки для README и onepager. Нужен запущенный npm run dev.
import './browsers.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = await import('@playwright/test');
const { newRun } = await import('../src/core/rules.ts');
const { encodeRun, encodeMeta, newMeta } = await import('../src/core/save.ts');
const { ALL_LESSONS } = await import('../src/core/firstWeek.ts');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

const p = (id, code, power) => ({ id, code, power, age: 0, sticker: null, parts: [code], fresh: false, iced: false });
const state = { ...newRun(3), tutor: 3, week: 2, day: 6, phase: 'morning', spoons: 12, weekSpoons: 20, coupons: 14, habits: ['ladle', 'thick', 'clip'], cells: [[], [], [], [], [], [], [p(1, 'tax', 6), p(2, 'dentist', 4), p(3, 'guests', 3)]] };
const page = await browser.newPage({ viewport: { width: 1200, height: 675 } });
await page.addInitScript(([r, m]) => { localStorage.setItem('starting-monday/run', r); localStorage.setItem('starting-monday/meta', m); }, [encodeRun({ state, checkpoint: state }), encodeMeta({ ...newMeta(), runs: 1, lessons: ALL_LESSONS, settings: { ...newMeta().settings, lang: 'ru' } })]);
await page.goto('http://localhost:5173/?debug=1&go=1');
await page.waitForFunction(() => window.__sm?.scene === 'boss');
await page.waitForTimeout(1600);
await page.screenshot({ path: 'public/cover.jpg', type: 'jpeg', quality: 84, clip: { x: 0, y: 0, width: 1200, height: 630 } });

mkdirSync('docs/img', { recursive: true });
const day = { ...state, week: 6, day: 3, phase: 'day', spoons: 11, coupons: 9, nerves: 8, habits: ['ladle', 'thick', 'clip', 'perfect'], foods: ['coffee', 'pelmeni'], cells: [[], [], [], [p(1, 'uncle', 3), p(2, 'cake', 2)], [p(3, 'dentist', 8)], [p(4, 'dishes', 4), p(5, 'cold', 2)], [p(6, 'gym', 3), p(7, 'guests', 3)]] };
const night = { ...day, cells: [[], [], [], [], [p(3, 'mom', 1), p(8, 'dentist', 4)], [p(4, 'dishes', 4), p(5, 'cold', 2)], [p(6, 'gym', 3), p(7, 'guests', 3), p(1, 'uncle', 3)]] };
const shop = { ...day, day: 6, phase: 'shop', coupons: 14, cells: [[], [], [], [], [], [], []], shop: { habits: ['brunch', 'stash'], foods: ['coffee', 'pelmeni'], rerolls: 0 } };
for (const [name, s, act] of [
  ['day', day, async (q) => { const c = await q.evaluate(() => window.__sm.card(window.__sm.state.cells[3][0].id)); const to = await q.evaluate(() => window.__sm.day(4)); await q.mouse.move(c.x, c.y); await q.mouse.down(); await q.mouse.move(c.x + 30, c.y, { steps: 3 }); await q.mouse.move(to.x + 4, to.y - 60, { steps: 14 }); await q.waitForTimeout(700); }],
  ['night', night, async (q) => { const c = await q.evaluate(() => window.__sm.at(1516, 800)); await q.mouse.click(c.x, c.y); await q.waitForTimeout(2650); }],
  ['sunday', state, async (q) => { await q.waitForFunction(() => window.__sm.scene === 'boss'); await q.waitForTimeout(1500); const c = await q.evaluate(() => window.__sm.at(836, 470)); await q.mouse.click(c.x, c.y); await q.waitForTimeout(210); }],
  ['shop', shop, async (q) => { await q.waitForTimeout(1500); }],
]) {
  const q = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await q.addInitScript(([r, m]) => { localStorage.setItem('starting-monday/run', r); localStorage.setItem('starting-monday/meta', m); }, [encodeRun({ state: s, checkpoint: s }), encodeMeta({ ...newMeta(), runs: 1, lessons: ALL_LESSONS, settings: { ...newMeta().settings, lang: 'ru' } })]);
  await q.goto('http://localhost:5173/?debug=1&go=1');
  await q.waitForFunction(() => window.__sm && window.__sm.scene !== 'title');
  await q.waitForTimeout(1800);
  await act(q);
  await q.screenshot({ path: `docs/img/${name}.jpg`, type: 'jpeg', quality: 82 });
  await q.close();
}

const icon = await browser.newPage({ viewport: { width: 128, height: 128 } });
const svg = readFileSync('style/cast/dishes-1.svg').toString('base64');
await icon.setContent(`<body style="margin:0;background:transparent"><img style="width:128px;height:128px;object-fit:contain" src="data:image/svg+xml;base64,${svg}">`);
await icon.waitForTimeout(150);
writeFileSync('public/icon.png', await icon.screenshot({ omitBackground: true }));
await browser.close();
console.log('готово: public/cover.jpg, public/icon.png, docs/img');
