import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { KindCode } from '../../src/core/types.ts';
import { LONG, card, clickAt, day, open, prob, ready, state } from './helpers.ts';
import { where } from './play.ts';

const many = (n: number): KindCode[] => (['dentist', 'mom', 'tax', 'uncle', 'nephew', 'clean', 'gym', 'zucchini', 'guests', 'leak', 'update', 'fence'] as KindCode[]).slice(0, n);

for (const [w, h] of [[1024, 576], [1280, 720], [1366, 768], [1920, 1080]] as const) {
  test(`сила 1024, 8 дел сегодня и 12 в воскресенье помещаются на ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await open(page, day(1, {
      1: many(8).map((c, i) => prob(c, i ? 3 + i * 4 : 1024)), 6: many(12).map((c, i) => prob(c, 5 + i * 90)),
    }));
    const s = await state(page);
    for (const p of [...s.cells[1]!, ...s.cells[6]!]) {
      const c = (await page.evaluate((id) => window.__sm.card(id), p.id))!;
      expect(c.left, p.code).toBeGreaterThan(-12); expect(c.right, p.code).toBeLessThan(w + 12);
      expect(c.top, p.code).toBeGreaterThan(h * 0.24); expect(c.bottom, p.code).toBeLessThan(h * 0.79);
    }
    await page.screenshot({ path: `test-shots/crowd-${w}.png` });
    expect(errors).toEqual([]);
  });
}

test('четыре экрана: день, ночь, воскресенье, холодильник', async ({ page }) => {
  const errors = await open(page, day(5, { 5: [prob('dishes', 1)], 6: [prob('tax', 6), prob('dentist', 4), prob('guests', 3), prob('plumber', 2)] }, { spoons: 30, weekSpoons: 30, coupons: 9 }));
  await page.screenshot({ path: 'test-shots/day.png' });
  const c = await card(page, 'dishes');
  await page.mouse.click(c.x, c.y);
  await ready(page);
  await clickAt(page, 1516, 800);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-shots/night.png' });
  expect(await where(page)).toBe('boss');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-shots/sunday.png' });
  // Удержание бьет само.
  const at = await page.evaluate(() => window.__sm.at(836, 470));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.waitForFunction(() => window.__sm.state.phase === 'shop', null, { timeout: 20_000 * LONG });
  await page.mouse.up();
  await page.waitForFunction(() => window.__sm.scene === 'photo');
  await ready(page);
  await clickAt(page, 1290, 510);
  await page.waitForFunction(() => window.__sm.scene === 'shop');
  await ready(page);
  await page.screenshot({ path: 'test-shots/shop.png' });
  expect(errors).toEqual([]);
});

test('пробел или щелчок ускоряет ночь, щелчки ничего не ломают', async ({ page }) => {
  await open(page, day(2, { 3: [prob('gym', 3), prob('diet', 1)], 5: [prob('lift', 3), prob('drill', 2)], 6: [prob('mom', 1), prob('nephew', 2)] }));
  await clickAt(page, 1516, 800);
  const next = await state(page);
  for (let i = 0; i < 12; i++) { await clickAt(page, 400 + i * 60, 460); await page.waitForTimeout(40); }
  await page.keyboard.press('Space');
  expect(await where(page)).toBe('day');
  expect(await state(page)).toEqual(next);
  await ready(page);
  expect((await page.evaluate(() => window.__sm.cards)).length).toBe(next.cells.flat().length);
});

test('рельеф есть у каждого слоя', () => {
  const art = JSON.parse(readFileSync('public/art/art.json', 'utf8')) as { atlases: Record<string, { size: number[] }> };
  for (const t of ['home', 'health', 'money', 'family', 'work', 'neigh', 'phone', 'dacha']) {
    // Разметка общая, поэтому рельеф обязан быть ровно вдвое мельче цвета.
    const b = readFileSync(`public/art/${t}-n.webp`);
    const w = 1 + b.readUIntLE(24, 3), lossy = b.toString('latin1', 12, 16) === 'VP8 ';
    const size = lossy ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : [w, 1 + b.readUIntLE(27, 3)];
    expect(size, t).toEqual(art.atlases[t]!.size.map((x) => x / 2));
  }
});

test('пластик: покой, перенос, шлепок – ноги на месте, ошибок шейдера нет', async ({ page }) => {
  const errors = await open(page, day(4, { 4: [prob('mom', 9), prob('password', 9)] }));
  await page.waitForTimeout(1200);
  const vinyl = (): Promise<boolean> => page.evaluate(() => { const d = (window.__sm as unknown as { door(): { cards: Map<number, { actor: { vinyl: boolean } }> } }).door(); return [...d.cards.values()].every((c) => c.actor.vinyl); });
  await expect.poll(vinyl, { timeout: 15_000 * LONG }).toBe(true);
  await page.screenshot({ path: 'test-shots/vinyl-rest.png' });
  const c = await card(page, 'mom');
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(c.x + 30, c.y); await page.mouse.move(c.x + 380, c.y - 20, { steps: 3 });
  await page.waitForTimeout(40);
  await page.screenshot({ path: 'test-shots/vinyl-carry.png' });
  await page.mouse.move(c.x, c.y); await page.mouse.up();
  await ready(page);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(170);
  await page.screenshot({ path: 'test-shots/vinyl-slap.png' });
  expect(errors).toEqual([]);
});
