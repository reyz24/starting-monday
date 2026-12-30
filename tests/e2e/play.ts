import type { Page } from '@playwright/test';
import type { KindCode, State } from '../../src/core/types.ts';
import { KINDS } from '../../src/core/content.ts';
import { LONG, clickAt, drag, errors, hit, state } from './helpers.ts';

export type Where = 'title' | 'busy' | 'day' | 'boss' | 'giveup' | 'photo' | 'rest' | 'shop' | 'end';
/** Ждет, пока экран снова слушает игрока. */
export async function where(page: Page): Promise<Where> {
  await page.waitForFunction(() => window.__sm?.scene !== 'busy' && window.__sm?.idle !== undefined, null, { timeout: 60_000 * LONG });
  return page.evaluate(() => window.__sm.scene as Where);
}
/** Ждет конца сцены. Мертвый цикл (кадров нет вовсе) отличает от медленного и показывает ошибки страницы. */
async function settle(page: Page): Promise<void> {
  const look = (): Promise<{ idle: boolean; frames: number }> => page.evaluate(() => ({ idle: window.__sm.idle, frames: window.__sm.frames }));
  const start = Date.now();
  let seen = await look(), moved = start;
  while (!seen.idle) {
    await page.waitForFunction((n) => window.__sm.idle || window.__sm.frames > n, seen.frames, { timeout: 5000, polling: 50 }).catch(() => {});
    const now = await look();
    if (now.frames > seen.frames) moved = Date.now();
    seen = now;
    const dead = Date.now() - moved > 20_000;
    if (!seen.idle && (dead || Date.now() - start > 30_000 * LONG)) {
      const info = await page.evaluate(() => { const m = window.__sm; return { scene: m.scene, busy: (m as unknown as { busy: number }).busy, playing: m.playing, phase: m.state.phase, week: m.state.week, day: m.state.day, speed: m.speed, frames: m.frames, lost: document.querySelector('canvas')!.getContext('webgl2')?.isContextLost() }; });
      throw new Error(`${dead ? 'кадры остановились' : 'сцена не закончилась'}: ${JSON.stringify(info)}, ошибки: ${JSON.stringify(errors.get(page) ?? 'не слушали')}`);
    }
  }
}

/** Один ход простого игрока: растущее бьет, остальное откладывает. Все нажатия настоящие. */
export async function dayMove(page: Page, s: State): Promise<void> {
  const cell = s.cells[s.day]!;
  if (!cell.length) { await settle(page); await clickAt(page, 1516, 800); return; }
  const p = cell[0]!;
  const nature = KINDS[p.code].nature;
  const grows = ['double', 'plus1', 'plus2', 'bomb3'].includes(nature);
  const boss = s.cells[6]!.reduce((n, x) => n + x.power, 0);
  if (s.spoons > 0 && (grows || boss + p.power > s.spoons)) { await hit(page, p.code); await page.waitForTimeout(20); return; }
  const free = p.sticker === 'urgent' ? s.day + 1 : 6;
  await settle(page);
  await drag(page, p.code, free);
}

/** Играет, пока не наступит нужное; возвращает последнее состояние. */
export async function playUntil(page: Page, stop: (s: State, w: Where) => boolean, limit = 4000): Promise<State> {
  for (let i = 0; i < limit; i++) {
    const w = await where(page), s = await state(page);
    if (stop(s, w)) return s;
    // Между проверкой и чтением могла начаться сцена.
    if (w === 'busy') continue;
    if (w === 'day') { if (s.phase === 'day') await dayMove(page, s); }
    else if (w === 'boss') { await clickAt(page, 836, 470); }
    else if (w === 'giveup') await clickAt(page, 1350, 660);
    else if (w === 'photo') { await settle(page); await clickAt(page, 1290, 510); }
    else if (w === 'rest') { await settle(page); await clickAt(page, 1400, 650); }
    else if (w === 'shop') { await settle(page); if (!s.habits.length || s.coupons > 9) await clickAt(page, 520, 250); await settle(page); await clickAt(page, 1455, 679); }
    else throw new Error(`неожиданный экран ${w}, неделя ${s.week}, фаза ${s.phase}`);
    await page.waitForTimeout(15);
  }
  throw new Error('игра не дошла до конца');
}

/** Лучшее решение первой недели мышью. */
export async function firstWeek(page: Page): Promise<void> {
  const day = async (moves: () => Promise<void>): Promise<void> => {
    await where(page); await settle(page);
    await moves();
    await settle(page);
    await clickAt(page, 1516, 800);
    await page.waitForTimeout(30);
  };
  const put = async (code: KindCode, d: number): Promise<void> => { await settle(page); await drag(page, code, d); };
  await day(async () => { await hit(page, 'dishes'); await page.waitForFunction(() => window.__sm.state.cells[0]!.some((p) => p.code === 'dentist') && window.__sm.idle); await put('dentist', 1); });
  await day(async () => { await put('mom', 2); await put('dentist', 2); });
  await day(async () => { await put('urgent', 4); await put('gym', 6); });
  await day(async () => { await hit(page, 'rent'); await hit(page, 'rent'); });
  await day(async () => { await put('router', 6); });
  await day(async () => { await put('guests', 6); });
}
