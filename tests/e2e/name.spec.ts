import { expect, test, type Page } from '@playwright/test';
import { newRun } from '../../src/core/rules.ts';
import { META_KEY, RUN_KEY } from '../../src/core/save.ts';
import { LONG, clickAt, day, lesson, open, prob, ready, state, watch } from './helpers.ts';

const texts = (page: Page): Promise<string[]> => page.evaluate(() => window.__sm.texts());
const journal = (page: Page) => page.evaluate(() => window.__sm.journal);
const JOURNAL = ['leak+plumber', 'mom+dentist', 'mom+uncle'];

for (const lang of ['ru', 'en'] as const) test(`игра называется Starting Monday на начальном экране, в меню и во вкладке, ${lang}`, async ({ page }) => {
  await open(page, day(2, { 2: [prob('gym', 3)] }), { settings: { sound: 1, music: 1, calm: false, still: null, lang } });
  expect(await page.title()).toBe('Starting Monday');
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(400);
  expect((await texts(page)).some((t) => t.startsWith('t|Starting Monday|') && t.includes('Pacifico'))).toBe(true);
  // «На главную».
  await clickAt(page, 800, 670);
  await page.waitForFunction(() => window.__sm.scene === 'title');
  const all = await texts(page);
  expect(all.some((t) => t.startsWith('c|Starting Monday|150'))).toBe(true);
  expect(all.some((t) => t.startsWith(lang === 'ru' ? 't|Отложить можно все. Но отложенное живет.' : 't|Put anything off. It won’t wait quietly.'))).toBe(true);
  expect(all.filter((t) => /^.?\|?С понедельника\|/.test(t))).toEqual([]);
});

test('журнал: сорок портретов, у Мамы шесть строк, с шуткой столько, сколько открыто', async ({ page }) => {
  const errors = await open(page, day(2, { 2: [prob('gym', 3)] }), { journal: JOURNAL });
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(400);
  await clickAt(page, 800, 350);
  await expect.poll(async () => (await journal(page))?.portraits, { timeout: 20_000 * LONG }).toBe(40);
  // Лист открылся под курсором, но выбран первый из последней встреченной пары.
  expect(await journal(page)).toEqual({ cells: 40, portraits: 40, chosen: 'mom', rows: 6, found: 2 });
  const shown = (await texts(page)).join('\n');
  expect(shown).toContain('Мама и стоматолог ушли пить чай. Вместе.');
  expect(shown).toContain('знакомых: 6, найдено: 2');
  // Наведение выбирает другого, нажатие тоже.
  const leak = await page.evaluate(() => window.__sm.at(180, 616));
  await page.mouse.move(leak.x, leak.y, { steps: 3 });
  await expect.poll(async () => await journal(page)).toMatchObject({ chosen: 'leak', rows: 3, found: 1 });
  await clickAt(page, 880, 744);
  expect(await journal(page)).toMatchObject({ chosen: 'fence', rows: 4, found: 0 });
  await clickAt(page, 1410, 95);
  expect(await journal(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('лист закрыли, пока он выезжал: игра идет дальше', async ({ page }) => {
  const errors = await open(page, day(2, { 2: [prob('gym', 3)] }));
  await page.evaluate(() => { window.__sm.speed = 0.02; });
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(150);
  await clickAt(page, 1010, 150);
  await page.evaluate(() => { window.__sm.speed = 1; });
  const before = await page.evaluate(() => window.__sm.frames);
  await page.waitForFunction((n) => window.__sm.frames > n + 5, before);
  expect(errors).toEqual([]);
  // Дверца слушается.
  const c = await page.evaluate(() => window.__sm.card(window.__sm.state.cells[2]![0]!.id)!);
  await page.mouse.click(c.x, c.y);
  await expect.poll(async () => (await state(page)).spoons).toBe(19);
});

test('журнал закрыли, пока портреты грузятся, и открыли «Как играть»: лист целый', async ({ page }) => {
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/art/work.webp', async (r) => { await gate; await r.continue(); });
  const errors = await open(page, day(2, { 2: [prob('gym', 3)] }));
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(400);
  await clickAt(page, 800, 350);
  // Быт, здоровье, деньги и родня на месте, работа еще в пути.
  await expect.poll(async () => (await journal(page))?.portraits, { timeout: 20_000 * LONG }).toBe(20);
  await page.waitForTimeout(400);
  await clickAt(page, 1410, 95);
  expect(await journal(page)).toBeNull();
  await clickAt(page, 1566, 52);
  await page.waitForTimeout(400);
  release();
  // Последний блок памятки рисуется после дел из темы, которой не хватало.
  await expect.poll(async () => (await texts(page)).some((t) => t.startsWith('t|Знакомы|')) || errors.length > 0, { timeout: 15_000 * LONG }).toBe(true);
  expect(errors).toEqual([]);
});

test('без журнала выбрана Мама', async ({ page }) => {
  await open(page, day(2, { 2: [prob('gym', 3)] }));
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(400);
  await clickAt(page, 800, 350);
  await expect.poll(async () => await journal(page)).toMatchObject({ chosen: 'mom', rows: 6, found: 0 });
});

test('с экрана поражения и победы «На главную» ведет на начальный экран', async ({ page }) => {
  test.setTimeout(90_000 * LONG);
  const boss = (power: number) => ({ power, max: 9, coupons: 0, from: [{ id: 1, code: 'gym' as const, power: 9, parts: ['gym' as const] }] });
  const errors = await open(page, { ...day(6, {}, { nerves: 1, spoons: 0 }), phase: 'boss', boss: boss(9) }).catch(() => []);
  await page.waitForFunction(() => window.__sm?.scene === 'end', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(500);
  await clickAt(page, 800, 838);
  await page.waitForFunction(() => window.__sm.scene === 'title');
  await page.evaluate((s) => window.__sm.load(s), { ...day(6, {}, { week: 28, spoons: 5 }), phase: 'boss' as const, boss: boss(1) });
  await page.waitForFunction(() => window.__sm?.scene === 'boss', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(400);
  await clickAt(page, 836, 470);
  await page.waitForFunction(() => window.__sm.scene === 'photo', null, { timeout: 30_000 * LONG });
  await ready(page);
  await clickAt(page, 1290, 510);
  await page.waitForFunction(() => window.__sm.scene === 'end', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(500);
  await clickAt(page, 1220, 726);
  await page.waitForFunction(() => window.__sm.scene === 'title');
  expect(errors).toEqual([]);
});

test('новый месяц говорит, сколько нервов прибавилось', async ({ page }) => {
  await open(page, { ...day(6, {}, { week: 4, nerves: 8, coupons: 2 }), phase: 'shop', shop: { habits: ['clip', 'list'], foods: ['tea', 'ice'], rerolls: 0 } });
  await clickAt(page, 1455, 679);
  // До полных не хватало двух: прибавка настоящая, а не обещанные три.
  await expect.poll(async () => (await texts(page)).some((t) => t.startsWith('pill|месяц позади: +2 нерва|')), { timeout: 15_000 * LONG }).toBe(true);
});

test.describe('по ссылке', () => {
// Настоящие настройки там не читаются, язык берется у браузера.
test.use({ locale: 'ru-RU' });
test('?from=may: памятка, май, неделя 9; настоящий заход и настройки не тронуты', async ({ page }) => {
  test.setTimeout(90_000 * LONG);
  const real = { ...newRun(5), week: 2, day: 3, phase: 'day' as const, cells: [[], [], [], [prob('gym', 3)], [], [], []] };
  await open(page, real, { journal: ['mom+dentist'] });
  const saved = (): Promise<(string | null)[]> => page.evaluate(([r, m]) => [localStorage.getItem(r!), localStorage.getItem(m!), String(localStorage.length)], [RUN_KEY, META_KEY]);
  const before = await saved(), errors = watch(page);
  await page.goto('/?debug=1&from=may');
  await page.waitForFunction(() => window.__sm?.lesson?.key === 'card', null, { timeout: 30_000 * LONG });
  expect((await lesson(page))!.text).toContain('Сразу в май? Смело. Вот памятка');
  // Карточка принимает нажатие через 0,35 игровой секунды: без видеокарты это заметно дольше, чем по часам.
  await page.waitForFunction(() => window.__sm.lesson!.age > 0.5, null, { timeout: 30_000 * LONG });
  await clickAt(page, 800, 784);
  await page.waitForFunction(() => window.__sm.scene === 'day', null, { timeout: 30_000 * LONG });
  const s = await state(page);
  expect([s.week, s.day, s.phase, s.spoons, s.nerves, s.habits.length, s.journal.length]).toEqual([9, 0, 'day', 23, 10, 4, 8]);
  // Подсказки по случаю работают, уроков нет.
  await page.waitForFunction(() => window.__sm.lesson?.key === 'stamp');
  // Громкость меняем, день играем: в хранилище ничего не попадает.
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(400);
  await clickAt(page, 800, 530);
  await page.waitForTimeout(400);
  await clickAt(page, 900, 220);
  expect((await page.evaluate(() => window.__sm.meta)).settings.sound).toBeLessThan(0.5);
  await clickAt(page, 1190, 140);
  expect(await saved()).toEqual(before);
  // «На главную» – обычный адрес, там прежний заход.
  await page.waitForTimeout(300);
  await clickAt(page, 1026, 852);
  await page.waitForTimeout(400);
  await clickAt(page, 800, 670);
  await page.waitForFunction(() => window.__sm?.scene === 'title' && !location.search.includes('from'), null, { timeout: 30_000 * LONG });
  expect(await saved()).toEqual(before);
  await page.waitForTimeout(500);
  await clickAt(page, 800, 500);
  await page.waitForFunction(() => window.__sm.scene === 'day', null, { timeout: 30_000 * LONG });
  expect(await state(page)).toEqual(real);
  expect(errors).toEqual([]);
});
});
