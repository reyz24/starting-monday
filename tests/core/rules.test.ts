import { describe, expect, it } from 'vitest';
import { KIND_LIST, MEETING_LIST } from '../../src/core/content.ts';
import { bossName, joinName, problemName } from '../../src/core/names.ts';
import { forecast, tagOf } from '../../src/core/preview.ts';
import { apply, arrivalsFor, newRun } from '../../src/core/rules.ts';
import type { KindCode } from '../../src/core/types.ts';
import { act, at, find, move, nights, powers, prob, run } from './helpers.ts';

describe('контент', () => {
  it('40 дел, 76 встреч без повторов', () => {
    expect(KIND_LIST).toHaveLength(40);
    expect(MEETING_LIST).toHaveLength(76);
    expect(new Set(MEETING_LIST.map((m) => [m.first, m.second].sort().join())).size).toBe(76);
    expect(KIND_LIST.filter((k) => k.forms === 3)).toHaveLength(27);
  });
});

describe('рост за ночь', () => {
  const grow = (code: KindCode, power: number): (number | undefined)[] => {
    let s = at(0, { 6: [prob(code, power)] });
    return [1, 2, 3].map(() => { s = nights(s, 1).state; return s.cells[6]![0]?.power; });
  };
  it('растет по характеру', () => {
    expect(grow('dishes', 1)).toEqual([2, 3, 4]);
    expect(grow('mom', 1)).toEqual([3, 5, 7]);
    expect(grow('dentist', 2)).toEqual([4, 8, 16]);
    expect(grow('gym', 3)).toEqual([3, 3, 3]);
  });
  it('тает, проходит само, взрывается', () => {
    expect(grow('cold', 3)).toEqual([2, 1, undefined]);
    expect(grow('urgent', 4)).toEqual([4, undefined, undefined]);
    expect(grow('deadline', 1)).toEqual([1, 1, 6]);
    expect(nights(at(0, { 6: [prob('deadline', 1)] }), 4).state.cells[6]![0]!.power).toBe(6);
  });
  it('Должник на 3-ю ночь уходит и дает 3 купона', () => {
    const two = nights(at(0, { 6: [prob('debtor')] }), 2).state;
    expect([powers(two, 6), two.coupons]).toEqual([[['debtor', 2]], 0]);
    const three = nights(two, 1).state;
    expect([powers(three, 6), three.coupons]).toEqual([[], 3]);
  });
  it('Бабушка на 2-ю ночь уходит и дает нерв, но не выше максимума', () => {
    expect(nights(at(0, { 6: [prob('granny')] }, { nerves: 7 }), 1).state.cells[6]).toHaveLength(1);
    const s = nights(at(0, { 6: [prob('granny')] }, { nerves: 7 }), 2).state;
    expect([s.cells[6], s.nerves]).toEqual([[], 8]);
    expect(nights(at(0, { 6: [prob('granny')] }), 2).state.nerves).toBe(10);
  });
  it('Стоматолог 2 с понедельника на воскресенье – 128', () => {
    let s = at(0, { 0: [prob('dentist')] });
    s = run(s, move(s, 'dentist', 6)).state;
    expect(forecast(s, find(s, 'dentist').id).map((d) => d.power)).toEqual([4, 8, 16, 32, 64, 128]);
    expect(powers(nights(s, 6).state, 6)).toEqual([['dentist', 128]]);
  });
});

describe('встречи', () => {
  it('Мама и Стоматолог в среде уходят, встреча идет после роста', () => {
    const { state, events } = nights(at(1, { 2: [prob('mom', 1), prob('dentist', 4)] }), 1);
    expect(state.cells[2]).toEqual([]);
    expect(events.map((e) => e.t)).toEqual(['grow', 'grow', 'meet']);
    expect(events[2]).toMatchObject({ outcome: 'C', key: 'mom+dentist', isNew: true, first: { power: 3 }, second: { power: 8 } });
    expect(state.journal).toEqual(['mom+dentist']);
  });
  it('за ночь в клетке одна встреча', () => {
    const { state, events } = nights(at(0, { 3: [prob('guests'), prob('clean'), prob('dishes')] }), 1);
    expect(powers(state, 3)).toEqual([['dishes', 2]]);
    expect(events.filter((e) => e.t === 'meet')).toHaveLength(1);
  });
  it('Лифт и Перфоратор склеиваются и не растут', () => {
    let s = nights(at(0, { 4: [prob('lift'), prob('drill')] }), 1).state;
    expect(powers(s, 4)).toEqual([['lift', 6]]);
    expect(problemName(s.cells[4]![0]!, 'ru')).toBe('Лифтоперфоратор');
    expect(problemName(s.cells[4]![0]!, 'en')).toBe('Elevadrill');
    s = nights(s, 1).state;
    expect(powers(s, 4)).toEqual([['lift', 6]]);
  });
  it('порядок в клетке не меняет, кто первый', () => {
    const s = nights(at(0, { 4: [prob('drill'), prob('lift')] }), 1).state;
    expect(s.cells[4]![0]).toMatchObject({ code: 'lift', power: 6, parts: ['lift', 'drill'] });
  });
  it('Дядя съел Юбилей', () => {
    expect(powers(nights(at(0, { 4: [prob('uncle'), prob('jubilee')] }), 1).state, 4)).toEqual([['uncle', 5]]);
  });
  it('исход G дает 3 купона', () => {
    const s = nights(at(0, { 4: [prob('gym'), prob('diet')] }), 1).state;
    expect([s.cells[4], s.coupons]).toEqual([[], 3]);
  });
});

describe('перенос', () => {
  const full = [prob('lift'), prob('call'), prob('gym')];
  it('четвертое дело не ложится в будень, но ложится в воскресенье', () => {
    const s = at(0, { 0: [prob('dishes')], 1: full, 5: full, 6: full });
    expect(apply(s, move(s, 'dishes', 1)).refused).toBe('full');
    expect(apply(s, move(s, 'dishes', 5)).refused).toBe('full');
    expect(powers(run(s, move(s, 'dishes', 6)).state, 6).at(-1)).toEqual(['dishes', 1]);
  });
  it('перенос бесплатный, перенесенное сегодня можно взять снова', () => {
    let s = at(0, { 0: [prob('dishes')] });
    s = run(s, move(s, 'dishes', 3), move(s, 'dishes', 5), move(s, 'dishes', 0)).state;
    expect([powers(s, 0), s.spoons, s.stats.postponed]).toEqual([[['dishes', 1]], 20, 0]);
  });
  it('перенесенное вчера в будущий день трогать нельзя', () => {
    let s = at(0, { 0: [prob('dishes')] });
    s = nights(run(s, move(s, 'dishes', 3)).state, 1).state;
    expect(apply(s, move(s, 'dishes', 4)).refused).toBe('notToday');
    expect(apply(s, act('hit', s, 'dishes')).refused).toBe('notToday');
  });
  it('назад во времени нельзя', () => {
    const s = at(2, { 2: [prob('dishes')] });
    expect(apply(s, move(s, 'dishes', 1)).refused).toBe('badDay');
  });
});

describe('день', () => {
  it('удар снимает силу и ложку, на нуле дело сделано', () => {
    const s = at(0, { 0: [prob('gym', 2)] });
    const one = run(s, act('hit', s, 'gym')).state;
    expect([powers(one, 0), one.spoons]).toEqual([[['gym', 1]], 19]);
    const two = run(one, act('hit', one, 'gym'));
    expect([two.state.cells[0], two.state.spoons, two.events.map((e) => e.t)]).toEqual([[], 18, ['hit', 'done']]);
  });
  it('без ложек удара нет', () => {
    const s = at(0, { 0: [prob('gym')] }, { spoons: 0 });
    expect(apply(s, act('hit', s, 'gym')).refused).toBe('noSpoons');
  });
  it('не заканчивается, пока клетка не пуста; отказ не меняет состояние', () => {
    const s = at(0, { 0: [prob('gym')] });
    const r = apply(s, { t: 'endDay' });
    expect(r.refused).toBe('notEmpty');
    expect(r.state).toBe(s);
    expect(run(at(0), { t: 'endDay' }).state).toMatchObject({ day: 1, phase: 'morning' });
  });
  it('приход дел зависит только от зерна, недели и дня', () => {
    const s = { ...newRun(77), week: 6 };
    const used = { ...s, spoons: 3, coupons: 9, mixes: 4, nerves: 2 };
    for (let d = 0; d < 6; d++) expect(arrivalsFor(used, d)).toEqual(arrivalsFor(s, d));
  });
  it('число дел в день в среднем 2,4 на 6-й неделе', () => {
    let n = 0;
    for (let seed = 0; seed < 1000; seed++) for (let d = 0; d < 6; d++) n += arrivalsFor({ ...newRun(seed), week: 6 }, d).length;
    expect(n / 6000).toBeGreaterThan(2.35);
    expect(n / 6000).toBeLessThan(2.45);
  });
});

describe('воскресенье', () => {
  const sunday = (spoons: number, power: number | null, more = {}) =>
    run(at(6, power === null ? {} : { 6: [prob('gym', power)] }, { phase: 'morning', spoons, ...more }), { t: 'startDay' }).state;
  const fight = (s: ReturnType<typeof sunday>) => {
    while (!apply(s, { t: 'hitBoss' }).refused) s = run(s, { t: 'hitBoss' }).state;
    return run(s, { t: 'endSunday' }).state;
  };
  it('12 ложек и босс 12: 12 купонов', () => {
    expect(fight(sunday(12, 12))).toMatchObject({ coupons: 12, nerves: 10, spoons: 0, phase: 'shop' });
  });
  it('12 ложек и босс 15: 6 купонов и –3 нерва', () => {
    expect(fight(sunday(12, 15))).toMatchObject({ coupons: 6, nerves: 7, phase: 'shop' });
  });
  it('7 ложек и босс 8: половина купонов вниз', () => {
    expect(fight(sunday(7, 8))).toMatchObject({ coupons: 3, nerves: 9 });
  });
  it('0 ложек и босс 40: –5 нервов', () => {
    expect(fight(sunday(0, 40))).toMatchObject({ coupons: 0, nerves: 5 });
  });
  it('пустое воскресенье: +2 нерва, не выше максимума, купонов нет', () => {
    expect(sunday(5, null, { nerves: 6 })).toMatchObject({ nerves: 8, boss: null });
    expect(fight(sunday(5, null, { nerves: 9 }))).toMatchObject({ nerves: 10, coupons: 0, phase: 'shop' });
  });
  it('бой нельзя бросить, пока есть удары', () => {
    expect(apply(sunday(3, 5), { t: 'endSunday' }).refused).toBe('fight');
  });
  it('нервы кончились – поражение', () => {
    expect(fight(sunday(0, 40, { nerves: 5 }))).toMatchObject({ nerves: 0, phase: 'lost' });
  });
  it('28-е воскресенье пережито – победа, магазина нет', () => {
    expect(fight(sunday(3, 3, { week: 28 }))).toMatchObject({ phase: 'won', shop: null });
  });
  it('12-е ведет в магазин: нервы полные, +10 купонов отпускных', () => {
    const s = fight(sunday(3, 5, { week: 12, nerves: 6, coupons: 1 }));
    expect(s).toMatchObject({ phase: 'shop', nerves: 10, coupons: 12 });
    expect(s.shop!.habits).toHaveLength(2);
    expect(fight(sunday(0, 40, { week: 12, nerves: 5 })).phase).toBe('lost');
  });
});

describe('имена', () => {
  const part = (code: KindCode, power: number) => ({ id: 0, code, power, parts: [code] });
  it('собираются из частей', () => {
    expect(bossName([part('tax', 9), part('dentist', 5), part('guests', 3)], 'ru')).toBe('Налогостоматогости');
    expect(bossName([part('tax', 9), part('dentist', 5), part('guests', 3)], 'en')).toBe('Taxdentguests');
    expect(joinName(['dishes'], 'ru')).toBe('Суперпосуда');
    expect(joinName(['dishes'], 'en')).toBe('Superdishes');
    expect(joinName(['mom', 'lift'], 'ru')).toBe('Мамолифт');
  });
  it('одинаковые дела считаются одним', () => {
    expect(bossName([part('mom', 9), part('mom', 5), part('lift', 3)], 'ru')).toBe('Мамолифт');
  });
});

describe('подсказки', () => {
  it('знакомство видно знаком вопроса, открытое – исходом', () => {
    const s = at(1, { 1: [prob('dentist', 4)], 2: [prob('mom', 1)] });
    const wed = (x: typeof s) => forecast(x, find(x, 'dentist').id)[0]!;
    expect(wed(s)).toMatchObject({ day: 2, allowed: true, power: 8, pair: 'unknown' });
    expect(wed({ ...s, journal: ['mom+dentist'] })).toMatchObject({ pair: 'C' });
  });
  it('исчезнувшее к утру дело показывает 0, бирка считает ночи', () => {
    const s = at(2, { 2: [prob('urgent')] });
    expect(forecast(s, find(s, 'urgent').id).map((d) => d.power)).toEqual([4, 0, 0, 0]);
    expect(tagOf(s, prob('urgent'))).toEqual({ t: 'leaves', nights: 2 });
    expect(tagOf(s, prob('deadline', 1, { age: 1 }))).toEqual({ t: 'boom', nights: 2 });
    expect(tagOf(s, prob('debtor', 2, { age: 2 }))).toEqual({ t: 'gift', nights: 1 });
  });
});
