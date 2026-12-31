// Показ по ссылке: ?from=may – понедельник девятой недели, ?from=december – двадцать пятой. Привычки, еда и журнал готовы.
import { weekSpoons } from './items.ts';
import { newRun } from './rules.ts';
import type { State, TopBoss } from './types.ts';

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

/** Трое, которые вернутся 31 декабря. */
const BIG: TopBoss[] = [
  { power: 22, week: 19, codes: ['tax', 'mom', 'report'] },
  { power: 19, week: 11, codes: ['dentist', 'guests', 'lift'] },
  { power: 17, week: 23, codes: ['uncle', 'gym', 'mail'] },
];
export function decemberRun(): State {
  const s = newRun(16, 'yours', { journal: PAIRS });
  s.week = 25;
  s.nerves = 10;
  s.coupons = 24;
  s.habits = ['early', 'quiet', 'ladle', 'clip', 'match'];
  s.up = ['early', 'ladle', 'clip'];
  s.foods = ['coffee', 'pelmeni', 'firework'];
  s.spoons = s.weekSpoons = weekSpoons(s);
  s.stats = { ...s.stats, weeks: 24, bosses: 3, best: BIG[0]!, top: BIG };
  return s;
}
