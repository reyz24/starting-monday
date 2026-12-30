import { expect, test } from '@playwright/test';
import { LONG, card, day, open, prob, ready, state } from './helpers.ts';

test('телефон в портрете просит повернуть экран, в альбоме игра идет пальцем', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = await open(page, { ...day(2, { 2: [prob('gym', 3), prob('uncle', 5)], 4: [prob('dentist', 9)] }), foods: ['pelmeni', 'coffee'] });
  await expect(page.locator('#rotate')).toBeVisible();
  await expect(page.locator('#rotate')).toContainText('Поверни экран');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#rotate')).toBeHidden();
  await page.waitForTimeout(300);
  const g = await card(page, 'gym');
  await page.touchscreen.tap(g.x, g.y);
  await expect.poll(async () => (await state(page)).spoons).toBe(19);
  // Еда: щелкнуть пельмень, потом дело на любом дне.
  await ready(page);
  const food = await page.evaluate(() => window.__sm.at(806, 84));
  await page.touchscreen.tap(food.x, food.y);
  const d = await card(page, 'dentist');
  await page.touchscreen.tap(d.x, d.y);
  const s = await state(page);
  expect([s.cells[4]![0]!.power, s.foods]).toEqual([5, ['coffee']]);
  await ready(page);
  await page.screenshot({ path: 'test-shots/phone.png' });
  expect(errors).toEqual([]);
  await context.close();
});

test('еду можно бросить в дело, кофе работает в бою', async ({ page }) => {
  await open(page, { ...day(6, { 6: [prob('gym', 9)] }, { spoons: 2, weekSpoons: 20 }), phase: 'morning', foods: ['coffee'] });
  await page.waitForFunction(() => window.__sm.scene === 'boss');
  const b = await page.evaluate(() => window.__sm.at(836, 470));
  await page.mouse.click(b.x, b.y); await page.mouse.click(b.x, b.y);
  await page.waitForFunction(() => window.__sm.scene === 'giveup');
  const f = await page.evaluate(() => window.__sm.at(806, 84));
  await page.mouse.click(f.x, f.y);
  await page.waitForFunction(() => window.__sm.scene === 'boss');
  expect((await state(page)).spoons).toBe(3);
  for (let i = 0; i < 3; i++) await page.mouse.click(b.x, b.y);
  // Удары кончились: босс кусает на оставшиеся 4.
  await page.waitForFunction(() => window.__sm.state.phase === 'shop', null, { timeout: 15_000 * LONG });
  const s = await state(page);
  expect([s.nerves, s.coupons]).toEqual([6, 2]);
});
