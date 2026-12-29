import { describe, expect, it } from 'vitest';
import { bossName } from '../../src/core/names.ts';
import { apply, legalActions, newRun } from '../../src/core/rules.ts';
import type { State } from '../../src/core/types.ts';
import { act, find, move, powers, run } from './helpers.ts';

/** Лучшее решение первой недели до воскресного утра. */
export function bestFirstWeek(): State {
  let s = run(newRun(5, 'yours', { scripted: true }), { t: 'startDay' }).state;
  const go = (...a: Parameters<typeof run> extends [State, ...infer R] ? R : never): void => { s = run(s, ...a).state; };
  go(act('hit', s, 'dishes'));
  go(move(s, 'dentist', 1), { t: 'endDay' }, { t: 'startDay' });
  go(move(s, 'mom', 2), move(s, 'dentist', 2), { t: 'endDay' }, { t: 'startDay' });
  go(move(s, 'urgent', 4), move(s, 'gym', 6), { t: 'endDay' }, { t: 'startDay' });
  go(act('hit', s, 'rent'), act('hit', s, 'rent'), { t: 'endDay' }, { t: 'startDay' });
  go(move(s, 'router', 6), { t: 'endDay' }, { t: 'startDay' });
  go(move(s, 'guests', 6), { t: 'endDay' }, { t: 'startDay' });
  return s;
}

describe('первая неделя', () => {
  it('лучшее решение: Спортогостероутер силой 7, ложек 7, купонов 7', () => {
    let s = bestFirstWeek();
    expect(s.phase).toBe('boss');
    expect([bossName(s.boss!.from, 'ru'), s.boss!.power, s.spoons]).toEqual(['Спортогостероутер', 7, 7]);
    for (let i = 0; i < 7; i++) s = run(s, { t: 'hitBoss' }).state;
    s = run(s, { t: 'endSunday' }).state;
    expect([s.coupons, s.spoons, s.nerves]).toEqual([7, 0, 10]);
    expect(s.shop).toEqual({ habits: ['stash', 'perfect'], foods: ['coffee', 'tea'], rerolls: 0 });
    s = run(s, { t: 'leaveShop' }).state;
    expect([s.spoons, s.week, s.themes.slice(0, 3)]).toEqual([20, 2, ['home', 'health', 'family']]);
  });
  it('до первых двух переносов доступно только нужное', () => {
    let s = run(newRun(5, 'yours', { scripted: true }), { t: 'startDay' }).state;
    expect(powers(s, 0)).toEqual([['dishes', 1]]);
    expect(legalActions(s)).toEqual([act('hit', s, 'dishes')]);
    expect(apply(s, move(s, 'dishes', 1)).refused).toBe('tutor');
    s = run(s, act('hit', s, 'dishes')).state;
    expect(powers(s, 0)).toEqual([['dentist', 2]]);
    expect(legalActions(s)).toEqual([move(s, 'dentist', 1)]);
    s = run(s, move(s, 'dentist', 1)).state;
    expect(legalActions(s)).toEqual([{ t: 'endDay' }]);
    s = run(s, { t: 'endDay' }, { t: 'startDay' }).state;
    expect(legalActions(s)).toEqual([move(s, 'dentist', 2), move(s, 'mom', 2)]);
    s = run(s, move(s, 'mom', 2)).state;
    expect(legalActions(s).length).toBeGreaterThan(4);
    expect(find(s, 'mom').fresh).toBe(true);
  });
});
