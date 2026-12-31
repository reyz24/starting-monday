// Пометки недели второй половины: длинная ночь, простуда, мороз. Зависят только от зерна и недели, в состоянии их нет.
import { SUNDAY, monthOf } from './content.ts';
import { STREAM, pick, stream } from './rng.ts';
import type { State } from './types.ts';

export interface Marks {
  /** После какого вечера ночь длится дважды. */
  clock: number | null;
  /** В какой день удар стоит две ложки. */
  sick: number | null;
  /** В какой клетке никто не меняется, пока этот день не настал. */
  frost: number | null;
}
export type MarkKey = keyof Marks;

const NONE: Marks = { clock: null, sick: null, frost: null };
const OCTOBER = 4, NOVEMBER = 5, DECEMBER = 6;

/** Только для ботов: доигрывая неделю с чужим зерном, они знают ее настоящие пометки. В игре всегда null. */
let known: Marks | null = null;
export const imagineMarks = (m: Marks | null): void => { known = m; };

let last: { seed: number; week: number; marks: Marks } | null = null;
export function marksOf(s: Pick<State, 'seed' | 'week'>): Marks {
  if (known) return known;
  const month = monthOf(s.week);
  if (month < OCTOBER) return NONE;
  if (last?.seed === s.seed && last.week === s.week) return last.marks;
  const rng = stream(s.seed, STREAM.marks, s.week);
  const clock = pick(rng, [1, 2, 3, 4]);
  const sick = month >= NOVEMBER ? pick(rng, [1, 2, 3, 4, 5]) : null;
  const frost = month >= DECEMBER ? pick(rng, [2, 3, 4, 5].filter((d) => d !== sick)) : null;
  last = { seed: s.seed, week: s.week, marks: { clock, sick, frost } };
  return last.marks;
}

/** Сколько ложек стоит удар сегодня. */
export const hitCost = (s: Pick<State, 'seed' | 'week' | 'day'>): 1 | 2 => (s.day < SUNDAY && marksOf(s).sick === s.day ? 2 : 1);
/** Клетка во льду: день еще не настал. */
export const isFrozen = (s: Pick<State, 'seed' | 'week' | 'day'>, day: number): boolean => s.day < day && marksOf(s).frost === day;
