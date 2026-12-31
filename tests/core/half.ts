// Отпечатки первых 12 недель: дела, товары магазинов и заходы простых ботов до отпуска.
// Слепок half.json снят этим же кодом до этапа 12, на коммите 9b8e9d8. Переснимать его нельзя, иначе он ничего не проверит.
import { step, type Style } from '../../src/bots/styles.ts';
import { STREAM, stream } from '../../src/core/rng.ts';
import { apply, arrivalsFor, newRun } from '../../src/core/rules.ts';
import type { FridgeCode, GameEvent, Habit, State } from '../../src/core/types.ts';

const HALF_WEEKS = 12;
const print = (x: unknown): string => {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(x)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(36);
};

/** Дела недели: шесть дней подряд. */
const week = (s: State): string => print([0, 1, 2, 3, 4, 5].map((d) => arrivalsFor(s, d)));

/** Полки после пустого воскресенья, сразу и после трех замен. */
function shelves(s: State, habits: Habit[]): string {
  let x: State = { ...s, day: 6, phase: 'boss', boss: null, habits, coupons: 9 };
  x = apply(x, { t: 'endSunday' }).state;
  const out = [x.shop];
  for (let i = 0; i < 3; i++) { x = apply(x, { t: 'reroll' }).state; out.push(x.shop); }
  return print(out);
}

/** Все события захода до боя 12-й недели и чем он кончился. */
function run(style: Style, seed: number, fridge: FridgeCode, calm: boolean, scripted: boolean): string {
  const s = newRun(seed, fridge, { calm, scripted }), rng = stream(seed, STREAM.bots, 1), log: GameEvent[] = [];
  while (s.phase !== 'lost' && !(s.week === HALF_WEEKS && s.phase === 'boss')) step(s, style, rng, log);
  if (s.phase !== 'lost') step(s, style, rng, null);
  return `${print(log)}${s.phase === 'lost' ? '-' : '+'}`;
}

export interface Half { arrivals: string[]; calm: string[]; shops: string[]; runs: Record<string, string> }
export function half(): Half {
  const seeds = Array.from({ length: 200 }, (_, i) => i * 37 + 1), weeks = Array.from({ length: HALF_WEEKS }, (_, i) => i + 1);
  const some: Habit[] = ['ladle', 'quiet', 'match'];
  const runs: Record<string, string> = {};
  for (const style of ['now', 'later', 'novice', 'growth'] as const) for (const fridge of ['yours', 'student', 'granny'] as const) for (const calm of [false, true]) {
    runs[`${style} ${fridge}${calm ? ' calm' : ''}`] = Array.from({ length: 24 }, (_, i) => run(style, i * 31 + 5, fridge, calm, i % 4 === 0 && fridge === 'yours')).join(' ');
  }
  return {
    arrivals: seeds.map((seed) => weeks.map((w) => week({ ...newRun(seed), week: w })).join(' ')),
    calm: seeds.slice(0, 40).map((seed) => weeks.map((w) => week({ ...newRun(seed, 'yours', { calm: true }), week: w })).join(' ')),
    shops: seeds.map((seed) => weeks.slice(0, -1).map((w) => shelves({ ...newRun(seed), week: w }, []) + shelves({ ...newRun(seed), week: w }, some)).join(' ')),
    runs,
  };
}
