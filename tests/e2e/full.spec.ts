import { expect, test } from '@playwright/test';
import { newRun } from '../../src/core/rules.ts';
import { open, state } from './helpers.ts';
import { playUntil, where } from './play.ts';

// Ускоренный полный заход через интерфейс. Три части идут одновременно, каждая со своего месяца.
for (const [from, to] of [[1, 5], [5, 9], [9, 13]] as const) {
  test(`заход через интерфейс, недели ${from}–${to - 1}`, async ({ page }) => {
    test.setTimeout(process.env.CI ? 600_000 : 170_000);
    const s = { ...newRun(11 + from, 'yours', { calm: true }), week: from, nerves: 60, maxNerves: 60 };
    const errors = await open(page, s);
    await page.evaluate(() => { window.__sm.speed = 14; });
    const last = await playUntil(page, (x, w) => x.week >= to || w === 'end');
    if (to === 13) { expect(last.phase).toBe('won'); expect(await where(page)).toBe('end'); } else expect(last.week).toBe(to);
    expect((await state(page)).stats.weeks).toBeGreaterThanOrEqual(to - from);
    expect(errors).toEqual([]);
  });
}
