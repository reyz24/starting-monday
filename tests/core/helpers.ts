import { KINDS } from '../../src/core/content.ts';
import { apply, newRun, type RunOptions } from '../../src/core/rules.ts';
import type { Action, FridgeCode, GameEvent, KindCode, Problem, State } from '../../src/core/types.ts';

let nextId = 1000;
export const prob = (code: KindCode, power = KINDS[code].power, more: Partial<Problem> = {}): Problem => ({
  id: nextId++, code, power, age: 0, sticker: null, parts: [code], fresh: false, iced: false, ...more,
});

/** Состояние дня без прихода дел: клетки задает тест. */
export function at(day: number, cells: Partial<Record<number, Problem[]>> = {}, more: Partial<State> = {}, fridge: FridgeCode = 'yours', options: RunOptions = {}): State {
  const s = newRun(1, fridge, options);
  return { ...s, day, phase: 'day', tutor: 3, cells: [0, 1, 2, 3, 4, 5, 6].map((d) => cells[d] ?? []), ...more };
}

export function run(s: State, ...actions: Action[]): { state: State; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = apply(s, a);
    if (r.refused) throw new Error(`${JSON.stringify(a)}: ${r.refused}`);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/** Ночи подряд; утренние дела выбрасываются, чтобы не мешать. */
export function nights(s: State, n: number): { state: State; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (let i = 0; i < n; i++) {
    const r = run(s, { t: 'endDay' });
    events.push(...r.events);
    s = { ...r.state, phase: 'day' };
  }
  return { state: s, events };
}

export const powers = (s: State, day: number): [KindCode, number][] => s.cells[day]!.map((p) => [p.code, p.power]);
export const find = (s: State, code: KindCode): Problem => s.cells.flat().find((p) => p.code === code)!;
export const act = (t: 'hit', s: State, code: KindCode): Action => ({ t, id: find(s, code).id });
export const move = (s: State, code: KindCode, day: number): Action => ({ t: 'move', id: find(s, code).id, day });
