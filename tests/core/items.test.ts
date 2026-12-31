import { describe, expect, it } from 'vitest';
import { PRICES } from '../../src/core/content.ts';
import { apply, arrivalsFor, newRun } from '../../src/core/rules.ts';
import { forecast } from '../../src/core/preview.ts';
import type { Food, Habit, State } from '../../src/core/types.ts';
import { act, at, find, move, nights, powers, prob, run } from './helpers.ts';

const withHabit = (h: Habit, more: Partial<State> = {}): Partial<State> => ({ habits: [h], ...more });
const eat = (food: Food, s: State, id?: number) => run({ ...s, foods: [food] }, { t: 'food', slot: 0, ...(id === undefined ? {} : { id }) });
const sundayMorning = (spoons: number, power: number, more: Partial<State>): State =>
  run(at(6, { 6: [prob('gym', power)] }, { phase: 'morning', spoons, ...more }), { t: 'startDay' }).state;
const fight = (s: State): State => {
  while (!apply(s, { t: 'hitBoss' }).refused) s = run(s, { t: 'hitBoss' }).state;
  return run(s, { t: 'endSunday' }).state;
};
/** Начало следующей недели из магазина. */
const nextWeek = (more: Partial<State>): State => run({ ...at(6), phase: 'shop', shop: { habits: [], foods: [], rerolls: 0 }, ...more }, { t: 'leaveShop' }).state;

describe('привычки', () => {
  it('Половник: первый удар дня снимает 2, второй – 1', () => {
    let s = at(0, { 0: [prob('gym', 5)] }, withHabit('ladle'));
    s = run(s, act('hit', s, 'gym')).state;
    expect([powers(s, 0), s.spoons]).toEqual([[['gym', 3]], 19]);
    s = run(s, act('hit', s, 'gym')).state;
    expect([powers(s, 0), s.spoons]).toEqual([[['gym', 2]], 18]);
  });
  it('Половник не действует в воскресенье', () => {
    expect(run(sundayMorning(5, 5, withHabit('ladle')), { t: 'hitBoss' }).state.boss!.power).toBe(4);
  });
  it('Ранний подъем: 23 ложки в неделю', () => { expect(nextWeek(withHabit('early')).spoons).toBe(23); });
  it('Воскресный завтрак: 3 удара сверх ложек, уходят раньше ложек', () => {
    const s = sundayMorning(10, 12, withHabit('brunch'));
    const three = run(s, { t: 'hitBoss' }, { t: 'hitBoss' }, { t: 'hitBoss' }).state;
    expect([three.extraHits, three.spoons]).toEqual([0, 10]);
    expect(fight(s)).toMatchObject({ coupons: 12, nerves: 10, spoons: 1 });
  });
  it('Правило двух минут: дела силой 1 исчезают утром', () => {
    const base = at(3, { 3: [prob('dishes', 1), prob('gym', 3)] }, { phase: 'morning', week: 5 });
    const came = arrivalsFor(base, 3).filter((a) => a.power > 1).length;
    const s = run({ ...base, habits: ['twomin'] }, { t: 'startDay' }).state;
    expect(s.cells[3]!.every((p) => p.power > 1)).toBe(true);
    expect(s.cells[3]).toHaveLength(1 + came);
  });
  it('Толстокожесть: на 2 нерва меньше, предел 5 действует после', () => {
    expect(fight(sundayMorning(0, 4, withHabit('thick'))).nerves).toBe(8);
    expect(fight(sundayMorning(0, 6, withHabit('thick'))).nerves).toBe(6);
    expect(fight(sundayMorning(0, 40, withHabit('thick'))).nerves).toBe(5);
    expect(fight(sundayMorning(0, 2, withHabit('thick'))).nerves).toBe(10);
  });
  it('Тихие ночи: после вторника и четверга не растет и не стареет, но встречается', () => {
    const s = at(1, { 5: [prob('dentist', 2), prob('deadline', 1)] }, withHabit('quiet'));
    expect(forecast(s, find(s, 'dentist').id).map((d) => d.power)).toEqual([2, 4, 4, 8, 16]);
    const one = nights(s, 1).state;
    expect([powers(one, 5), one.cells[5]!.map((p) => p.age)]).toEqual([[['dentist', 2], ['deadline', 1]], [0, 0]]);
    expect(powers(nights(one, 1).state, 5)).toEqual([['dentist', 4], ['deadline', 1]]);
    expect(nights(at(1, { 5: [prob('mom'), prob('dentist')] }, withHabit('quiet')), 1).state.cells[5]).toEqual([]);
  });
  it('Заначка: до 4 ложек после боя', () => {
    expect(fight(sundayMorning(9, 3, withHabit('stash'))).carry).toBe(4);
    expect(fight(sundayMorning(5, 3, withHabit('stash'))).carry).toBe(2);
    expect(fight(sundayMorning(9, 3, {})).carry).toBe(0);
    expect(nextWeek(withHabit('stash', { carry: 4 })).spoons).toBe(24);
  });
  it('Само пройдет: тает по 2, проходит и дозревает на ночь раньше', () => {
    const s = at(0, { 5: [prob('cold', 3), prob('urgent'), prob('granny')], 6: [prob('debtor')] }, withHabit('melt', { nerves: 5 }));
    const one = nights(s, 1).state;
    expect([powers(one, 5), one.nerves, powers(one, 6)]).toEqual([[['cold', 1]], 6, [['debtor', 2]]]);
    const two = nights(one, 1).state;
    expect([two.cells[5], two.cells[6], two.coupons]).toEqual([[], [], 3]);
  });
  it('Сводник: две встречи в клетке за ночь', () => {
    const cell = () => [prob('guests'), prob('clean'), prob('mom'), prob('dentist')];
    expect(nights(at(0, { 6: cell() }), 1).state.cells[6]).toHaveLength(2);
    expect(nights(at(0, { 6: cell() }, withHabit('match')), 1).state.cells[6]).toHaveLength(0);
  });
  it('Перфекционист: босс ровно по силам – купоны вдвойне', () => {
    expect(fight(sundayMorning(8, 8, withHabit('perfect'))).coupons).toBe(16);
    expect(fight(sundayMorning(9, 8, withHabit('perfect'))).coupons).toBe(8);
    expect(fight(sundayMorning(5, 8, { habits: ['perfect', 'brunch'] })).coupons).toBe(16);
  });
  it('Прищепка: в клетку влезает 4', () => {
    const three = [prob('lift'), prob('call'), prob('gym')];
    const s = at(0, { 0: [prob('dishes'), prob('fence')], 2: three }, withHabit('clip'));
    const four = run(s, move(s, 'dishes', 2)).state;
    expect(four.cells[2]).toHaveLength(4);
    expect(apply(four, move(four, 'fence', 2)).refused).toBe('full');
  });
  it('Список дел: завтрашний приход известен заранее и сбывается', () => {
    const s = { ...at(2, {}, withHabit('list', { week: 7 })) };
    const tomorrow = arrivalsFor(s, 3);
    const next = run(s, { t: 'endDay' }, { t: 'startDay' }).state;
    expect(next.cells[3]!.map((p) => ({ code: p.code, power: p.power, sticker: p.sticker }))).toEqual(tomorrow);
  });
});

describe('еда', () => {
  it('Кофе: +3 ложки сейчас', () => { expect(eat('coffee', at(0)).state).toMatchObject({ spoons: 23, foods: [] }); });
  it('Энергетик: +5 сейчас, каждый отнимает 2 у следующей недели', () => {
    let s = eat('energy', at(0)).state;
    expect([s.spoons, s.debt]).toEqual([25, 2]);
    s = eat('energy', s).state;
    expect([s.spoons, s.debt]).toEqual([30, 4]);
    expect(nextWeek({ debt: 4 })).toMatchObject({ spoons: 16, debt: 0 });
  });
  it('Пельмень: –4 любому делу, на нуле дело исчезает', () => {
    const s = at(0, { 4: [prob('dentist', 9), prob('gym', 3)] });
    expect(powers(eat('pelmeni', s, find(s, 'dentist').id).state, 4)).toEqual([['dentist', 5], ['gym', 3]]);
    expect(powers(eat('pelmeni', s, find(s, 'gym').id).state, 4)).toEqual([['dentist', 9]]);
    expect(apply({ ...s, foods: ['pelmeni'] }, { t: 'food', slot: 0 }).refused).toBe('needTarget');
  });
  it('Ромашковый чай: +2 нерва, не выше максимума', () => {
    expect(eat('tea', at(0, {}, { nerves: 5 })).state.nerves).toBe(7);
    expect(eat('tea', at(0, {}, { nerves: 9 })).state.nerves).toBe(10);
    expect(apply(at(0, {}, { foods: ['tea'] }), { t: 'food', slot: 0 }).refused).toBe('useless');
  });
  it('Лед: дело не меняется и не стареет до конца недели, но встречается', () => {
    const s = at(0, { 6: [prob('dentist', 2)] });
    expect(powers(nights(eat('ice', s, find(s, 'dentist').id).state, 6).state, 6)).toEqual([['dentist', 2]]);
    const pair = at(0, { 6: [prob('dentist'), prob('mom')] });
    expect(nights(eat('ice', pair, find(pair, 'dentist').id).state, 1).state.cells[6]).toEqual([]);
  });
  it('Компот: другое дело тем месяца, сила и наклейка те же, возраст 0', () => {
    const s = at(0, { 3: [prob('dentist', 7, { age: 2, sticker: 'urgent' })] });
    const p = eat('kompot', s, s.cells[3]![0]!.id).state.cells[3]![0]!;
    expect(p.code).not.toBe('dentist');
    expect(p).toMatchObject({ power: 7, age: 0, sticker: 'urgent', parts: [p.code] });
  });
});

describe('магазин', () => {
  const shop = (more: Partial<State> = {}): State => ({ ...at(6), phase: 'shop', coupons: 20, shop: { habits: ['ladle', 'clip'], foods: ['tea', 'ice'], rerolls: 0 }, ...more });
  it('покупка снимает купоны и освобождает полку', () => {
    const s = run(shop(), { t: 'buy', offer: 0 }, { t: 'buy', offer: 3 }).state;
    expect(s).toMatchObject({ coupons: 5, habits: ['ladle'], foods: ['ice'], shop: { habits: [null, 'clip'], foods: ['tea', null] } });
    expect(apply(s, { t: 'buy', offer: 0 }).refused).toBe('noOffer');
  });
  it('если место занято, новая вещь заменяет выбранную', () => {
    const s = shop({ habits: ['early', 'brunch', 'thick', 'quiet', 'stash'], foods: ['coffee', 'coffee', 'tea'] });
    expect(apply(s, { t: 'buy', offer: 0 }).refused).toBe('needReplace');
    expect(run(s, { t: 'buy', offer: 0, replace: 2 }).state).toMatchObject({ habits: ['early', 'brunch', 'ladle', 'quiet', 'stash'], coupons: 8 });
    expect(run(s, { t: 'buy', offer: 2, replace: 0 }).state.foods).toEqual(['tea', 'coffee', 'tea']);
  });
  it('другие полки: 1 купон, две новые привычки и два разных блюда', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = run({ ...shop({ habits: ['early', 'brunch'] }), seed }, { t: 'reroll' }).state;
      expect(s.coupons).toBe(19);
      expect(new Set([...s.shop!.habits, ...s.shop!.foods]).size).toBe(4);
      expect(s.shop!.habits.some((h) => s.habits.includes(h!))).toBe(false);
    }
    expect(apply(shop({ coupons: 0 }), { t: 'reroll' }).refused).toBe('noCoupons');
  });
  it('цены как в плане', () => {
    expect(PRICES).toEqual({ ladle: 12, early: 11, brunch: 11, twomin: 9, thick: 8, quiet: 8, stash: 7, melt: 7, match: 6, perfect: 5, clip: 5, list: 4, coffee: 4, energy: 5, pelmeni: 5, tea: 5, ice: 3, kompot: 2, firework: 10 });
  });
  it('заход начинается одинаково с одним зерном', () => { expect(newRun(9)).toEqual(newRun(9)); });
});
