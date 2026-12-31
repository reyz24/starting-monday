import { expect, test, type Page } from '@playwright/test';
import { decemberRun } from '../../src/core/may.ts';
import { marksOf, type Marks } from '../../src/core/marks.ts';
import { apply, newRun } from '../../src/core/rules.ts';
import { META_KEY, RUN_KEY } from '../../src/core/save.ts';
import type { Food, Habit, Lang, Problem, State } from '../../src/core/types.ts';
import { LONG, at, card, clickAt, day, hit, open, prob, ready, state, watch } from './helpers.ts';
import { playUntil } from './play.ts';

const seedWith = (week: number, ok: (m: Marks) => boolean): number => { for (let seed = 1; ; seed++) if (ok(marksOf({ seed, week }))) return seed; };
const scene = (page: Page, name: string): Promise<unknown> => page.waitForFunction((n) => window.__sm?.scene === n, name, { timeout: 40_000 * LONG });
const texts = (page: Page): Promise<string[]> => page.evaluate(() => window.__sm.texts());
const has = async (page: Page, start: string): Promise<boolean> => (await texts(page)).some((t) => t.startsWith(start));
const settings = (lang: Lang) => ({ settings: { sound: 1, music: 1, calm: false, still: null, lang } });
const point = async (page: Page, x: number, y: number): Promise<void> => { const p = await at(page, x, y); await page.mouse.move(p.x, p.y); };
/** Вечная ошибка чужого языка: ни одной русской буквы среди нарисованного. */
const noCyrillic = async (page: Page): Promise<void> => { expect((await texts(page)).filter((t) => /[а-яё]/i.test(t))).toEqual([]); };
/** Сколько темного контура нарисовано посреди поля боя: у пустого фона его нет. */
const ink = async (page: Page): Promise<number> => {
  const a = await at(page, 620, 330), b = await at(page, 1050, 700);
  const pic = (await page.screenshot({ clip: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y } })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! < 90 && d[i + 1]! < 60) dark++;
    return dark / (d.length / 4);
  }, pic);
};

const HABITS: Habit[] = ['ladle', 'early'];
/** Утро последнего воскресенья перед отпуском. */
const lastSpring = (): State => ({ ...day(6, { 6: [prob('gym', 2)] }, { week: 12, nerves: 5, spoons: 6, weekSpoons: 23, coupons: 30, habits: HABITS }), phase: 'morning' });
/** Бой, снимок, «Дальше»: начинается открытка. */
async function toPostcard(page: Page): Promise<void> {
  await scene(page, 'boss');
  for (let i = 0; i < 2; i++) { await clickAt(page, 836, 470); await page.waitForTimeout(60); }
  await scene(page, 'photo');
  await ready(page);
  await clickAt(page, 1290, 510);
}

for (const lang of ['ru', 'en'] as const) test(`12-е воскресенье: отпуск, «Понедельник», магазин со звездой, сентябрь, ${lang}`, async ({ page }) => {
  test.setTimeout(90_000 * LONG);
  const errors = await open(page, lastSpring(), settings(lang));
  // До отпуска игра о второй половине молчит.
  expect(await has(page, lang === 'ru' ? 't|Май, неделя 12 из 12|' : 't|May, week 12 of 12|')).toBe(true);
  expect(await has(page, lang === 'ru' ? 't|Отпуск через 1 неделю|' : 't|Vacation in 1 week|')).toBe(true);
  await toPostcard(page);
  await scene(page, 'back');
  for (const t of lang === 'ru' ? ['c|Отпуск|', 't|Лето прошло. Незаметно, как всегда.|', 'pill|нервы снова целы|', 'pill|отпускные: +10 купонов|', 'b|Ну, здравствуй|']
    : ['c|Vacation|', 't|Summer flew by. It always does.|', 'pill|nerves restored|', 'pill|vacation pay: +10 coupons|', 'b|Oh, hello|']) expect(await has(page, t), t).toBe(true);
  await page.screenshot({ path: `test-shots/fall-monday-${lang}.png` });
  expect(await state(page)).toMatchObject({ week: 12, phase: 'shop', nerves: 10, coupons: 42 });
  await clickAt(page, 800, 780);
  await scene(page, 'shop');
  await ready(page);
  const look = () => page.evaluate(() => window.__sm.shop!);
  const [star, fresh] = (await look()).offers;
  expect([HABITS.includes(star!.item as Habit), star!.up, HABITS.includes(fresh!.item as Habit), fresh!.up]).toEqual([true, true, false, false]);
  expect(star!.price).toBe({ ladle: 18, early: 17 }[star!.item as string]);
  await page.screenshot({ path: `test-shots/fall-shop-${lang}.png` });
  // Перезагрузка в магазине ничего не теряет.
  await page.reload();
  await scene(page, 'shop');
  await ready(page);
  await clickAt(page, 520, 454);
  await expect.poll(async () => (await state(page)).up).toEqual([star!.item]);
  expect((await state(page)).habits).toEqual(HABITS);
  // Карточка своей вещи говорит уже новое.
  await ready(page);
  const own = (await look()).owned.find((o) => o.item === star!.item)!;
  await point(page, own.x, own.y);
  await expect.poll(async () => (await look()).tip).toBe(star!.item);
  await clickAt(page, 1455, 679);
  await scene(page, 'day');
  await ready(page);
  const s = await state(page);
  expect([s.week, s.day, s.phase, s.cells.slice(1).map((c) => c.length)]).toEqual([13, 0, 'day', [1, 1, 1, 1, 0, 0]]);
  expect(await page.evaluate(() => window.__sm.cards.length)).toBe(s.cells.flat().length);
  expect(await has(page, lang === 'ru' ? 't|Сентябрь, неделя 1 из 16|' : 't|September, week 1 of 16|')).toBe(true);
  expect(await has(page, lang === 'ru' ? 't|Новый год через 16 недель|' : 't|New Year in 16 weeks|')).toBe(true);
  await page.screenshot({ path: `test-shots/fall-september-${lang}.png` });
  if (lang === 'en') await noCyrillic(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toEqual(s);
  expect(errors).toEqual([]);
});

test('перезагрузка на открытке ведет сразу в магазин', async ({ page }) => {
  const errors = await open(page, lastSpring());
  await toPostcard(page);
  await page.waitForFunction(() => window.__sm.state.phase === 'shop' && window.__sm.scene === 'busy');
  await page.waitForTimeout(700);
  await page.reload();
  await scene(page, 'shop');
  expect(await state(page)).toMatchObject({ week: 12, nerves: 10, coupons: 42 });
  expect(errors).toEqual([]);
});

test('поражение осенью: сентябрь заново, четыре летних дела снова на дверце', async ({ page }) => {
  const shop: State = { ...day(6, {}, { week: 12, nerves: 10, seed: 41 }), phase: 'shop', shop: { habits: ['clip', 'list'], foods: ['tea', 'ice'], rerolls: 0 } };
  const begin = apply(shop, { t: 'leaveShop' }).state;
  const lost: State = { ...begin, week: 14, day: 6, phase: 'boss', nerves: 1, spoons: 0, cells: [[], [], [], [], [], [], []], boss: { power: 9, max: 9, coupons: 0, from: [{ id: 1, code: 'gym', power: 9, parts: ['gym'] }] } };
  const errors = await open(page, lost, {}, '', begin).catch(() => []);
  await scene(page, 'end');
  await page.waitForTimeout(500);
  expect(await has(page, 'b|Начать сентябрь заново|')).toBe(true);
  await clickAt(page, 630, 734);
  await scene(page, 'day');
  await ready(page);
  const s = await state(page);
  expect([s.week, s.boost, s.spoons]).toEqual([13, 2, 22]);
  expect(s.cells.slice(1)).toEqual(begin.cells.slice(1));
  expect(await page.evaluate(() => window.__sm.cards.length)).toBe(s.cells.flat().length);
  expect(errors).toEqual([]);
});

test('«Список дел» с усилением: листки на завтра и на послезавтра, в субботу их нет', async ({ page }) => {
  const list: Partial<State> = { week: 14, habits: ['list'], up: ['list'], seed: 5 };
  const errors = await open(page, day(1, { 1: [prob('gym', 3)], 2: [prob('mom', 2), prob('tax', 3)] }, list));
  expect(await has(page, 't|Завтра придут')).toBe(true);
  expect((await texts(page)).some((t) => /^t\|Четверг(: никого)?\|\{"size":14/.test(t))).toBe(true);
  await page.screenshot({ path: 'test-shots/fall-list.png' });
  await page.evaluate((s) => window.__sm.load(s), day(5, { 5: [prob('gym', 3)] }, list));
  await ready(page);
  expect((await texts(page)).some((t) => t.startsWith('t|Завтра придут'))).toBe(false);
  expect(errors).toEqual([]);
});

test('фейерверк: в будни отказ, в бою –10, добивает босса и без ложек', async ({ page }) => {
  const foods: Food[] = ['firework', 'firework'];
  const errors = await open(page, day(2, { 2: [prob('gym', 9)] }, { week: 26, foods }));
  await clickAt(page, 806, 84);
  await expect.poll(() => page.evaluate(() => window.__sm.refusal)).toBe('sundayOnly');
  expect((await state(page)).foods).toEqual(foods);
  await page.evaluate((s) => window.__sm.load(s), { ...day(6, { 6: [prob('gym', 16)] }, { week: 26, foods, spoons: 0, weekSpoons: 20, coupons: 5 }), phase: 'morning' as const });
  // Ложек нет, а в морозилке фейерверк: игра ждет, а не решает за игрока.
  await scene(page, 'giveup');
  await clickAt(page, 806, 84);
  await expect.poll(async () => (await state(page)).boss?.power).toBe(6);
  await expect.poll(() => has(page, 'm|6|170|'), { timeout: 5000 * LONG }).toBe(true);
  await scene(page, 'giveup');
  await page.waitForTimeout(500);
  await clickAt(page, 806, 84);
  await scene(page, 'photo');
  // Купонов за фейерверк не дают.
  expect(await state(page)).toMatchObject({ phase: 'shop', coupons: 5, foods: [], nerves: 10 });
  expect(errors).toEqual([]);
});

test('больной день: удар списывает две ложки и пишет «–2», одной мало', async ({ page }) => {
  const errors = await open(page, day(3, { 3: [prob('gym', 5)] }, { week: 22, seed: seedWith(22, (m) => m.sick === 3), spoons: 3, weekSpoons: 20 }));
  await hit(page, 'gym');
  await expect.poll(async () => (await state(page)).spoons).toBe(1);
  expect(await has(page, 't|–2|')).toBe(true);
  await ready(page);
  await hit(page, 'gym');
  await expect.poll(() => page.evaluate(() => window.__sm.refusal)).toBe('sick');
  expect((await state(page)).cells[3]![0]!.power).toBe(4);
  expect(errors).toEqual([]);
});

const marked = (): State => day(1, { 1: [prob('gym', 3)], 4: [prob('dentist', 2)] }, { week: 26, seed: seedWith(26, (m) => m.clock === 2 && m.sick === 3 && m.frost === 4) });
const HEADS = { ru: { clock: 'Длинная ночь', sick: 'Ты болеешь', frost: 'Мороз' }, en: { clock: 'Long night', sick: 'Sick day', frost: 'Frost' } };
for (const lang of ['ru', 'en'] as const) test(`пометки недели объясняют себя по наведению, ${lang}`, async ({ page }) => {
  const errors = await open(page, marked(), settings(lang));
  const week = await page.evaluate(() => window.__sm.week!);
  for (const key of ['clock', 'sick', 'frost'] as const) {
    await point(page, week[key]!.x, week[key]!.y);
    await expect.poll(() => has(page, `info|${HEADS[lang][key]}|`), { timeout: 5000 * LONG }).toBe(true);
  }
  await page.screenshot({ path: `test-shots/fall-marks-${lang}.png` });
  // Цель в шапке новая, дело в морозной клетке во льду.
  await point(page, 1206, 84);
  await expect.poll(() => has(page, lang === 'ru' ? 'info|Цель|Доживи до Нового года.' : 'info|Goal|Make it to New Year.'), { timeout: 5000 * LONG }).toBe(true);
  expect(await has(page, lang === 'ru' ? 'tag|во льду' : 'tag|on ice')).toBe(true);
  if (lang === 'en') await noCyrillic(page);
  expect(errors).toEqual([]);
});

test('подсказки осени: по одной в день, кольцо на пометке, на звезде и на открытке', async ({ page }) => {
  const seen = (await import('../../src/core/firstWeek.ts')).ALL_LESSONS.filter((k) => !['clock', 'sick', 'frost', 'star', 'year'].includes(k));
  const base: State = { ...decemberRun(), phase: 'day', day: 1, seed: seedWith(25, (m) => m.clock === 4 && m.sick === 3 && m.frost === 5), cells: [[], [prob('gym', 3)], [], [], [], [], []] };
  const errors = await open(page, base, { lessons: seen });
  const order: string[] = [], week = await page.evaluate(() => window.__sm.week!);
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction((n) => window.__sm.lesson?.tip && !(n as string[]).includes(window.__sm.lesson.key), order, { timeout: 15_000 * LONG });
    const l = (await page.evaluate(() => window.__sm.lesson))!, ring = l.rings[0]!;
    order.push(l.key);
    const target = l.key === 'star' ? { x: 478, y: 84 } : l.key === 'year' ? { x: 1206, y: 88 } : week[l.key as 'clock']!;
    expect(Math.hypot(ring.x - target.x, ring.y - target.y), l.key).toBeLessThan(6);
    if (l.key === 'year') expect(l.text).toContain('+30');
    // Следующая – только завтра: переводим день, не доигрывая его.
    await page.evaluate((n) => {
      const { game } = (window.__sm as unknown as { door(): { game: { state: State } } }).door();
      game.state = { ...game.state, week: 25 + (n % 2 ? 0 : 1) };
    }, i);
    await clickAt(page, 700, 640);
    await page.evaluate(() => { const { game } = (window.__sm as unknown as { door(): { game: { state: State } } }).door(); game.state = { ...game.state, day: 1 }; });
  }
  expect(order).toEqual(['clock', 'sick', 'frost', 'star', 'year']);
  expect(errors).toEqual([]);
});

/** Последнее воскресенье: дела из одних тем, боссы года из других. */
const lastSunday = (more: Partial<State> = {}): State => ({ ...decemberRun(), week: 28, day: 6, phase: 'morning', spoons: 45, weekSpoons: 45, foods: ['firework'], cells: [[], [], [], [], [], [], [prob('router', 3), prob('fence', 3)] as Problem[]], ...more });
for (const lang of ['ru', 'en'] as const) test(`31 декабря: трое возвращаются, босс виден, Новый год, ${lang}`, async ({ page }) => {
  test.setTimeout(90_000 * LONG);
  const errors = await open(page, lastSunday(), settings(lang));
  await scene(page, 'boss');
  expect(await has(page, lang === 'ru' ? 'pill|Итоги года: вернулись трое самых больших|' : 'pill|Year in review: your three biggest are back|')).toBe(true);
  expect((await state(page)).boss).toMatchObject({ power: 36, max: 36 });
  await page.waitForTimeout(900);
  // Маска босса однажды перестала рисоваться после снимков: цела ли она, видно только по точкам на экране.
  expect(await ink(page)).toBeGreaterThan(0.04);
  await clickAt(page, 806, 84);
  await expect.poll(async () => (await state(page)).boss!.power).toBe(26);
  const b = await at(page, 836, 470);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.waitForFunction(() => window.__sm.state.phase === 'won', null, { timeout: 40_000 * LONG });
  await page.mouse.up();
  await scene(page, 'photo');
  await ready(page);
  await clickAt(page, 1290, 510);
  await scene(page, 'end');
  expect(await has(page, lang === 'ru' ? 'c|С Новым годом!|' : 'c|Happy New Year!|')).toBe(true);
  expect(await has(page, lang === 'ru' ? 't|Новая жизнь – с понедельника.|' : 't|New life starts Monday.|')).toBe(true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `test-shots/fall-year-${lang}.png` });
  if (lang === 'en') await noCyrillic(page);
  await clickAt(page, 1220, 726);
  await scene(page, 'title');
  expect(errors).toEqual([]);
});

test('на телефоне пометка объясняет себя по касанию, а отпуск и Новый год помещаются', async ({ browser }) => {
  test.setTimeout(120_000 * LONG);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = await open(page, marked());
  await expect(page.locator('#rotate')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#rotate')).toBeHidden();
  await page.waitForTimeout(400);
  const tap = async (x: number, y: number): Promise<void> => { const p = await at(page, x, y); await page.touchscreen.tap(p.x, p.y); };
  const week = await page.evaluate(() => window.__sm.week!);
  await tap(week.frost!.x, week.frost!.y);
  await expect.poll(() => has(page, 'info|Мороз|'), { timeout: 5000 * LONG }).toBe(true);
  await page.screenshot({ path: 'test-shots/fall-phone-marks.png' });
  // Удар пальцем рядом с пометками по-прежнему бьет дело.
  await page.waitForTimeout(200);
  const g = await card(page, 'gym');
  await page.touchscreen.tap(g.x, g.y);
  await expect.poll(async () => (await state(page)).spoons).toBe(19);
  await page.evaluate((s) => window.__sm.load(s), { ...lastSpring(), spoons: 6 });
  await scene(page, 'boss');
  for (let i = 0; i < 2; i++) { await tap(836, 470); await page.waitForTimeout(120); }
  await scene(page, 'photo'); await ready(page); await tap(1290, 510);
  await scene(page, 'back');
  await page.screenshot({ path: 'test-shots/fall-phone-monday.png' });
  await tap(800, 780);
  await scene(page, 'shop');
  await page.evaluate((s) => window.__sm.load(s), lastSunday({ cells: [[], [], [], [], [], [], []], foods: [] }));
  await scene(page, 'boss');
  for (let i = 0; i < 30; i++) { await tap(836, 470); await page.waitForTimeout(25); }
  await scene(page, 'photo'); await ready(page); await tap(1290, 510);
  await scene(page, 'end');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-shots/fall-phone-year.png' });
  expect(errors).toEqual([]);
  await context.close();
});

test.describe('по ссылке', () => {
  test.use({ locale: 'ru-RU' });
  test('?from=may: после мая отпуск, «Понедельник» и сентябрь', async ({ page }) => {
    test.setTimeout(120_000 * LONG);
    const errors = watch(page);
    await page.goto('/?debug=1&from=may');
    await page.waitForFunction(() => window.__sm?.lesson?.key === 'card' && window.__sm.lesson.age > 0.5, null, { timeout: 30_000 * LONG });
    await clickAt(page, 800, 784);
    await ready(page);
    // Суббота последней недели мая, на воскресенье одно дело по силам: Племянник, за ночь удвоится до двух.
    await page.evaluate(() => {
      const { game } = (window.__sm as unknown as { door(): { game: { state: State } } }).door(), s = game.state;
      game.state = { ...s, week: 12, day: 5, spoons: 9, nerves: 4, cells: [[], [], [], [], [], [], [{ ...s.cells.flat().find((p) => p.code === 'nephew')!, power: 1, sticker: null }]] };
    });
    await clickAt(page, 1516, 800);
    await toPostcard(page);
    await scene(page, 'back');
    await clickAt(page, 800, 780);
    await scene(page, 'shop');
    await ready(page);
    await clickAt(page, 1455, 679);
    await scene(page, 'day');
    expect(await state(page)).toMatchObject({ week: 13, day: 0, nerves: 10 });
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    expect(errors).toEqual([]);
  });
  test('?from=december: месяц целиком до Нового года, настоящий заход не тронут', async ({ page }) => {
    test.setTimeout(process.env.CI ? 600_000 : 170_000);
    const real = { ...newRun(5), week: 2, day: 3, phase: 'day' as const, cells: [[], [], [], [prob('gym', 3)], [], [], []] };
    await open(page, real, { journal: ['mom+dentist'] });
    const saved = (): Promise<(string | null)[]> => page.evaluate(([r, m]) => [localStorage.getItem(r!), localStorage.getItem(m!), String(localStorage.length)], [RUN_KEY, META_KEY]);
    const before = await saved(), errors = watch(page);
    await page.goto('/?debug=1&from=december');
    await page.waitForFunction(() => window.__sm?.lesson?.key === 'card' && window.__sm.lesson.age > 0.5, null, { timeout: 30_000 * LONG });
    // «Сразу в май?» здесь ни к чему.
    expect((await page.evaluate(() => window.__sm.lesson))!.text).not.toContain('май');
    await clickAt(page, 800, 784);
    await scene(page, 'day');
    expect(await state(page)).toMatchObject({ week: 25, day: 0, nerves: 10, coupons: 24, spoons: 25, up: ['early', 'ladle', 'clip'], foods: ['coffee', 'pelmeni', 'firework'] });
    // Простому игроку на четыре недели декабря нервов мало: добавляем, проверяем не его.
    await page.evaluate(() => { const { game } = (window.__sm as unknown as { door(): { game: { state: State } } }).door(); game.state = { ...game.state, nerves: 60, maxNerves: 60 }; window.__sm.speed = 14; });
    const last = await playUntil(page, (_, w) => w === 'end');
    expect([last.phase, last.week, last.stats.weeks]).toEqual(['won', 28, 28]);
    expect(await saved()).toEqual(before);
    // «На главную» – обычный адрес, там прежний заход.
    await page.evaluate(() => { window.__sm.speed = 1; });
    await page.waitForTimeout(500);
    await clickAt(page, 1220, 726);
    await page.waitForFunction(() => window.__sm?.scene === 'title' && !location.search.includes('from'), null, { timeout: 30_000 * LONG });
    expect(await saved()).toEqual(before);
    expect(errors).toEqual([]);
  });
});
