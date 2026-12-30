import { expect, test, type Page } from '@playwright/test';
import { clickAt, day, open, prob, ready, state } from './helpers.ts';
import { where } from './play.ts';

interface Audio { on: boolean; state: string; count: number; notes: number[] }
const audio = (page: Page): Promise<Audio> => page.evaluate(() => (window.__sm as unknown as { audio: Audio }).audio);
const boss = (n: number, spoons: number) => ({ ...day(6, { 6: [prob('gym', n - 3), prob('mom', 3)] }, { spoons, weekSpoons: spoons }), phase: 'morning' as const });

test('звук не начинается до первого действия', async ({ page }) => {
  await open(page, day(1, { 1: [prob('gym', 3)] }));
  await page.waitForTimeout(600);
  await page.mouse.move(300, 300);
  expect(await audio(page)).toMatchObject({ on: false, count: 0 });
  await clickAt(page, 700, 560);
  await expect.poll(async () => (await audio(page)).on).toBe(true);
});

test('20 быстрых щелчков по боссу: ни один удар не потерян', async ({ page }) => {
  await open(page, boss(24, 30));
  await page.waitForFunction(() => window.__sm.scene === 'boss');
  for (let i = 0; i < 20; i++) { await clickAt(page, 836, 470); await page.waitForTimeout(70); }
  const s = await state(page);
  expect([s.boss!.power, s.spoons]).toEqual([4, 10]);
});

test('20 ударов по боссу идут по нотам вверх', async ({ page }) => {
  await open(page, boss(24, 30));
  await page.waitForFunction(() => window.__sm.scene === 'boss');
  await clickAt(page, 1300, 60);
  await expect.poll(async () => (await audio(page)).state).toBe('running');
  // Ждем ноту каждого удара: на редких кадрах несколько ложек долетают разом, и их звуки намеренно сливаются в один.
  for (let i = 1; i <= 20; i++) {
    await clickAt(page, 836, 470);
    await expect.poll(async () => (await audio(page)).notes.length, { intervals: [30] }).toBe(i);
  }
  const { notes } = await audio(page);
  for (let i = 1; i < notes.length; i++) expect(notes[i]!).toBeGreaterThan(notes[i - 1]!);
});

test('вкладка уснула посреди ночи на минуту: состояние верное, звуки не накопились', async ({ page }) => {
  const errors = await open(page, day(2, { 3: [prob('gym', 3), prob('diet', 1)], 4: [prob('lift', 3), prob('drill', 2)], 6: [prob('mom', 1), prob('nephew', 2), prob('uncle', 4)] }));
  await clickAt(page, 1516, 800);
  await page.waitForTimeout(700);
  const next = await state(page);
  await page.evaluate(() => {
    window.__sm.speed = 0;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await audio(page)).state).toBe('suspended');
  const before = (await audio(page)).count;
  await page.evaluate(() => { const now = performance.now.bind(performance); performance.now = () => now() + 60_000; });
  await page.waitForTimeout(500);
  expect((await audio(page)).count).toBe(before);
  await page.evaluate(() => {
    window.__sm.speed = 1;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  // Считаем игровое время, а не часы: с догоном проходит меньше секунды, без него ночь идет почти восемь.
  const now = (): Promise<number> => page.evaluate(() => window.__sm.clock.now);
  const woke = await now();
  expect(await where(page)).toBe('day');
  expect(await now() - woke).toBeLessThan(4);
  await ready(page);
  expect(await state(page)).toEqual(next);
  expect((await audio(page)).count - before).toBeLessThan(8);
  expect(await page.evaluate(() => [window.__sm.cards.length, (window.__sm as unknown as { rush: boolean }).rush])).toEqual([next.cells.flat().length, false]);
  expect(errors).toEqual([]);
});

test('«меньше движения» убирает тряску и замедление', async ({ page }) => {
  const watchShake = async (still: boolean): Promise<number> => {
    await page.evaluate((v) => { const s = window as unknown as { max: number; stop: boolean }; s.max = 0; s.stop = false; const f = (): void => { s.max = Math.max(s.max, (window.__sm as unknown as { shaking: number }).shaking); if (!s.stop) requestAnimationFrame(f); }; f(); void v; }, still);
    await page.waitForFunction(() => window.__sm.scene === 'boss');
    for (let i = 0; i < 6; i++) { await clickAt(page, 836, 470); await page.waitForTimeout(90); }
    await page.waitForFunction(() => window.__sm.scene === 'photo');
    return page.evaluate(() => (window as unknown as { max: number }).max);
  };
  await open(page, boss(6, 9), { runs: 1, settings: { sound: 1, music: 1, calm: false, still: true, lang: 'ru' } });
  expect(await page.evaluate(() => window.__sm.still)).toBe(true);
  expect(await watchShake(true)).toBe(0);
});

test('фон тише ударов минимум на 12 дБ', async ({ page }) => {
  await open(page, day(1, { 1: [prob('gym', 3)] }));
  const l = await page.evaluate(() => (window.__sm as unknown as { loudness(): Promise<Record<string, number>> }).loudness());
  console.log(Object.entries(l).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
  expect(l.hit! - l.day!).toBeGreaterThan(12);
  expect(l.hit! - l.night!).toBeGreaterThan(12);
  expect(l.boss! - l.sunday!).toBeGreaterThan(12);
});
