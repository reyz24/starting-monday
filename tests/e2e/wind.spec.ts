import { expect, test, type Page } from '@playwright/test';
import type { Lang, State } from '../../src/core/types.ts';
import { LONG, clickAt, day, open, ready, state, watch } from './helpers.ts';

const TEXT = {
  ru: { under: (n: number) => `t|дела те же, ложек на ${n} больше|`, wind: ['второе дыхание: +2 ложки в неделю', 'второе дыхание: +4 ложки в неделю'], week: 'pill|новая неделя' },
  en: { under: (n: number) => `t|same chores, +${n} spoons a week|`, wind: ['second wind: +2 spoons a week', 'second wind: +4 spoons a week'], week: 'pill|new week' },
};
const settings = (lang: Lang) => ({ settings: { sound: 1, music: 1, calm: false, still: null, lang } });
/** Шестая неделя, босса не добить: через секунду поражение. Повтор начнется с begin. */
const lost = (more: Partial<State> = {}): State => ({
  ...day(6, {}, { week: 6, spoons: 0, nerves: 2, ...more }), phase: 'boss', boss: { power: 28, max: 35, coupons: 7, from: [{ id: 1, code: 'dentist', power: 35, parts: ['dentist'] }] },
  stats: { weeks: 5, meetings: 7, postponed: 31, bosses: 2, best: null, bites: [{ week: 5, power: 26, hits: 22, lost: 4, grown: 20 }] },
});
const begin = (more: Partial<State> = {}): State => ({ ...day(0, {}, { week: 5, ...more }), phase: 'morning' });
const texts = (page: Page): Promise<string[]> => page.evaluate(() => window.__sm.texts());
const has = async (page: Page, start: string): Promise<boolean> => (await texts(page)).some((t) => t.startsWith(start));
const ended = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => window.__sm?.scene === 'end', null, { timeout: 30_000 * LONG });
  await page.waitForTimeout(500);
};
const pillShown = (page: Page, text: string) => expect.poll(() => has(page, `pill|${text}|good`), { timeout: 15_000 * LONG }).toBe(true);

for (const lang of ['ru', 'en'] as const) for (const phone of [false, true]) test(`второе дыхание: надпись, ярлык и ложки, ${lang}${phone ? ', телефон' : ''}`, async ({ browser }) => {
  const context = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
  const page = await context.newPage(), shot = `${lang}${phone ? '-phone' : ''}`;
  const errors = await open(page, lost(), settings(lang), '', begin()).catch(() => []);
  await ended(page);
  expect(await has(page, TEXT[lang].under(2))).toBe(true);
  await page.screenshot({ path: `test-shots/wind-lost-${shot}.png` });
  const at = await page.evaluate(() => window.__sm.at(630, 734));
  if (phone) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
  await pillShown(page, TEXT[lang].wind[0]!);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `test-shots/wind-pill-${shot}.png` });
  expect(await has(page, TEXT[lang].week)).toBe(false);
  await ready(page);
  const s = await state(page);
  expect([s.week, s.day, s.phase, s.boost, s.spoons, s.weekSpoons]).toEqual([5, 0, 'day', 2, 22, 22]);
  // Прибавка переживает перезагрузку.
  await page.reload();
  await ready(page);
  expect(await state(page)).toEqual(s);
  expect(errors).toEqual([]);
  await context.close();
});

test('второй повтор: на экране вся прибавка, а не шаг', async ({ page }) => {
  await open(page, lost({ boost: 2 }), {}, '', begin({ boost: 2, spoons: 22, weekSpoons: 22 })).catch(() => []);
  await ended(page);
  expect(await has(page, TEXT.ru.under(4))).toBe(true);
  await clickAt(page, 630, 734);
  await pillShown(page, TEXT.ru.wind[1]!);
  await ready(page);
  const s = await state(page);
  expect([s.boost, s.spoons]).toEqual([4, 24]);
});

test('повтор нажали, пока листы поражения выезжают: игра идет дальше', async ({ page }) => {
  const errors = await open(page, lost(), {}, '', begin()).catch(() => []);
  // open дождался, пока листы встанут. Открываем то же поражение еще раз и не ждем.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload({ waitUntil: 'commit' });
  // Время почти стоит с того кадра, где появились кнопки: листы еще движутся.
  await page.waitForFunction(() => { if (window.__sm?.scene !== 'end') return false; window.__sm.speed = 0.02; return true; }, null, { timeout: 30_000 * LONG });
  await clickAt(page, 630, 734);
  await page.waitForFunction(() => window.__sm.state.phase === 'day', null, { timeout: 30_000 * LONG });
  await page.evaluate(() => { window.__sm.speed = 1; });
  const frames = await page.evaluate(() => window.__sm.frames);
  await page.waitForFunction((n) => window.__sm.frames > n + 5, frames);
  await ready(page);
  expect((await state(page)).spoons).toBe(22);
  expect(errors).toEqual([]);
});

test('второе дыхание в показе мая', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?debug=1&from=may');
  await page.waitForFunction(() => window.__sm?.lesson?.key === 'card' && window.__sm.lesson.age > 0.5, null, { timeout: 30_000 * LONG });
  await clickAt(page, 800, 784);
  await ready(page);
  // Вечер субботы, нервов почти нет, в воскресенье ждет босс не по силам.
  await page.evaluate(() => {
    const { game } = (window.__sm as unknown as { door(): { game: { state: State } } }).door(), s = game.state;
    const boss = { ...s.cells.flat()[0]!, power: 40, sticker: null };
    game.state = { ...s, day: 5, nerves: 1, spoons: 0, foods: [], cells: [[], [], [], [], [], [], [boss]] };
  });
  await clickAt(page, 1516, 800);
  await ended(page);
  expect(await state(page)).toMatchObject({ phase: 'lost', week: 9 });
  await clickAt(page, 630, 734);
  await expect.poll(async () => (await state(page)).phase, { timeout: 15_000 * LONG }).toBe('day');
  await ready(page);
  const s = await state(page);
  expect([s.week, s.boost, s.spoons]).toEqual([9, 2, 25]);
  expect(errors).toEqual([]);
});
