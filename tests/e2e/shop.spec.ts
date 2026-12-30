import { expect, test, type Page } from '@playwright/test';
import type { Food, Habit, State } from '../../src/core/types.ts';
import { LONG, at, clickAt, day, open, ready, state } from './helpers.ts';

const HABITS: Habit[] = ['twomin', 'melt', 'match', 'quiet', 'perfect'], FOODS: Food[] = ['kompot', 'pelmeni', 'coffee'];
const shop = (more: Partial<State> = {}): State => ({ ...day(6, {}, { week: 3, coupons: 40, habits: HABITS, foods: FOODS, ...more }), phase: 'shop', shop: { habits: ['clip', 'list'], foods: ['tea', 'ice'], rerolls: 0 } });
const look = (page: Page) => page.evaluate(() => window.__sm.shop!);
const point = async (page: Page, x: number, y: number): Promise<void> => { const p = await at(page, x, y); await page.mouse.move(p.x, p.y); };

for (const lang of ['ru', 'en'] as const) test(`в магазине своя вещь объясняет себя по наведению, ${lang}`, async ({ page }) => {
  const errors = await open(page, shop(), { settings: { sound: 1, music: 1, calm: false, still: null, lang } });
  const before = await state(page), { owned, tip } = await look(page);
  expect(owned.map((o) => o.item)).toEqual([...HABITS, ...FOODS]);
  expect(tip).toBeNull();
  for (const o of owned) {
    await point(page, o.x, o.y);
    expect((await look(page)).tip).toBe(o.item);
    if (o.item === 'melt') await page.screenshot({ path: `test-shots/shop-own-${lang}.png` });
  }
  // Щелчок мышью не прячет карточку, пока курсор на вещи, и ничего не тратит.
  const last = owned.at(-1)!;
  await clickAt(page, last.x, last.y);
  await page.waitForTimeout(300);
  expect((await look(page)).tip).toBe('coffee');
  await point(page, 1300, 300);
  expect((await look(page)).tip).toBeNull();
  expect(await state(page)).toEqual(before);
  // Места нет: в окне замены у каждой вещи описание, щелчок меняет именно ее.
  await clickAt(page, 520, 454);
  expect((await look(page)).choices.map((c) => c.item)).toEqual(HABITS);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `test-shots/shop-swap-${lang}.png` });
  // Под окном ряд молчит.
  await point(page, owned[0]!.x, owned[0]!.y);
  expect((await look(page)).tip).toBeNull();
  const c = (await look(page)).choices[4]!;
  await clickAt(page, c.x, c.y);
  await expect.poll(async () => (await state(page)).habits).toEqual(expect.arrayContaining(['clip', 'twomin', 'melt', 'match', 'quiet']));
  // Ряд обновился: карточка у новой вещи своя.
  await expect.poll(async () => (await look(page)).owned.map((o) => o.item), { timeout: 5000 * LONG }).toContain('clip');
  const clip = (await look(page)).owned.find((o) => o.item === 'clip')!;
  await point(page, clip.x, clip.y);
  expect((await look(page)).tip).toBe('clip');
  // Окно еды и отказ от замены.
  await clickAt(page, 520, 814);
  expect((await look(page)).choices.map((x) => x.item)).toEqual(FOODS);
  await clickAt(page, 800, 662);
  expect((await look(page)).choices).toEqual([]);
  expect((await state(page)).foods).toEqual(FOODS);
  expect(errors).toEqual([]);
});

test('покупка, пока курсор стоит на своей вещи, и уход из магазина ничего не ломают', async ({ page }) => {
  const errors = await open(page, shop({ habits: ['melt'], foods: ['coffee'] }));
  await clickAt(page, 520, 454);
  const food = (await look(page)).owned[1]!;
  await point(page, food.x, food.y);
  expect((await look(page)).tip).toBe('coffee');
  // Привычка прилетела, еда сдвинулась: карточка не остается у чужого места.
  await expect.poll(async () => (await look(page)).owned.length, { timeout: 5000 * LONG }).toBe(3);
  const now = await look(page), under = now.owned.find((o) => Math.abs(o.x - food.x) < 31);
  expect(now.tip).toBe(under?.item ?? null);
  await point(page, now.owned[0]!.x, now.owned[0]!.y);
  expect((await look(page)).tip).toBe('melt');
  await clickAt(page, 1455, 679);
  await page.waitForFunction(() => window.__sm.scene === 'day', null, { timeout: 30_000 * LONG });
  expect(errors).toEqual([]);
});

test.describe('пальцем', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('нажатие показывает карточку, нажатие мимо прячет', async ({ page }) => {
    const errors = await open(page, shop());
    const o = (await look(page)).owned[1]!, p = await at(page, o.x, o.y), q = await at(page, 1300, 300);
    await page.touchscreen.tap(p.x, p.y);
    expect((await look(page)).tip).toBe('melt');
    await page.screenshot({ path: 'test-shots/shop-own-phone.png' });
    await page.touchscreen.tap(q.x, q.y);
    expect((await look(page)).tip).toBeNull();
    await ready(page);
    expect(errors).toEqual([]);
  });
});
