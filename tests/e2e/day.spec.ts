import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { card, day, drag, hit, open, prob, ready, same, state } from './helpers.ts';

test('перенос: отпустили за окном, pointercancel, потеря фокуса – дело на месте', async ({ page }) => {
  const errors = await open(page, day(1, { 1: [prob('mom', 2), prob('gym', 3)], 3: [prob('uncle', 5)] }));
  const before = await state(page);
  const lift = async (): Promise<void> => {
    const c = await card(page, 'mom');
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 90, c.y - 30, { steps: 4 });
    expect((await card(page, 'mom')).held).toBe(true);
  };
  const back = async (): Promise<void> => {
    await expect.poll(async () => { const c = await card(page, 'mom'); return c.home && !c.held; }).toBe(true);
    await same(page, before);
    expect((await page.evaluate(() => window.__sm.cards)).length).toBe(3);
  };
  await lift();
  await page.mouse.move(640, -40);
  await page.mouse.up();
  await back();
  await lift();
  await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
  await back();
  await page.mouse.up();
  await lift();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await back();
  await page.mouse.up();
  await same(page, before);
  // Кнопку отпустили там, где браузер не сказал: следующее движение без нажатия возвращает дело.
  await lift();
  await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 500, clientY: 300 })));
  await back();
  expect(errors).toEqual([]);
});

test('10 щелчков за 300 мс по делу силой 4 списывают ровно 4 ложки', async ({ page }) => {
  await open(page, day(2, { 2: [prob('guests', 4), prob('gym', 3)] }));
  const c = await card(page, 'guests');
  await page.evaluate(async ({ x, y }) => {
    const canvas = document.querySelector('canvas')!;
    const send = (type: string, buttons: number): void => { canvas.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, buttons, bubbles: true })); };
    for (let i = 0; i < 10; i++) { send('pointerdown', 1); send('pointerup', 0); await new Promise((r) => setTimeout(r, 30)); }
  }, c);
  const s = await state(page);
  expect([s.spoons, s.cells[2]!.map((p) => [p.code, p.power])]).toEqual([16, [['gym', 3]]]);
  await ready(page);
  expect(await page.evaluate(() => window.__sm.cards.length)).toBe(1);
});

test('второй палец не мешает переносу', async ({ page }) => {
  await open(page, day(1, { 1: [prob('mom', 2), prob('gym', 3)] }));
  const a = await card(page, 'mom'), b = await card(page, 'gym');
  const to = await page.evaluate(() => window.__sm.day(4));
  await page.evaluate(({ a, b, to }) => {
    const canvas = document.querySelector('canvas')!;
    const send = (type: string, pointerId: number, x: number, y: number): void => { canvas.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', clientX: x, clientY: y, buttons: 1, bubbles: true })); };
    send('pointerdown', 11, a.x, a.y);
    send('pointermove', 11, a.x + 30, a.y);
    send('pointerdown', 12, b.x, b.y);
    send('pointermove', 12, b.x + 60, b.y);
    send('pointermove', 11, to.x, to.y);
    send('pointerup', 12, b.x + 60, b.y);
    send('pointerup', 11, to.x, to.y);
  }, { a, b, to });
  const s = await state(page);
  expect([s.cells[1]!.map((p) => p.code), s.cells[4]!.map((p) => p.code), s.spoons]).toEqual([['gym'], ['mom'], 20]);
});

test('форма считается от силы в обе стороны', async ({ page }) => {
  await open(page, day(2, { 2: [prob('dishes', 3), prob('mom', 4), prob('gym', 8)], 4: [prob('router', 8), prob('uncle', 8)] }));
  const form = async (code: Parameters<typeof card>[1]): Promise<number> => (await card(page, code)).form;
  expect([await form('dishes'), await form('mom'), await form('gym'), await form('router'), await form('uncle')]).toEqual([1, 2, 3, 2, 3]);
  await hit(page, 'gym');
  await expect.poll(() => form('gym')).toBe(2);
  expect((await card(page, 'gym')).shown).toBe(7);
});

test('перенос мышью и пальцем, вернуть на сегодня, переполненный день', async ({ page }) => {
  await open(page, day(1, { 1: [prob('mom', 2), prob('gym', 3)], 3: [prob('uncle', 5), prob('lift', 3), prob('call', 2)] }));
  await drag(page, 'mom', 3);
  expect((await state(page)).cells[3]).toHaveLength(3);
  await drag(page, 'mom', 5);
  expect((await state(page)).cells[5]!.map((p) => p.code)).toEqual(['mom']);
  await ready(page);
  await drag(page, 'mom', 1);
  expect((await state(page)).cells[1]!.map((p) => p.code)).toEqual(['gym', 'mom']);
});

test('перезагрузка посреди дня возвращает то же состояние', async ({ page }) => {
  await open(page, day(2, { 2: [prob('guests', 4), prob('gym', 3)], 5: [prob('mom', 7)] }));
  await hit(page, 'guests');
  await drag(page, 'gym', 6);
  const before = await state(page);
  await page.reload();
  await ready(page);
  await same(page, before);
});

test('в атласах есть каждый слой из cast.json', () => {
  const cast = JSON.parse(readFileSync('style/cast/cast.json', 'utf8')) as Record<string, { layers: { id: string; eyes?: unknown[] }[] }>;
  const art = JSON.parse(readFileSync('public/art/art.json', 'utf8')) as { atlases: Record<string, { frames: Record<string, unknown> }> };
  const frames = new Set(Object.values(art.atlases).flatMap((a) => Object.keys(a.frames)));
  const missing: string[] = [];
  for (const [key, c] of Object.entries(cast)) for (const l of c.layers) {
    const want = l.eyes ? ['/w', ...l.eyes.map((_, i) => `/p${i}`)] : [''];
    for (const w of want) if (!frames.has(`${key}/${l.id}${w}`)) missing.push(`${key}/${l.id}${w}`);
  }
  expect(Object.keys(cast)).toHaveLength(109);
  expect(missing).toEqual([]);
});
