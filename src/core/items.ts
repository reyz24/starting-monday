// Действие привычек и еды. Правила спрашивают числа здесь, а не проверяют привычки сами.
import { FRIDGES } from './content.ts';
import type { Food, Habit, State } from './types.ts';

type Has = { habits: readonly Habit[] };
export const has = (s: Has, h: Habit): boolean => s.habits.includes(h);

export const EARLY_SPOONS = 3;
export const BRUNCH_HITS = 3;
export const STASH_MAX = 4;
export const ENERGY_DEBT = 2;
export const COFFEE = 3;
export const ENERGY = 5;
export const PELMENI = 4;
export const TEA = 2;
export const BOOST_STEP = 2;
export const BOOST_MAX = 20;

export const hitPower = (s: State): number => (has(s, 'ladle') && !s.ladleUsed && s.day < 6 ? 2 : 1);
export const cellCap = (s: State): number => FRIDGES[s.fridge].cap + (has(s, 'clip') ? 1 : 0);
export const biteOf = (s: State, left: number): number => Math.min(5, Math.max(0, left - (has(s, 'thick') ? 2 : 0)));
export const meetingsPerNight = (s: State): number => (has(s, 'match') ? 2 : 1);
/** В ночь после вторника и четверга ничего не растет. */
export const isQuiet = (s: Has, evening: number): boolean => (evening === 1 || evening === 3) && has(s, 'quiet');
export const weekSpoons = (s: State): number =>
  Math.max(0, FRIDGES[s.fridge].spoons + (has(s, 'early') ? EARLY_SPOONS : 0) + (s.boost ?? 0) + s.carry - s.debt);
/** Прибавка после следующего повтора месяца. */
export const nextBoost = (s: State): number => Math.min(BOOST_MAX, (s.boost ?? 0) + BOOST_STEP);

export const NEEDS_TARGET: ReadonlySet<Food> = new Set<Food>(['pelmeni', 'ice', 'kompot']);
export const hitsLeft = (s: State): number => s.spoons + s.forks + s.extraHits;
