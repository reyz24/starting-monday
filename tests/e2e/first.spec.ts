import { expect, test, type Page } from '@playwright/test';
import { LONG, card, clickAt, day, drag, lesson, open, prob, ready, sleep, state, watch } from './helpers.ts';
import { follow, nextLesson, playUntil } from './play.ts';

const game = (page: Page): Promise<number> => page.evaluate(() => window.__sm.clock.now);

for (const locale of ['ru-RU', 'en-US'] as const) test(`новый игрок видит ночь с Мамой и Стоматологом не позже 75-й секунды, ${locale}`, async ({ browser }) => {
  const context = await browser.newContext({ locale, viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  test.setTimeout(150_000 * LONG);
  const errors = watch(page);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(800);
  // Секунды игровые: без видеокарты кадры редкие, и часы мерили бы машину.
  const start = await game(page);
  await clickAt(page, 800, 520);
  // Обычный темп: 0,3 с на слово записки и 1,2 с на действие.
  // Насколько автомат опоздал сверх обычного темпа: на медленной машине это секунды, к игре они не относятся.
  let seconds = 0, late = 0;
  const list = await follow(page, async (l) => {
    const due = l.words * 0.3 + 1.2;
    await page.waitForFunction((t) => window.__sm.lesson!.age >= t, due, { timeout: 60_000 * LONG, polling: 30 });
    late += (await lesson(page))!.age - due;
    if (l.key !== 'watch') return;
    // Состояние уже утреннее, а встреча должна быть видна на экране, а не только в журнале.
    await sleep(page);
    await page.waitForFunction(() => window.__sm.meeting === 'mom+dentist', null, { timeout: 15_000 * LONG, polling: 30 });
    seconds = await game(page) - start - late;
    expect(await page.evaluate(() => window.__sm.cards.length)).toBeGreaterThanOrEqual(2);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__sm.meeting)).toBe('mom+dentist');
    await page.screenshot({ path: 'test-shots/tutor-night.png' });
  }, (s) => s.day === 2);
  console.log(`${locale}: встреча началась на ${seconds.toFixed(0)}-й секунде`);
  expect(seconds).toBeGreaterThan(20);
  expect(seconds).toBeLessThan(75);
  expect(list).toEqual(['goal', 'spoons', 'hit', 'why', 'tomorrow', 'sleep', 'grew', 'meet', 'meetSecond', 'watch']);
  expect((await state(page)).journal).toEqual(['mom+dentist']);
  expect(errors).toEqual([]);
  await context.close();
});

test('подсказку нельзя обойти, но она не ломает игру', async ({ page }) => {
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(500);
  await clickAt(page, 800, 520);
  await follow(page, async () => {}, (s) => s.phase === 'day');
  expect((await nextLesson(page))!.key).toBe('hit');
  await drag(page, 'dishes', 3);
  expect((await state(page)).cells[0]).toHaveLength(1);
  expect(await page.evaluate(() => window.__sm.refusal)).toBe('tutor');
  await sleep(page);
  expect((await state(page)).day).toBe(0);
  await follow(page, async () => {}, (s) => s.tutor === 1);
  await follow(page, async (l) => { if (l.key === 'tomorrow') throw new Error('дошли'); }).catch(() => {});
  await drag(page, 'dentist', 4);
  await ready(page);
  // На место дело возвращает пружина: idle ее не ждет.
  await expect.poll(async () => (await card(page, 'dentist')).home).toBe(true);
  expect((await state(page)).cells[0]).toHaveLength(1);
  expect((await nextLesson(page))!.key).toBe('tomorrow');
});

test('второй заход начинается без подсказок, журнал и галерея переживают перезагрузку', async ({ page }) => {
  await open(page, day(6, { 6: [prob('gym', 2)] }, { phase: 'morning' }), { journal: ['mom+dentist'] });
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
  const errors = await open(page, { ...day(4, { 4: [prob('dishes', 1, { sticker: 'urgent' }), prob('gym', 4, { sticker: 'envelope' })], 5: [prob('lift', 3), prob('drill', 2)], 6: [prob('mom', 2), prob('tax', 3)] }), habits: ['list', 'ladle'], foods: ['coffee', 'ice'], coupons: 30 }, { journal: ['mom+dentist', 'lift+drill'], settings });
  await page.evaluate(() => { window.__sm.speed = 5; });
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(300);
  await clickAt(page, 800, 350);
  await page.waitForTimeout(500);
  await clickAt(page, 1410, 95);
  // Лист «Как играть» по магниту «?», все четыре вкладки.
  await page.waitForTimeout(300);
  await clickAt(page, 1566, 52);
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(400); await clickAt(page, 800 + (i - 1.5) * 342, 161); await page.waitForTimeout(500); await page.screenshot({ path: `test-shots/en-help-${i}.png` }); }
  await clickAt(page, 1410, 95);
  await page.waitForTimeout(300);
  await playUntil(page, (s, w) => w === 'shop' || s.week > 3);
  await playUntil(page, (s) => s.week > 3 && s.day > 1);
  // Поражение и лист настроек.
  const lost = { ...day(6, {}, { nerves: 1, spoons: 0, foods: [] }), phase: 'boss' as const, boss: { power: 9, max: 9, coupons: 0, from: [{ id: 1, code: 'mom' as const, power: 9, parts: ['mom' as const] }] } };
  await page.evaluate((s) => window.__sm.load(s), lost);
  await page.waitForFunction(() => window.__sm?.scene === 'end', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(500);
  const texts = await page.evaluate(() => window.__sm.texts());
  expect(texts.length).toBeGreaterThan(30);
  expect(texts.filter((t) => /[а-яё]/i.test(t))).toEqual([]);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(500);
  // Пять кнопок: как играть, холодильник, журнал, галерея, настройки. «Закрыть» у каждого листа на своем месте.
  for (const [x, cx, cy] of [[468, 1410, 95], [634, 1320, 140], [800, 1410, 95], [966, 1410, 95], [1132, 1190, 140]] as const) { await clickAt(page, x, 702); await page.waitForTimeout(500); await page.screenshot({ path: `test-shots/en-${x}.png` }); await clickAt(page, cx, cy); await page.waitForTimeout(300); }
  const more = await page.evaluate(() => window.__sm.texts());
  expect(more.filter((t) => /[а-яё]/i.test(t) && !t.includes('Русский'))).toEqual([]);
  expect(errors).toEqual([]);
});
