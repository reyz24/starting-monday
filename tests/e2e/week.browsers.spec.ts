import { expect, test } from '@playwright/test';
import { errors, ready, state, watch } from './helpers.ts';
import { firstWeek, follow, where } from './play.ts';
import { clickAt } from './helpers.ts';

for (const [name, query, gl] of [['', '', true], [' без пластика', '&plastic=0', true], [' без WebGL', '', false]] as const) {
  test(`новый игрок проходит первую неделю мышью${name}`, async ({ page }) => {
    // Без ускорения в браузере PixiJS рисует обычным холстом: ни шейдеров, ни сеток там нет.
    if (!gl) await page.addInitScript(() => {
      for (const c of [HTMLCanvasElement, ...('OffscreenCanvas' in window ? [OffscreenCanvas] : [])]) {
        const get = c.prototype.getContext as (this: unknown, kind: string, ...more: unknown[]) => unknown;
        Object.assign(c.prototype, { getContext(this: unknown, kind: string, ...more: unknown[]) { return kind.includes('webgl') ? null : get.call(this, kind, ...more); } });
      }
    });
    watch(page);
    const foreign: string[] = [];
    page.on('request', (r) => { if (!/^(http:\/\/localhost:\d+|data:|blob:)/.test(r.url())) foreign.push(r.url()); });
    await page.goto(`/?debug=1${query}`);
    await page.waitForFunction(() => window.__sm);
    await page.waitForTimeout(400);
    await clickAt(page, 800, 520);
    await page.waitForFunction(() => window.__sm.scene === 'lesson');
    await page.evaluate(() => { window.__sm.speed = 3; });
    const lessons = await firstWeek(page);
    expect(lessons.slice(-3)).toEqual(['router', 'guests', 'nerves']);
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
    // Дальше – памятка: ее закрывает follow.
    expect(await follow(page)).toEqual(['shop', 'card']);
    expect((await state(page)).spoons).toBe(20);
    expect(errors.get(page)).toEqual([]);
    expect(foreign).toEqual([]);
  });
}
