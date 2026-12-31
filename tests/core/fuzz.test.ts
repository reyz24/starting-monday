import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cellCap } from '../../src/core/items.ts';
import { apply, legalActions, newRun } from '../../src/core/rules.ts';
import type { FridgeCode, State } from '../../src/core/types.ts';

const check = (s: State): void => {
  const bad = (why: string): never => { throw new Error(`${why}: неделя ${s.week}, день ${s.day}, ${JSON.stringify(s.cells)}`); };
  s.cells.forEach((cell, day) => {
    for (const p of cell) if (!Number.isInteger(p.power) || p.power < 1) bad('сила');
    if (day < s.day && cell.length) bad('дело осталось в прошлом');
    if (day > s.day && day < 6 && cell.length > cellCap(s) + cell.filter((p) => p.sticker === 'urgent').length) bad('клетка');
  });
  if (s.spoons < 0 || s.forks < 0 || s.coupons < 0 || !Number.isInteger(s.spoons)) bad('ложки или купоны');
  if (s.nerves < 0 || s.nerves > s.maxNerves) bad('нервы');
  if (s.habits.length > 5 || s.foods.length > 3 || new Set(s.habits).size !== s.habits.length || (s.up ?? []).some((h) => !s.habits.includes(h))) bad('вещи');
  if (s.boss && s.boss.power < 0) bad('босс');
  const ids = s.cells.flat().map((p) => p.id);
  if (new Set(ids).size !== ids.length) bad('дело раздвоилось');
};

/** Играет случайно до конца захода: числа выбирают действие из списка допустимых. */
function play(seed: number, fridge: FridgeCode, calm: boolean, scripted: boolean, week: number, picks: number[]): State {
  let s = newRun(seed, fridge, { calm, scripted });
  s = { ...s, coupons: 30, ...(week > 1 ? { week, habits: ['clip', 'match', 'twomin'], foods: ['firework', 'ice'] } : {}) };
  for (let i = 0; s.phase !== 'won' && s.phase !== 'lost' && i < 1500; i++) {
    const all = legalActions(s);
    if (!all.length) throw new Error(`тупик в фазе ${s.phase}`);
    const r = apply(s, all[Math.floor((picks[i % picks.length]! * 7919 + i * 31) % all.length)]!);
    if (r.refused) throw new Error(`отказ допустимому: ${r.refused}`);
    s = r.state;
    check(s);
  }
  return s;
}

describe('случайные заходы', () => {
  it('ни одна последовательность не ломает состояние, 1000 заходов', () => {
    fc.assert(
      fc.property(
        fc.integer(), fc.constantFrom<FridgeCode>('yours', 'student', 'granny'), fc.boolean(), fc.boolean(), fc.constantFrom(1, 1, 11, 17, 25),
        fc.array(fc.nat(100000), { minLength: 20, maxLength: 200 }),
        (seed, fridge, calm, scripted, week, picks) => {
          const a = play(seed, fridge, calm, scripted && week === 1, week, picks);
          expect(play(seed, fridge, calm, scripted && week === 1, week, picks)).toEqual(a);
        },
      ),
      { numRuns: 1000 },
    );
  }, 60000);
});
