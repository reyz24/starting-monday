// Один заход бота с осторожной моделью времени.
import { HALF, formOf } from '../core/content.ts';
import type { FridgeCode, GameEvent, State } from '../core/types.ts';
import { clone, isMonthStart, newRun, retryMonth, type RunOptions } from '../core/rules.ts';
import { STREAM, stream } from '../core/rng.ts';
import { step, type Style } from './styles.ts';

export interface Report {
  /** Дошел до отпуска и до Нового года. */
  half: boolean;
  won: boolean;
  weeks: number;
  seconds: number;
  /** То же время без надбавок за новое: так играет тот, кто все уже видел. */
  known: number;
  /** Сколько раз начинал месяц заново. */
  retries: number;
  /** Когда случалось новое, секунды от начала захода. */
  news: number[];
  /** То же и еще впервые увиденные вторые и третьи формы. */
  sights: number[];
  journal: string[];
  pairs: number;
}

/** Что игрок уже видел раньше; копится между заходами. */
export type Seen = Set<string>;

export function playRun(style: Style, seed: number, fridge: FridgeCode, options: RunOptions = {}, seen: Seen = new Set(), stubborn = 0): Report {
  let s: State = newRun(seed, fridge, options), checkpoint = clone(s), retries = 0, half = false;
  const rng = stream(seed, STREAM.bots, 1);
  const news: number[] = [];
  const sights: number[] = [];
  const before = s.journal.length;
  let time = 0, extra = 0;
  const first = (key: string): boolean => {
    if (seen.has(key)) return false;
    seen.add(key);
    if (!key.startsWith('form:')) news.push(time);
    sights.push(time);
    return true;
  };
  const see = (e: GameEvent): void => {
    if (e.t === 'grow' || e.t === 'boom' || e.t === 'merge' || e.t === 'fed') first(`form:${e.code}${formOf(e.code, e.to)}`);
    if (e.t === 'arrive') seen.add(`form:${e.code}${formOf(e.code, e.power)}`);
    switch (e.t) {
      case 'arrive':
        time += 0.6;
        if (first(`kind:${e.code}`)) { time += 2.5; extra += 2.5; }
        if (e.sticker) first(`sticker:${e.sticker}`);
        break;
      case 'hit': time += 0.5; break;
      case 'move': time += 1.6; break;
      case 'meet': time += 1.6; if (e.isNew) { news.push(time); sights.push(time); time += 2; extra += 2; } break;
      case 'bossHit': time += 0.35; break;
      case 'bought': time += 3; break;
      case 'month': first(`month:${e.month}`); break;
    }
  };
  while (s.phase !== 'won') {
    if (s.phase === 'lost') {
      if (retries === stubborn) break;
      retries++;
      s = retryMonth(checkpoint, s.journal);
    }
    const log: GameEvent[] = [];
    const phase = s.phase;
    step(s, style, rng, log);
    for (const e of log) see(e);
    if (phase === 'morning' && s.phase === 'day') time += 5 + 1.6 * s.cells[s.day]!.length;
    if (phase === 'boss') time += 6.5;
    if (phase === 'boss' && s.shop) {
      time += 10;
      for (const x of [...s.shop.habits, ...s.shop.foods]) if (x) first(`item:${x}`);
    }
    if (isMonthStart(s) && s.week > checkpoint.week) checkpoint = clone(s);
    if (s.week > HALF) half = true;
  }
  return { half, won: s.phase === 'won', weeks: s.stats.weeks, seconds: time, known: time - extra, retries, news, sights, journal: s.journal, pairs: s.journal.length - before };
}
