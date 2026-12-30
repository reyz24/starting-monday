import { expect, test } from '@playwright/test';
import { LONG, card, clickAt, day, drag, hit, open, prob, ready, sleep, state, watch } from './helpers.ts';
import { playUntil, where } from './play.ts';

test('новый игрок видит ночь с Мамой и Стоматологом не позже 50-й секунды', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(1500);
  const start = Date.now();
  await clickAt(page, 800, 520);
  await page.waitForFunction(() => window.__sm.scene === 'day');
  // Обычный темп: прочитал записку – сделал. На каждое действие 2–3 секунды.
  const think = (ms: number): Promise<void> => page.waitForTimeout(ms);
  await think(3000);
  await page.screenshot({ path: 'test-shots/tutor-1.png' });
  await hit(page, 'dishes');
  await think(3500);
  await page.screenshot({ path: 'test-shots/tutor-2.png' });
  await drag(page, 'dentist', 1);
  await think(2500);
  await sleep(page);
  await where(page);
  await think(3500);
  await page.screenshot({ path: 'test-shots/tutor-3.png' });
  await drag(page, 'mom', 2);
  await think(2500);
  await drag(page, 'dentist', 2);
  await think(2500);
  await sleep(page);
  expect((await state(page)).journal).toEqual(['mom+dentist']);
  const seconds = (Date.now() - start) / 1000;
  console.log(`встреча началась на ${seconds.toFixed(0)}-й секунде`);
  expect(seconds).toBeLessThan(50);
  expect(errors).toEqual([]);
});

test('подсказку нельзя обойти, но она не ломает игру', async ({ page }) => {
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(500);
  await clickAt(page, 800, 520);
  await page.waitForFunction(() => window.__sm.idle);
  await drag(page, 'dishes', 3);
  expect((await state(page)).cells[0]).toHaveLength(1);
  await sleep(page);
  expect((await state(page)).day).toBe(0);
  await hit(page, 'dishes');
  await page.waitForFunction(() => window.__sm.idle && window.__sm.state.cells[0]!.some((p) => p.code === 'dentist'));
  await drag(page, 'dentist', 4);
  await ready(page);
  // На место дело возвращает пружина: idle ее не ждет.
  await expect.poll(async () => (await card(page, 'dentist')).home).toBe(true);
  expect((await state(page)).cells[0]).toHaveLength(1);
});

test('второй заход начинается без подсказок, журнал и галерея переживают перезагрузку', async ({ page }) => {
  await open(page, day(6, { 6: [prob('gym', 2)] }, { phase: 'morning' }), { runs: 1, journal: ['mom+dentist'] });
  await page.waitForFunction(() => window.__sm.scene === 'boss');
  await page.waitForTimeout(400);
  await clickAt(page, 836, 470); await clickAt(page, 836, 470);
  await page.waitForFunction(() => window.__sm.scene === 'photo');
  const meta = await page.evaluate(() => window.__sm.meta);
  expect([meta.journal, meta.gallery.length, meta.gallery[0]!.power]).toEqual([['mom+dentist'], 1, 2]);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  expect(await page.evaluate(() => window.__sm.meta)).toEqual(meta);
  await page.waitForTimeout(600);
  // «Продолжить» выше, «Начать» ниже: новый заход спрашивает подтверждение.
  await clickAt(page, 800, 610);
  await page.waitForTimeout(500);
  await clickAt(page, 680, 550);
  await page.waitForFunction(() => window.__sm.scene === 'day');
  const s = await state(page);
  expect([s.scripted, s.tutor, s.spoons, s.week]).toEqual([false, 3, 20, 1]);
});

test('на английских экранах нет кириллицы', async ({ page }) => {
  test.setTimeout(120_000 * LONG);
  const settings = { sound: 1, music: 1, calm: true, still: null, lang: 'en' as const };
  const errors = await open(page, { ...day(4, { 4: [prob('dishes', 1, { sticker: 'urgent' }), prob('gym', 4, { sticker: 'envelope' })], 5: [prob('lift', 3), prob('drill', 2)], 6: [prob('mom', 2), prob('tax', 3)] }), habits: ['list', 'ladle'], foods: ['coffee', 'ice'], coupons: 30 }, { runs: 1, journal: ['mom+dentist', 'lift+drill'], settings });
  await page.evaluate(() => { window.__sm.speed = 5; });
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(300);
  await clickAt(page, 800, 310);
  await page.waitForTimeout(500);
  await clickAt(page, 1410, 95);
  await playUntil(page, (s, w) => w === 'shop' || s.week > 3);
  await playUntil(page, (s) => s.week > 3 && s.day > 1);
  // Поражение и лист настроек.
  const lost = { ...day(6, {}, { nerves: 1, spoons: 0, foods: [] }), phase: 'boss' as const, boss: { power: 9, max: 9, coupons: 0, from: [{ id: 1, code: 'mom' as const, power: 9, parts: ['mom' as const] }] } };
  await page.evaluate((s) => window.__sm.load(s), lost);
  await page.waitForFunction(() => window.__sm?.scene === 'end', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(500);
  const texts = await page.evaluate(() => (window.__sm as unknown as { texts(): string[] }).texts());
  expect(texts.length).toBeGreaterThan(30);
  expect(texts.filter((t) => /[а-яё]/i.test(t))).toEqual([]);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(500);
  for (const x of [515, 705, 895, 1085]) { await clickAt(page, x, 702); await page.waitForTimeout(500); await page.screenshot({ path: `test-shots/en-${x}.png` }); await clickAt(page, x === 515 ? 1320 : x === 1085 ? 1190 : 1410, x === 515 ? 140 : x === 1085 ? 140 : 95); await page.waitForTimeout(300); }
  const more = await page.evaluate(() => (window.__sm as unknown as { texts(): string[] }).texts());
  expect(more.filter((t) => /[а-яё]/i.test(t) && !t.includes('Русский'))).toEqual([]);
  expect(errors).toEqual([]);
});
