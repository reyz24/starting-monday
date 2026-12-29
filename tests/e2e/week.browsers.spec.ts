import { expect, test } from '@playwright/test';
import { errors, ready, state, watch } from './helpers.ts';
import { firstWeek, where } from './play.ts';
import { clickAt } from './helpers.ts';

for (const query of ['', '&plastic=0']) {
  test(`новый игрок проходит первую неделю мышью${query ? ' без пластика' : ''}`, async ({ page }) => {
    watch(page);
    const foreign: string[] = [];
    page.on('request', (r) => { if (!/^(http:\/\/localhost:\d+|data:|blob:)/.test(r.url())) foreign.push(r.url()); });
    await page.goto(`/?debug=1${query}`);
    await page.waitForFunction(() => window.__sm);
    await page.waitForTimeout(400);
    await clickAt(page, 800, 520);
    await page.waitForFunction(() => window.__sm.scene === 'day');
    await page.evaluate(() => { window.__sm.speed = 3; });
    await firstWeek(page);
    expect(await where(page)).toBe('boss');
    expect((await state(page)).boss!.power).toBe(7);
    for (let i = 0; i < 7; i++) { await clickAt(page, 836, 470); await page.waitForTimeout(60); }
    await page.waitForFunction(() => window.__sm.scene === 'photo');
    await ready(page);
    await clickAt(page, 1290, 510);
    await page.waitForFunction(() => window.__sm.scene === 'shop');
    const s = await state(page);
    expect([s.coupons, s.nerves, s.shop!.habits, s.journal]).toEqual([7, 10, ['stash', 'perfect'], ['mom+dentist']]);
    await ready(page);
    await clickAt(page, 1455, 679);
    await page.waitForFunction(() => window.__sm.state.week === 2 && window.__sm.scene === 'day');
    expect((await state(page)).spoons).toBe(20);
    expect(errors.get(page)).toEqual([]);
    expect(foreign).toEqual([]);
  });
}
