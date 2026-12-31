// Сохранение с номером версии. Чтение никогда не бросает: битое или старое возвращает null.
import { FRIDGES, HABITS, KINDS, PRICES, WEEKS } from './content.ts';
import { BOOST_MAX } from './items.ts';
import type { BossPart, FridgeCode, Habit, KindCode, Lang, Problem, State, TopBoss } from './types.ts';

export const SAVE_VERSION = 1;
export const RUN_KEY = 'starting-monday/run';
export const META_KEY = 'starting-monday/meta';

export interface RunSave { state: State; /** Начало текущего месяца. */ checkpoint: State }

export interface Photo { from: BossPart[]; power: number; week: number }
export interface Settings { sound: number; music: number; calm: boolean; /** null – как в системе. */ still: boolean | null; lang: Lang | null }
export interface Meta {
  journal: string[];
  gallery: Photo[];
  fridges: FridgeCode[];
  fridge: FridgeCode;
  runs: number;
  wins: number;
  /** Что обучение уже показало: ключи уроков и подсказок, goal, spoons, card, skip. */
  lessons: string[];
  settings: Settings;
}

export const newMeta = (): Meta => ({
  journal: [], gallery: [], fridges: ['yours'], fridge: 'yours', runs: 0, wins: 0, lessons: [],
  settings: { sound: 0.8, music: 0.6, calm: false, still: null, lang: null },
});

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => Number.isInteger(x);
const isKind = (x: unknown): x is KindCode => typeof x === 'string' && x in KINDS;
const listOf = (x: unknown, f: (y: unknown) => boolean): boolean => Array.isArray(x) && x.every(f);
const isProblem = (x: unknown): x is Problem =>
  isObj(x) && isInt(x.id) && isKind(x.code) && isInt(x.power) && x.power > 0 && isInt(x.age) && listOf(x.parts, isKind);
const isPart = (x: unknown): x is BossPart => isObj(x) && isKind(x.code) && isInt(x.power) && listOf(x.parts, isKind);
const isTop = (x: unknown): x is TopBoss => isObj(x) && isInt(x.power) && x.power > 0 && isInt(x.week) && listOf(x.codes, isKind) && (x.codes as unknown[]).length > 0;

const PHASES = ['morning', 'day', 'boss', 'shop', 'won', 'lost'];
const NUMBERS = ['seed', 'week', 'day', 'spoons', 'weekSpoons', 'forks', 'extraHits', 'nerves', 'maxNerves', 'coupons', 'debt', 'carry', 'nextId', 'mixes', 'tutor'];

export function isState(x: unknown): x is State {
  if (!isObj(x) || !NUMBERS.every((k) => isInt(x[k]))) return false;
  const s = x as unknown as State;
  return s.week >= 1 && s.week <= WEEKS && s.day >= 0 && s.day <= 6 && PHASES.includes(s.phase) && s.fridge in FRIDGES
    && Array.isArray(s.cells) && s.cells.length === 7 && s.cells.every((c) => listOf(c, isProblem))
    && listOf(s.habits, (h) => (h as string) in PRICES) && listOf(s.foods, (f) => (f as string) in PRICES)
    && listOf(s.themes, (t) => typeof t === 'string') && s.themes.length === 7 && listOf(s.journal, (k) => typeof k === 'string')
    && (s.boss === null || (isObj(s.boss) && isInt(s.boss.power) && listOf(s.boss.from, isPart)))
    && (s.shop === null || (isObj(s.shop) && Array.isArray(s.shop.habits) && Array.isArray(s.shop.foods)))
    && (s.boost === undefined || (isInt(s.boost) && s.boost >= 0 && s.boost <= BOOST_MAX))
    && (s.up === undefined || (listOf(s.up, (h) => HABITS.includes(h as Habit) && s.habits.includes(h as Habit)) && new Set(s.up).size === s.up.length))
    && isObj(s.stats) && (s.stats.top === undefined || (listOf(s.stats.top, isTop) && s.stats.top.length <= 3));
}

const parse = (text: string | null): Record<string, unknown> | null => {
  if (!text) return null;
  try {
    const x: unknown = JSON.parse(text);
    return isObj(x) && x.v === SAVE_VERSION ? x : null;
  } catch { return null; }
};

export const encodeRun = (r: RunSave): string => JSON.stringify({ v: SAVE_VERSION, ...r });
export function decodeRun(text: string | null): RunSave | null {
  const x = parse(text);
  return x && isState(x.state) && isState(x.checkpoint) ? { state: x.state, checkpoint: x.checkpoint } : null;
}

export const encodeMeta = (m: Meta): string => JSON.stringify({ v: SAVE_VERSION, ...m });
/** Журнал и галерея ценнее захода: берем все, что цело, остальное – по умолчанию. */
export function decodeMeta(text: string | null): Meta {
  const m = newMeta();
  const x = parse(text);
  if (!x) return m;
  if (listOf(x.journal, (k) => typeof k === 'string')) m.journal = x.journal as string[];
  if (Array.isArray(x.gallery)) m.gallery = (x.gallery as Photo[]).filter((p) => isObj(p) && isInt(p.power) && isInt(p.week) && listOf(p.from, isPart));
  if (listOf(x.fridges, (f) => (f as string) in FRIDGES)) m.fridges = [...new Set(['yours', ...(x.fridges as FridgeCode[])])] as FridgeCode[];
  if (typeof x.fridge === 'string' && m.fridges.includes(x.fridge as FridgeCode)) m.fridge = x.fridge as FridgeCode;
  if (isInt(x.runs)) m.runs = x.runs;
  if (isInt(x.wins)) m.wins = x.wins;
  if (listOf(x.lessons, (k) => typeof k === 'string')) m.lessons = [...new Set(x.lessons as string[])];
  if (isObj(x.settings)) {
    const s = x.settings;
    const vol = (v: unknown, d: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
    m.settings = {
      sound: vol(s.sound, 0.8), music: vol(s.music, 0.6), calm: s.calm === true,
      still: typeof s.still === 'boolean' ? s.still : null, lang: s.lang === 'ru' || s.lang === 'en' ? s.lang : null,
    };
  }
  return m;
}

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Хранилище, которое не падает: в приватном окне игра идет без сохранения. */
export function safeStore(get: () => Store): Store {
  const guard = <T>(f: (s: Store) => T, d: T): T => { try { return f(get()); } catch { return d; } };
  return {
    getItem: (k) => guard((s) => s.getItem(k), null),
    setItem: (k, v) => guard((s) => s.setItem(k, v), undefined),
    removeItem: (k) => guard((s) => s.removeItem(k), undefined),
  };
}
