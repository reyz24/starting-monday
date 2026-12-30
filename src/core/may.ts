// Последний месяц по ссылке ?from=may: понедельник девятой недели с готовыми привычками, едой и журналом.
import { weekSpoons } from './items.ts';
import { newRun } from './rules.ts';
import type { State } from './types.ts';

const PAIRS = ['mom+dentist', 'leak+plumber', 'diet+cake', 'leak+guests', 'mom+uncle', 'uncle+plumber', 'deadline+report', 'tax+debtor'];

export function mayRun(): State {
  const s = newRun(16, 'yours', { journal: PAIRS });
  s.week = 9;
  s.nerves = 10;
  s.coupons = 9;
  s.habits = ['early', 'quiet', 'ladle', 'clip'];
  s.foods = ['coffee', 'pelmeni', 'tea'];
  s.spoons = s.weekSpoons = weekSpoons(s);
  s.stats.weeks = 8;
  return s;
}
