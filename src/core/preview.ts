// Прогноз для подсказок: сила к утру каждого дня и знакомые в клетке. Встречи в силу не входят.
// Для каждого дня дело проживает ночи заново: в морозной клетке его сила другая, чем в соседней.
import { KINDS, SUNDAY, findMeeting } from './content.ts';
import { brunchHits, hitsLeft, meltBy, yearDue } from './items.ts';
import { isFrozen } from './marks.ts';
import { canMove, findProblem, hasLeft, liveNight } from './rules.ts';
import type { MeetingOutcome, Problem, State } from './types.ts';

export interface DayForecast {
  day: number;
  allowed: boolean;
  /** Сила к утру этого дня; 0 – к этому утру дела уже нет; null – конверт, не видно. */
  power: number | null;
  /** null – знакомых нет, 'unknown' – есть, но пара еще не открыта. */
  pair: MeetingOutcome | 'unknown' | null;
  withId: number | null;
}

/** Сила дела к утру дня, если лежать ему там с сегодняшнего вечера; 0 – к этому утру его уже нет. */
export function powerBy(s: State, p: Problem, day: number): number {
  const ghost = { code: p.code, power: p.power, age: p.age, iced: p.iced };
  for (let evening = s.day; evening < day; evening++) if (hasLeft(liveNight(ghost, evening, day, s))) return 0;
  return ghost.power;
}

export function forecast(s: State, id: number): DayForecast[] {
  const f = findProblem(s, id);
  if (!f) return [];
  const { p, day: from } = f;
  const hidden = p.sticker === 'envelope';
  const out: DayForecast[] = [];
  for (let day = s.day + 1; day <= SUNDAY; day++) {
    let pair: DayForecast['pair'] = null;
    let withId: number | null = null;
    if (!hidden) {
      for (const other of s.cells[day]!) {
        if (other.id === id || other.sticker === 'envelope') continue;
        const m = findMeeting(p.code, other.code);
        if (!m) continue;
        pair = s.journal.includes(m.key) ? m.outcome : 'unknown';
        withId = other.id;
        break;
      }
    }
    out.push({ day, allowed: day === from || !canMove(s, p, from, day), power: hidden ? null : powerBy(s, p, day), pair, withId });
  }
  return out;
}

export interface SundayForecast {
  /** Сила босса к утру воскресенья, без конвертов и без встреч. */
  power: number;
  envelope: boolean;
  /** Там лежат знакомые: ночью сила может измениться. */
  friends: boolean;
  /** Сколько ударов будет у игрока. */
  hits: number;
}

/** Что ждет в воскресенье, если больше ничего не трогать: каждое дело доживает теми же правилами ночи. В последнюю неделю сюда входят и итоги года. */
export function sundayForecast(s: State): SundayForecast {
  const out = { power: yearDue(s), envelope: false, friends: false, hits: hitsLeft(s) + brunchHits(s) };
  for (const p of s.cells[SUNDAY]!) {
    const f = forecast(s, p.id).at(-1);
    if (!f) continue;
    if (f.power === null) out.envelope = true; else out.power += f.power;
    if (f.pair) out.friends = true;
  }
  return out;
}

/** Бирка с характером: число показывает, сколько ночей осталось. */
export type Tag = { t: 'plus'; n: number } | { t: 'double' } | { t: 'waits' } | { t: 'minus'; n: number }
  | { t: 'leaves'; nights: number } | { t: 'boom'; nights: number } | { t: 'gift'; nights: number } | { t: 'hidden' } | { t: 'iced' };

export function tagOf(s: State, p: Problem): Tag {
  if (p.sticker === 'envelope') return { t: 'hidden' };
  // В морозной клетке дело тоже во льду, пока день не настал.
  if (p.iced || isFrozen(s, findProblem(s, p.id)?.day ?? -1)) return { t: 'iced' };
  const fast = meltBy(s);
  switch (KINDS[p.code].nature) {
    case 'plus1': return { t: 'plus', n: 1 };
    case 'plus2': return { t: 'plus', n: 2 };
    case 'double': return { t: 'double' };
    case 'flat': return { t: 'waits' };
    case 'minus1': return { t: 'minus', n: 1 + fast };
    case 'gone2': return { t: 'leaves', nights: Math.max(1, 2 - fast - p.age) };
    case 'bomb3': return p.age >= 3 ? { t: 'waits' } : { t: 'boom', nights: 3 - p.age };
    case 'gift2': return { t: 'gift', nights: Math.max(1, 2 - fast - p.age) };
    case 'gift3': return { t: 'gift', nights: Math.max(1, 3 - fast - p.age) };
  }
}
