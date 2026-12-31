import { expect, type Page } from '@playwright/test';
import { newRun } from '../../src/core/rules.ts';
import { META_KEY, RUN_KEY, encodeMeta, encodeRun, newMeta, type Meta } from '../../src/core/save.ts';
import { ALL_LESSONS } from '../../src/core/firstWeek.ts';
import type { Food, Habit, KindCode, Problem, State } from '../../src/core/types.ts';

export interface CardInfo { x: number; y: number; left: number; top: number; right: number; bottom: number; form: number; shown: number; held: boolean; home: boolean }
export interface Box { x: number; y: number; w: number; h: number }
/** Урок на экране; все в координатах поля. У spots x и y – середина. */
export interface Look {
  key: string; words: number; age: number; tip: boolean; button: boolean; text: string; note: Box | null; hand: Box | null;
  rings: { x: number; y: number; rx: number; ry: number }[]; bow: { x: number; y: number }[]; spots: { number: Box; tag: Box; name: Box } | null;
}
/** Знаки знакомства на дверце, в координатах поля. */
export interface Marks { marks: { id: number; x: number; y: number; r: number; alpha: number; outcome: string | null }[]; links: { a: number; b: number; key: string; outcome: string | null; tonight: boolean }[] }
/** Магазин: свои вещи сверху, какая из них объясняет себя, окно замены; в координатах поля. */
export interface ShopLook { offers: ({ item: Habit | Food; up: boolean; price: number } | null)[]; owned: { item: Habit | Food; x: number; y: number }[]; tip: Habit | Food | null; choices: { item: Habit | Food; x: number; y: number }[] }
export interface Sm {
  shop: ShopLook | null;
  /** Где висят пометки недели, в координатах поля. */
  week: Record<'clock' | 'sick' | 'frost', { x: number; y: number } | null> | null;
  links: Marks | null; journal: { cells: number; portraits: number; chosen: KindCode; rows: number; found: number } | null;
  lesson: Look | null; refusal: string; meeting: string; outlook: { tape: string; verdict: string; scared: number }; texts(): string[];
  state: State; meta: Meta; speed: number; frames: number; clock: { now: number }; idle: boolean; playing: boolean; dragging: boolean; still: boolean;
  card(id: number): CardInfo | null; load(s: State): void; day(d: number): { x: number; y: number }; at(x: number, y: number): { x: number; y: number }; cards: number[]; scene: string;
}
declare global { interface Window { __sm: Sm } }

/** В GitHub Actions нет видеокарты: кадр рисует процессор, и те же сцены идут в разы дольше. */
export const LONG = process.env.CI ? 8 : 1;

let id = 1;
export const prob = (code: KindCode, power: number, more: Partial<Problem> = {}): Problem => ({
  id: id++, code, power, age: 0, sticker: null, parts: [code], fresh: false, iced: false, ...more,
});
export const THEMES = ['home', 'health', 'family', 'money', 'work', 'neigh', 'phone'] as const;

export function day(d: number, cells: Partial<Record<number, Problem[]>>, more: Partial<State> = {}): State {
  return { ...newRun(7), themes: [...THEMES], week: 3, day: d, phase: 'day', cells: [0, 1, 2, 3, 4, 5, 6].map((i) => cells[i] ?? []), ...more };
}

export const errors = new WeakMap<Page, string[]>();
export function watch(page: Page): string[] {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') list.push(m.text()); });
  return list;
}

/** Открывает игру с заданным состоянием; meta – журнал, настройки, checkpoint – начало месяца для повтора. */
export async function open(page: Page, state: State | null, meta: Partial<Meta> = {}, query = '', checkpoint: State | null = state): Promise<string[]> {
  const list = watch(page);
  // Обучение пройдено: ни уроков, ни подсказок по случаю в чужих проверках.
  const m = { ...newMeta(), runs: 1, lessons: ALL_LESSONS, ...meta, settings: { ...newMeta().settings, lang: 'ru' as const, ...meta.settings } };
  await page.addInitScript(([rk, r, mk, mt]) => {
    if (sessionStorage.getItem('ready')) return;
    sessionStorage.setItem('ready', '1');
    if (r) localStorage.setItem(rk!, r);
    if (mt) localStorage.setItem(mk!, mt);
  }, [RUN_KEY, state ? encodeRun({ state, checkpoint: checkpoint ?? state }) : '', META_KEY, encodeMeta(m)] as const);
  await page.goto(`/?debug=1&go=1${query}`);
  await ready(page);
  return list;
}
export async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__sm?.idle, null, { timeout: 40_000 * LONG });
}
export const lesson = (page: Page): Promise<Look | null> => page.evaluate(() => window.__sm.lesson);
export const marks = (page: Page): Promise<Marks> => page.evaluate(() => window.__sm.links!);
export const state = (page: Page): Promise<State> => page.evaluate(() => window.__sm.state);
export async function card(page: Page, code: KindCode): Promise<CardInfo> {
  const c = await page.evaluate((k) => { const p = window.__sm.state.cells.flat().find((x) => x.code === k); return p ? window.__sm.card(p.id) : null; }, code);
  if (!c) throw new Error(`нет карточки ${code}`);
  return c;
}
export async function hit(page: Page, code: KindCode): Promise<void> { const c = await card(page, code); await page.mouse.click(c.x, c.y); }
export async function drag(page: Page, code: KindCode, to: number): Promise<void> {
  const c = await card(page, code);
  const d = await page.evaluate((n) => window.__sm.day(n), to);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 20, c.y);
  await page.mouse.move(d.x, d.y, { steps: 4 });
  await page.mouse.up();
}
export async function at(page: Page, x: number, y: number): Promise<{ x: number; y: number }> { return page.evaluate(([a, b]) => window.__sm.at(a!, b!), [x, y]); }
export async function clickAt(page: Page, x: number, y: number): Promise<void> { const p = await at(page, x, y); await page.mouse.click(p.x, p.y); }
export async function sleep(page: Page): Promise<void> { await clickAt(page, 1516, 800); }
export async function same(page: Page, before: State): Promise<void> { expect(await state(page)).toEqual(before); }
