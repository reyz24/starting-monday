// Действие привычек и еды. Правила спрашивают числа здесь, а не проверяют привычки сами.
import { FRIDGES, PRICES, WEEKS } from './content.ts';
import type { Food, Habit, RunStats, State, TopBoss } from './types.ts';

type Has = { habits: readonly Habit[]; up?: readonly Habit[] };
export const has = (s: Has, h: Habit): boolean => s.habits.includes(h);
/** Привычка усилена. */
export const isUp = (s: Has, h: Habit): boolean => !!s.up?.includes(h) && has(s, h);
/** Число привычки: нет ее, есть, усилена. */
const by = (s: Has, h: Habit, none: number, plain: number, strong: number): number => (!has(s, h) ? none : isUp(s, h) ? strong : plain);

export const ENERGY_DEBT = 2;
export const COFFEE = 3;
export const ENERGY = 5;
export const PELMENI = 4;
export const TEA = 2;
export const FIREWORK = 10;
export const BOOST_STEP = 2;
export const BOOST_MAX = 20;
export const PERFECT = 2;

export const hitPower = (s: State): number => (!s.ladleUsed && s.day < 6 ? by(s, 'ladle', 1, 2, 3) : 1);
export const cellCap = (s: State): number => FRIDGES[s.fridge].cap + by(s, 'clip', 0, 1, 2);
export const biteOf = (s: State, left: number): number => Math.min(5, Math.max(0, left - by(s, 'thick', 0, 2, 4)));
export const meetingsPerNight = (s: State): number => by(s, 'match', 1, 2, 3);
/** На сколько ночей быстрее все, что уходит само. */
export const meltBy = (s: Has): number => by(s, 'melt', 0, 1, 2);
export const brunchHits = (s: State): number => by(s, 'brunch', 0, 3, 5);
export const stashMax = (s: State): number => by(s, 'stash', 0, 4, 8);
/** Во сколько раз больше купонов, если босс добит последним ударом. */
export const perfectBy = (s: State): number => by(s, 'perfect', 1, PERFECT, 3);
/** На сколько дней вперед видно, кто придет. */
export const listDays = (s: State): number => by(s, 'list', 0, 1, 2);
/** В ночь после вторника и четверга ничего не растет, с усилением – и после субботы. */
export const isQuiet = (s: Has, evening: number): boolean => has(s, 'quiet') && (evening === 1 || evening === 3 || (evening === 5 && isUp(s, 'quiet')));
export const weekSpoons = (s: State): number =>
  Math.max(0, FRIDGES[s.fridge].spoons + by(s, 'early', 0, 3, 5) + (s.boost ?? 0) + s.carry - s.debt);
/** Прибавка после следующего повтора месяца. */
export const nextBoost = (s: State): number => Math.min(BOOST_MAX, (s.boost ?? 0) + BOOST_STEP);

export const NEEDS_TARGET: ReadonlySet<Food> = new Set<Food>(['pelmeni', 'ice', 'kompot']);
export const hitsLeft = (s: State): number => s.spoons + s.forks + s.extraHits;

/** На полке лежит твоя же привычка: это усиление. */
export const isUpgrade = (s: Has, item: Habit | Food): boolean => s.habits.includes(item as Habit);
/** Усиление в полтора раза дороже, вверх до целого. */
export const priceOf = (s: Has, item: Habit | Food): number => (isUpgrade(s, item) ? Math.ceil(PRICES[item] * 1.5) : PRICES[item]);

/** Три самых больших побежденных босса. Старое сохранение помнит только одного. */
export const topOf = (s: RunStats): TopBoss[] => s.top ?? (s.best ? [s.best] : []);
/** Половина силы каждого из трех самых больших боссов захода: столько вернется 31 декабря. */
export const yearParts = (s: Pick<State, 'stats'>): number[] => topOf(s.stats).map((b) => Math.round(b.power / 2));
export const yearPower = (s: Pick<State, 'stats'>): number => yearParts(s).reduce((a, b) => a + b, 0);
/** Итоги года подводят в последнее воскресенье. */
export const yearDue = (s: Pick<State, 'stats' | 'week'>): number => (s.week === WEEKS ? yearPower(s) : 0);
