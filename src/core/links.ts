// Знакомства на дверце: кого еще можно свести и кто сойдется этой ночью. Правил не меняет, пары считает тем же, чем ночь.
import { SUNDAY } from './content.ts';
import { cellCap, meetingsPerNight } from './items.ts';
import { canMove, firstPair, hasLeft, liveNight } from './rules.ts';
import type { MeetingOutcome, Problem, State } from './types.ts';

export interface Link {
  a: number;
  b: number;
  key: string;
  /** Чем кончится; null – пара еще не открыта. */
  outcome: MeetingOutcome | null;
  /** Лежат в одном дне и сойдутся этой ночью. */
  tonight: boolean;
}

/** Кого и в каком порядке сведет ночь в этой клетке. Кто съел или склеил, встретится еще раз. */
function pairsOf(cell: readonly Problem[], times: number): { a: number; b: number; key: string }[] {
  const out: { a: number; b: number; key: string }[] = [];
  let left = cell.slice();
  for (let n = times; n > 0; n--) {
    const m = firstPair(left);
    if (!m) break;
    out.push({ a: m.first.id, b: m.second.id, key: m.key });
    left = left.filter((p) => p !== m.second && (p !== m.first || m.outcome === 'E' || m.outcome === 'M'));
  }
  return out;
}

export function linksOf(s: State): Link[] {
  if (s.phase !== 'day') return [];
  const times = meetingsPerNight(s);
  // Кто этой ночью уйдет сам, уже никого не встретит. В морозной клетке никто не уходит, поэтому ответ зависит от дня.
  const stays = (p: Problem, day: number): boolean => !hasLeft(liveNight({ code: p.code, power: p.power, age: p.age, iced: p.iced }, s.day, day, s));
  // Конверта для знаков нет.
  const seen = s.cells.map((cell) => cell.filter((p) => p.sticker !== 'envelope'));
  const cells = seen.map((cell, day) => cell.filter((p) => stays(p, day)));
  const out: Link[] = [];
  const add = (a: number, b: number, key: string, outcome: MeetingOutcome, tonight: boolean): void => {
    out.push({ a, b, key, outcome: s.journal.includes(key) ? outcome : null, tonight });
  };
  const all = seen.flatMap((cell, day) => (day < s.day ? [] : cell.map((p) => ({ p, day }))));
  const night = new Set<string>();
  for (let day = s.day + 1; day <= SUNDAY; day++) for (const { a, b } of pairsOf(cells[day]!, times)) night.add(`${a}|${b}`);

  /** Встанут ли оба в этот день и сойдутся ли там. Мешать могут только те, кого оттуда уже не убрать. */
  const fits = (x: Problem, from: number, y: Problem, at: number, day: number): boolean => {
    const movers = [[x, from], [y, at]].filter(([, d]) => d !== day) as [Problem, number][];
    if (movers.some(([p, d]) => canMove(s, p, d, day)) || !stays(x, day) || !stays(y, day)) return false;
    // «СРОЧНО» влезает на завтра и в полную клетку, остальным нужно по месту.
    const need = movers.filter(([p]) => p.sticker !== 'urgent').length;
    if (day !== SUNDAY && need && s.cells[day]!.length + need > cellCap(s)) return false;
    const stay = cells[day]!.filter((p) => p === x || p === y || !p.fresh);
    return pairsOf([...stay, ...movers.map(([p]) => p)], times).some((m) => (m.a === x.id && m.b === y.id) || (m.a === y.id && m.b === x.id));
  };

  all.forEach(({ p: x, day: from }, i) => {
    for (const { p: y, day: at } of all.slice(i + 1)) {
      const m = firstPair([x, y]);
      if (!m) continue;
      if (night.has(`${x.id}|${y.id}`) || night.has(`${y.id}|${x.id}`)) { add(x.id, y.id, m.key, m.outcome, true); continue; }
      // В одном будущем дне первой сойдется другая пара; обоих, переложенных раньше, уже не сдвинуть.
      if ((from === at && from !== s.day) || !(from === s.day || at === s.day || x.fresh || y.fresh)) continue;
      for (let day = s.day + 1; day <= SUNDAY; day++) if (fits(x, from, y, at, day)) { add(x.id, y.id, m.key, m.outcome, false); break; }
    }
  });
  return out;
}
