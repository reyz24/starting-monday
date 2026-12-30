import { expect, test, type Page } from '@playwright/test';
import type { KindCode } from '../../src/core/types.ts';
import { LONG, at, card, clickAt, day, drag, lesson, marks, open, prob, ready, state, watch } from './helpers.ts';
import { follow, nextLesson } from './play.ts';

/** Знаки по кодам дел: размер, яркость, исход. */
async function signs(page: Page): Promise<Record<string, { x: number; y: number; r: number; alpha: number; outcome: string | null }>> {
  const all = (await state(page)).cells.flat(), { marks: list } = await marks(page);
  return Object.fromEntries(list.map((m) => [all.find((p) => p.id === m.id)!.code, m]));
}
const wednesday = (): ReturnType<typeof day> => day(2, { 2: [prob('leak', 2), prob('cake', 3), prob('guests', 3)], 4: [prob('plumber', 2), prob('diet', 2)], 5: [prob('uncle', 4)], 6: [prob('gym', 3)] }, { journal: ['diet+cake'] });
/** Ждет, пока знаки вырастут и встанут. */
const calm = (page: Page): Promise<void> => page.waitForTimeout(900 * Math.min(LONG, 3));

test('вторник первой недели: у Мамы и Стоматолога знаки, после двух переносов между ними линия', async ({ page }) => {
  test.setTimeout(90_000 * LONG);
  const errors = watch(page);
  await page.goto('/?debug=1');
  await page.waitForFunction(() => window.__sm?.scene === 'title');
  await page.waitForTimeout(400);
  await clickAt(page, 800, 520);
  await page.evaluate(() => { window.__sm.speed = 3; });
  await follow(page, async (l) => { if (l.key === 'meet') throw new Error('дошли'); }).catch(() => {});
  await expect.poll(async () => Object.keys(await signs(page)).sort()).toEqual(['dentist', 'mom']);
  expect((await marks(page)).links).toMatchObject([{ key: 'mom+dentist', outcome: null, tonight: false }]);
  await drag(page, 'mom', 2);
  expect((await nextLesson(page, 'meet'))!.key).toBe('meetSecond');
  expect((await marks(page)).links[0]!.tonight).toBe(false);
  await drag(page, 'dentist', 2);
  await expect.poll(async () => (await marks(page)).links).toMatchObject([{ key: 'mom+dentist', tonight: true }]);
  expect(errors).toEqual([]);
});

test('навел на дело: у знакомых знак крупнее, у чужих бледнее; карточка над головой называет знакомых', async ({ page }) => {
  const errors = await open(page, wednesday());
  await calm(page);
  const rest = await signs(page);
  // У Дяди на этой дверце никого не свести: Сантехник уже лежит в другом дне.
  expect(Object.keys(rest).sort()).toEqual(['cake', 'diet', 'guests', 'gym', 'leak', 'plumber']);
  expect([rest.diet!.outcome, rest.cake!.outcome, rest.leak!.outcome]).toEqual(['C', null, null]);
  const c = await card(page, 'leak');
  await page.mouse.move(c.x, c.y);
  await calm(page);
  const near = await signs(page);
  for (const code of ['guests', 'plumber'] as KindCode[]) { expect(near[code]!.r / rest[code]!.r, code).toBeGreaterThan(1.2); expect(near[code]!.alpha, code).toBeGreaterThan(0.95); }
  for (const code of ['cake', 'diet', 'gym'] as KindCode[]) { expect(near[code]!.r / rest[code]!.r, code).toBeLessThan(1.05); expect(near[code]!.alpha, code).toBeLessThan(0.4); }
  await expect.poll(async () => (await page.evaluate(() => window.__sm.texts())).some((t) => t.startsWith('info|Протечка|') && t.includes('Знакомые на дверце: Гости, Сантехник.'))).toBe(true);
  // У Торта пара с Диетой открыта, и при наведении на Диету он показывает именно ее.
  const d = await card(page, 'diet');
  await page.mouse.move(d.x, d.y);
  await calm(page);
  expect((await signs(page)).cake!.outcome).toBe('C');
  expect(errors).toEqual([]);
});

test('палец держит дело: знаки отвечают, пока держит', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await open(page, wednesday());
  await calm(page);
  const c = await card(page, 'leak');
  const send = (type: string): Promise<void> => page.evaluate(([t, x, y]) => { document.querySelector('canvas')!.dispatchEvent(new PointerEvent(t as string, { pointerId: 7, pointerType: 'touch', clientX: x as number, clientY: y as number, buttons: 1, bubbles: true })); }, [type, c.x, c.y]);
  await send('pointerdown');
  await calm(page);
  expect((await signs(page)).cake!.alpha).toBeLessThan(0.4);
  await page.screenshot({ path: 'test-shots/phone-links.png' });
  await send('pointerup');
  await calm(page);
  expect((await signs(page)).cake!.alpha).toBeGreaterThan(0.95);
  await context.close();
});

test('бросил в пятницу – сойдутся этой ночью; ночью и под листом знаков нет', async ({ page }) => {
  await open(page, wednesday());
  await drag(page, 'leak', 4);
  await ready(page);
  const tonight = (await marks(page)).links.filter((l) => l.tonight);
  expect(tonight.map((l) => l.key)).toEqual(['leak+plumber']);
  await clickAt(page, 1026, 852);
  await expect.poll(async () => (await marks(page)).marks.length).toBe(0);
  const p = await at(page, 1010, 150);
  await page.waitForTimeout(400);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await marks(page)).marks.length).toBeGreaterThan(3);
});

test('подсказки question и known приходят в покое, кольца на обоих знаках', async ({ page }) => {
  await open(page, wednesday(), { lessons: ['card'] });
  await page.waitForFunction(() => window.__sm.lesson?.tip);
  let l = (await lesson(page))!;
  expect(l.key).toBe('question');
  const s = await signs(page);
  expect(l.rings).toHaveLength(2);
  expect(Math.hypot(l.rings[0]!.x - s.leak!.x, l.rings[0]!.y - s.leak!.y)).toBeLessThan(6);
  expect(Math.hypot(l.rings[1]!.x - s.guests!.x, l.rings[1]!.y - s.guests!.y)).toBeLessThan(6);
  await page.evaluate((x) => window.__sm.load(x), day(2, { 2: [prob('leak', 2)], 4: [prob('plumber', 2)] }, { journal: ['leak+plumber'] }));
  await page.waitForFunction(() => window.__sm?.lesson?.tip && window.__sm.state.journal.includes('leak+plumber'));
  l = (await lesson(page))!;
  expect([l.key, l.rings.length]).toEqual(['known', 2]);
  expect((await signs(page)).leak!.outcome).toBe('C');
});
