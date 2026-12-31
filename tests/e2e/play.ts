import type { Page } from '@playwright/test';
import type { State } from '../../src/core/types.ts';
import { KINDS } from '../../src/core/content.ts';
import { hitCost } from '../../src/core/marks.ts';
import { refuse } from '../../src/core/rules.ts';
import { LONG, clickAt, drag, errors, hit, lesson, state, type Look } from './helpers.ts';

export type Where = 'title' | 'lesson' | 'busy' | 'day' | 'boss' | 'giveup' | 'photo' | 'rest' | 'back' | 'shop' | 'end';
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
  // В больной день одной ложки на удар мало.
  if (s.spoons >= hitCost(s) && (grows || boss + p.power > s.spoons)) { await hit(page, p.code); await page.waitForTimeout(20); return; }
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
    else if (w === 'giveup') await clickAt(page, 1340, 660);
    else if (w === 'photo') { await settle(page); await clickAt(page, 1290, 510); }
    else if (w === 'rest') { await settle(page); await clickAt(page, 1400, 650); }
    else if (w === 'back') { await settle(page); await clickAt(page, 800, 780); }
    // Берет, если есть место и купоны: окно замены простому игроку ни к чему.
    else if (w === 'shop') { await settle(page); if ((!s.habits.length || s.coupons > 9) && !refuse(s, { t: 'buy', offer: 0 })) await clickAt(page, 520, 250); await settle(page); await clickAt(page, 1455, 679); }
    else throw new Error(`неожиданный экран ${w}, неделя ${s.week}, фаза ${s.phase}`);
    await page.waitForTimeout(15);
  }
  throw new Error('игра не дошла до конца');
}

/** Что сделать, если просит записка. Со среды это совет, и мы его слушаемся. */
const ASKS: Record<string, (page: Page) => Promise<void>> = {
  goal: (p) => clickAt(p, 800, 722), card: (p) => clickAt(p, 800, 784),
  hit: (p) => hit(p, 'dishes'), tomorrow: (p) => drag(p, 'dentist', 1), sleep: (p) => clickAt(p, 1516, 800),
  meet: (p) => drag(p, 'mom', 2), meetSecond: (p) => drag(p, 'dentist', 2), watch: (p) => clickAt(p, 1516, 800),
  urgent: (p) => drag(p, 'urgent', 4), gym: (p) => drag(p, 'gym', 6), rent: async (p) => { await hit(p, 'rent'); await p.waitForTimeout(60); await hit(p, 'rent'); },
  router: (p) => drag(p, 'router', 6), guests: (p) => drag(p, 'guests', 6), fight: (p) => clickAt(p, 836, 600), shop: (p) => clickAt(p, 1455, 679),
};

/** Ждет урок или место, где записки нет, а делать что-то надо. */
export async function nextLesson(page: Page, not = ''): Promise<Look | null> {
  await page.waitForFunction((was) => {
    const m = window.__sm;
    // Между уроками проходит 0,45 с покоя: пустой ответ верен, только если урока нет дольше.
    const w = window as unknown as { calm?: number };
    if (m.lesson) { w.calm = undefined; return m.lesson.key !== was && m.lesson.age > 0.5; }
    if (!m.idle || m.scene === 'lesson') { w.calm = undefined; return false; }
    w.calm ??= m.clock.now;
    if (m.clock.now - w.calm < 0.9) return false;
    w.calm = undefined;
    return true;
  }, not, { timeout: 60_000 * LONG, polling: 30 });
  return lesson(page);
}

/** Проходит неделю по одним запискам, до встречи с stop. Возвращает, какие уроки были. */
export async function follow(page: Page, on: (l: Look) => Promise<void> = async () => {}, stop: (s: State, w: Where) => boolean = (s) => s.week > 1 && s.phase === 'day'): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0, was = ''; i < 80; i++) {
    await where(page);
    if (stop(await state(page), await where(page))) return seen;
    const l = await nextLesson(page, was), w = await where(page), s = await state(page);
    if (stop(s, w)) return seen;
    if (l) {
      seen.push(l.key); was = l.key;
      await on(l);
      if (ASKS[l.key]) await ASKS[l.key]!(page); else await clickAt(page, 800, 500);
      await page.waitForFunction((k) => window.__sm.lesson?.key !== k, l.key, { timeout: 10_000 * LONG });
      continue;
    }
    if (w === 'day' && !s.cells[s.day]!.length) await clickAt(page, 1516, 800);
    else if (w === 'boss') await clickAt(page, 836, 600);
    else if (w === 'photo') { await settle(page); await clickAt(page, 1290, 510); }
    else if (w === 'shop') await clickAt(page, 1455, 679);
    else if (w === 'day') await dayMove(page, s);
    await page.waitForTimeout(20);
  }
  throw new Error(`неделя не кончилась, уроки: ${seen.join()}`);
}

/** Лучшее решение первой недели мышью: то, о чем просят записки. */
export async function firstWeek(page: Page): Promise<string[]> {
  return follow(page, async () => {}, (_, w) => w === 'boss');
}
