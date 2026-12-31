// Вторая половина захода: отпуск, пометки недели, усиленные привычки, фейерверк, итоги года.
import { describe, expect, it } from 'vitest';
import { HABITS, KINDS, KIND_LIST, PRICES, THEME_LIST, WEEKS, themesOf } from '../../src/core/content.ts';
import { biteOf, cellCap, hitsLeft, listDays, meetingsPerNight, priceOf, weekSpoons, yearPower } from '../../src/core/items.ts';
import { hitCost, marksOf, type Marks } from '../../src/core/marks.ts';
import { decemberRun } from '../../src/core/may.ts';
import { forecast, sundayForecast, tagOf } from '../../src/core/preview.ts';
import { ageOne, apply, arrivalsFor, hasLeft, newRun } from '../../src/core/rules.ts';
import { decodeRun, encodeRun, isState } from '../../src/core/save.ts';
import type { Food, Habit, KindCode, Problem, State, TopBoss } from '../../src/core/types.ts';
import { act, at, find, move, nights, powers, prob, run } from './helpers.ts';

const seeds = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
/** Зерно, у которого неделя помечена так, как нужно тесту. */
const seedWith = (week: number, ok: (m: Marks) => boolean): number => {
  const seed = seeds(5000).find((x) => ok(marksOf({ seed: x, week })));
  if (!seed) throw new Error('нет такого зерна');
  return seed;
};
const bossOf = (power: number, more: Partial<State> = {}): State =>
  ({ ...at(6, {}, more), phase: 'boss', boss: { power, max: power, coupons: 0, from: [{ id: 1, code: 'gym', power, parts: ['gym'] }] } });
const fight = (s: State): State => {
  while (!apply(s, { t: 'hitBoss' }).refused) s = run(s, { t: 'hitBoss' }).state;
  return run(s, { t: 'endSunday' }).state;
};

describe('отпуск и сентябрь', () => {
  const back = (seed: number): State => {
    const s = run({ ...bossOf(3, { week: 12, nerves: 4, coupons: 2, spoons: 5 }), seed, themes: newRun(seed).themes }, { t: 'hitBoss' }, { t: 'hitBoss' }, { t: 'hitBoss' }, { t: 'endSunday' });
    expect(s.events.map((e) => e.t)).toEqual(['bossHit', 'bossHit', 'bossHit', 'bossDown', 'coupons', 'vacation', 'coupons', 'nerves']);
    return s.state;
  };
  it('в понедельник 13-й недели на дверце четыре разных растущих дела сентября, силой 5, 4, 4 и 4', () => {
    for (const seed of seeds(200)) {
      const s = run(back(seed), { t: 'leaveShop' }).state;
      expect(s).toMatchObject({ week: 13, day: 0, phase: 'morning', nerves: 10, coupons: 15 });
      const pile = s.cells.slice(1, 5).map((c) => c[0]!);
      expect(s.cells.map((c) => c.length)).toEqual([0, 1, 1, 1, 1, 0, 0]);
      expect(pile.map((p) => [p.power, p.age, p.sticker])).toEqual([[5, 2, null], [4, 2, null], [4, 2, null], [4, 2, null]]);
      expect(new Set(pile.map((p) => p.code)).size).toBe(4);
      for (const p of pile) { expect(['plus1', 'plus2']).toContain(KINDS[p.code].nature); expect(themesOf(s.themes, 13)).toContain(KINDS[p.code].theme); }
      expect(isState(s)).toBe(true);
    }
  });
  it('у каждого осеннего месяца три темы, в сентябре есть та, которой весной не было', () => {
    for (const seed of seeds(60)) {
      const { themes } = newRun(seed), eighth = THEME_LIST.find((t) => !themes.includes(t))!, list = [...themes, eighth];
      expect([13, 17, 21, 25].map((w) => themesOf(themes, w))).toEqual([[7, 1, 3], [3, 0, 5], [5, 2, 7], [7, 4, 6]].map((m) => m.map((i) => list[i])));
    }
  });
  it('число, сила и наклейки осенних дел', () => {
    const all = (week: number) => seeds(700).map((seed) => [0, 1, 2, 3, 4, 5].flatMap((d) => arrivalsFor({ ...newRun(seed), week }, d))).flat();
    for (const [week, mean, strong] of [[13, 2.4, 0], [15, 3.1, 0.25], [20, 3.4, 0.5], [24, 3.5, 0.5], [28, 2.8, 0]] as const) {
      const list = all(week), part = (f: (a: (typeof list)[number]) => boolean): number => list.filter(f).length / list.length;
      expect(Math.abs(list.length / 4200 - mean), `дел в день, неделя ${week}`).toBeLessThan(0.05);
      expect(Math.abs(part((a) => a.power > KINDS[a.code].power) - strong), `сильнее, неделя ${week}`).toBeLessThan(0.02);
      expect(Math.abs(part((a) => a.sticker === 'urgent') - 0.2)).toBeLessThan(0.02);
      expect(Math.abs(part((a) => a.sticker === 'envelope') - 0.08)).toBeLessThan(0.02);
    }
  });
});

describe('пометки недели', () => {
  it('до октября пусто, дальше каждая в своих днях, мороз никогда не в больной день', () => {
    const seen = { clock: new Set<number>(), sick: new Set<number>(), frost: new Set<number>() };
    for (const seed of seeds(300)) for (let week = 1; week <= WEEKS; week++) {
      const m = marksOf({ seed, week });
      expect(marksOf({ seed, week })).toEqual(m);
      expect([m.clock !== null, m.sick !== null, m.frost !== null]).toEqual([week >= 17, week >= 21, week >= 25]);
      if (m.clock !== null) seen.clock.add(m.clock);
      if (m.sick !== null) seen.sick.add(m.sick);
      if (m.frost !== null) { seen.frost.add(m.frost); expect(m.frost).not.toBe(m.sick); }
    }
    expect([seen.clock, seen.sick, seen.frost].map((x) => [...x].sort())).toEqual([[1, 2, 3, 4], [1, 2, 3, 4, 5], [2, 3, 4, 5]]);
  });

  const long = (evening: number): Partial<State> => ({ week: 18, seed: seedWith(18, (m) => m.clock === evening) });
  it('длинная ночь равна двум обычным подряд, ушедшее на первом проходе второй раз не трогает', () => {
    for (const kind of KIND_LIST) for (const age of [0, 1, 2, 3]) {
      const p = prob(kind.code, kind.power, { age }), s = at(2, { 6: [p] }, long(2));
      const twice: Problem = { ...p };
      let gone = hasLeft(ageOne(twice, 2, s));
      if (!gone) gone = hasLeft(ageOne(twice, 2, s));
      const r = nights(s, 1), now = r.state.cells[6]![0];
      expect(now ? [now.power, now.age] : null, `${kind.code}, возраст ${age}`).toEqual(gone ? null : [twice.power, twice.age]);
      // Одно дело – не больше одного события с общим итогом.
      expect(r.events.filter((e) => 'id' in e).length).toBeLessThanOrEqual(1);
    }
    const mom = nights(at(2, { 6: [prob('mom', 2)] }, long(2)), 1);
    expect(mom.events).toMatchObject([{ t: 'grow', from: 2, to: 6 }]);
    // Бабушка дарит один нерв, а не два.
    expect(nights(at(2, { 6: [prob('granny', 2, { age: 1 })] }, { ...long(2), nerves: 5 }), 1).state.nerves).toBe(6);
  });
  it('встреча после длинной ночи одна, как всегда', () => {
    const s = nights(at(2, { 5: [prob('guests'), prob('clean'), prob('mom'), prob('dentist')] }, long(2)), 1);
    expect(s.events.filter((e) => e.t === 'meet')).toHaveLength(1);
  });
  it('«Тихая ночь» сильнее длинной', () => {
    for (const evening of [1, 3]) {
      const s = at(evening, { 6: [prob('dentist', 2), prob('urgent', 4, { age: 1 })] }, { ...long(evening), habits: ['quiet'] });
      expect(powers(nights(s, 1).state, 6)).toEqual([['dentist', 2], ['urgent', 4]]);
    }
  });

  it('простуда: удар стоит две ложки, половником тоже; перенос и пельмень как обычно', () => {
    const sick = { week: 22, seed: seedWith(22, (m) => m.sick === 3 && m.clock !== 3) };
    let s = at(3, { 3: [prob('gym', 5), prob('lift', 3)] }, { ...sick, spoons: 5, habits: ['ladle'], foods: ['pelmeni'] });
    expect(hitCost(s)).toBe(2);
    s = run(s, act('hit', s, 'gym')).state;
    expect([powers(s, 3)[0], s.spoons]).toEqual([['gym', 3], 3]);
    s = run(s, act('hit', s, 'gym')).state;
    expect([powers(s, 3)[0], s.spoons]).toEqual([['gym', 2], 1]);
    // Одной ложки мало, но это не «ложек нет».
    expect(apply(s, act('hit', s, 'gym')).refused).toBe('sick');
    expect(apply({ ...s, spoons: 0 }, act('hit', s, 'gym')).refused).toBe('noSpoons');
    expect(run(s, { t: 'food', slot: 0, id: find(s, 'gym').id }).state.spoons).toBe(1);
    expect(run(s, move(s, 'lift', 5)).state.spoons).toBe(1);
    expect([hitCost({ ...s, day: 2 }), hitCost({ ...s, day: 6 }), hitCost({ ...s, week: 12 })]).toEqual([1, 1, 1]);
  });

  describe('мороз', () => {
    const icy = (day: number, more: Partial<State> = {}): Partial<State> => ({ week: 26, seed: seedWith(26, (m) => m.frost === day && m.clock === 2), ...more });
    const mix = (): Problem[] => [prob('dentist', 2), prob('router', 3), prob('party', 3, { age: 1 })];
    it('в морозной клетке никто не меняется, пока день не настал; соседи живут как обычно', () => {
      for (const more of [{}, { habits: ['quiet', 'melt'] as Habit[] }, { habits: ['quiet', 'melt'] as Habit[], up: ['quiet', 'melt'] as Habit[] }]) {
        let s = at(0, { 4: mix(), 5: [prob('mom', 1)] }, icy(4, more));
        for (let i = 0; i < 4; i++) {
          expect(s.cells[4]!.map((p) => [p.power, p.age])).toEqual([[2, 0], [3, 0], [3, 1]]);
          expect(tagOf(s, s.cells[4]![0]!)).toEqual({ t: 'iced' });
          s = nights(s, 1).state;
        }
        expect(s.day).toBe(4);
        expect(powers(s, 4)).toEqual([['dentist', 2], ['router', 3], ['party', 3]]);
        expect(powers(s, 5)[0]![1]).toBeGreaterThan(1);
        expect(tagOf(s, s.cells[4]![0]!)).toEqual({ t: 'double' });
      }
    });
    it('лед мороза не ломает, встречи идут, конверт вскрывается', () => {
      const iced = nights(at(0, { 4: [prob('dentist', 2, { iced: true })] }, icy(4)), 3).state;
      expect(powers(iced, 4)).toEqual([['dentist', 2]]);
      expect(nights(at(0, { 4: [prob('mom'), prob('dentist')] }, icy(4)), 1).state.cells[4]).toEqual([]);
      const letter = nights(at(0, { 4: [prob('dentist', 2, { sticker: 'envelope' })] }, icy(4)), 1);
      expect([letter.state.cells[4]![0]!.sticker, letter.state.cells[4]![0]!.power]).toEqual([null, 2]);
    });
    it('прогноз для каждого дня считает заново: в морозной клетке сила прежняя, за ней – выросшая', () => {
      const s = at(1, { 1: [prob('dentist', 2)] }, icy(4));
      // Длинная ночь после среды: в четверг сила уже 16. В пятнице мороз, в субботу растет дальше.
      expect(forecast(s, find(s, 'dentist').id).map((d) => d.power)).toEqual([4, 16, 2, 64, 128]);
      for (const day of [2, 3, 4, 5, 6]) {
        const moved = run(s, move(s, 'dentist', day)).state;
        expect(powers(nights(moved, day - 1).state, day)[0]![1]).toBe(forecast(s, find(s, 'dentist').id)[day - 2]!.power);
      }
    });
  });
});

describe('усиленные привычки', () => {
  const strong = (h: Habit, more: Partial<State> = {}): Partial<State> => ({ habits: [h], up: [h], ...more });
  const nextWeek = (more: Partial<State>): State => run({ ...at(6), phase: 'shop', shop: { habits: [], foods: [], rerolls: 0 }, ...more }, { t: 'leaveShop' }).state;
  const sunday = (spoons: number, power: number, more: Partial<State>): State => run(at(6, { 6: [prob('gym', power)] }, { phase: 'morning', spoons, ...more }), { t: 'startDay' }).state;

  /** По проверке на каждую: число из таблицы 2.3 и рядом то, что было без усиления. */
  const CHECKS: Record<Habit, () => void> = {
    ladle: () => {
      let s = at(0, { 0: [prob('gym', 6)] }, strong('ladle'));
      s = run(s, act('hit', s, 'gym')).state;
      s = run(s, act('hit', s, 'gym')).state;
      expect([powers(s, 0), s.spoons]).toEqual([[['gym', 2]], 18]);
    },
    early: () => { expect([nextWeek({ habits: ['early'] }).spoons, nextWeek(strong('early')).spoons]).toEqual([23, 25]); },
    brunch: () => { expect([sunday(4, 20, { habits: ['brunch'] }).extraHits, sunday(4, 20, strong('brunch')).extraHits, sundayForecast(at(1, {}, strong('brunch', { spoons: 5 }))).hits]).toEqual([3, 5, 10]); },
    twomin: () => {
      const cells = () => ({ 3: [prob('dishes', 1), prob('gym', 3)], 5: [prob('mail', 1), prob('lift', 3)], 6: [prob('hello', 1)] });
      const left = (more: Partial<State>): number => run(at(3, cells(), { phase: 'morning', week: 5, ...more }), { t: 'startDay' }).state.cells.flat().filter((p) => p.power === 1).length;
      expect([left({ habits: ['twomin'] }), left(strong('twomin'))]).toEqual([2, 0]);
    },
    thick: () => { expect([1, 4, 6, 40].map((n) => biteOf(at(6, {}, strong('thick')), n))).toEqual([0, 0, 2, 5]); },
    quiet: () => {
      const grown = (day: number, more: Partial<State>): number => nights(at(day, { 6: [prob('mom', 1)] }, more), 1).state.cells[6]![0]!.power;
      expect([1, 3, 5, 4].map((d) => grown(d, strong('quiet')))).toEqual([1, 1, 1, 3]);
      expect(grown(5, { habits: ['quiet'] })).toBe(3);
    },
    stash: () => { expect([fight(sunday(12, 3, { habits: ['stash'] })).carry, fight(sunday(12, 3, strong('stash'))).carry, fight(sunday(8, 3, strong('stash'))).carry]).toEqual([4, 8, 5]); },
    melt: () => {
      const s = nights(at(0, { 5: [prob('cold', 5), prob('urgent'), prob('granny')], 6: [prob('debtor')] }, strong('melt', { nerves: 5 })), 1).state;
      expect([powers(s, 5), s.nerves, powers(s, 6), s.coupons]).toEqual([[['cold', 2]], 6, [], 3]);
      expect(tagOf(s, prob('cold', 3))).toEqual({ t: 'minus', n: 3 });
    },
    match: () => {
      const cell = () => [prob('guests'), prob('clean'), prob('mom'), prob('dentist'), prob('leak'), prob('plumber')];
      expect(meetingsPerNight(at(0, {}, strong('match')))).toBe(3);
      expect([nights(at(0, { 6: cell() }, { habits: ['match'] }), 1), nights(at(0, { 6: cell() }, strong('match')), 1)].map((r) => r.events.filter((e) => e.t === 'meet').length)).toEqual([2, 3]);
    },
    perfect: () => { expect([fight(sunday(8, 8, { habits: ['perfect'] })).coupons, fight(sunday(8, 8, strong('perfect'))).coupons, fight(sunday(9, 8, strong('perfect'))).coupons]).toEqual([16, 24, 8]); },
    clip: () => {
      expect([cellCap(at(0, {}, { habits: ['clip'] })), cellCap(at(0, {}, strong('clip')))]).toEqual([4, 5]);
      const s = at(0, { 0: [prob('dishes'), prob('fence')], 2: [prob('lift'), prob('call'), prob('gym'), prob('drill')] }, strong('clip'));
      const five = run(s, move(s, 'dishes', 2)).state;
      expect(apply(five, move(five, 'fence', 2)).refused).toBe('full');
    },
    list: () => { expect([listDays(at(0)), listDays(at(0, {}, { habits: ['list'] })), listDays(at(0, {}, strong('list')))]).toEqual([0, 1, 2]); },
  };
  for (const h of HABITS) it(`${h}: действие и цена`, () => {
    CHECKS[h]();
    const s: State = { ...at(6, {}, { week: 14, coupons: 40, habits: [h] }), phase: 'shop', shop: { habits: [h, null], foods: [null, null], rerolls: 0 } };
    expect(priceOf(s, h)).toBe(Math.ceil(PRICES[h] * 1.5));
    const r = run(s, { t: 'buy', offer: 0 });
    expect(r.state).toMatchObject({ habits: [h], up: [h], coupons: 40 - Math.ceil(PRICES[h] * 1.5), shop: { habits: [null, null] } });
    expect(r.events.at(-1)).toEqual({ t: 'bought', offer: 0, item: h, replaced: null, up: true });
    expect(apply({ ...s, coupons: priceOf(s, h) - 1 }, { t: 'buy', offer: 0 }).refused).toBe('noCoupons');
  });
  it('усиление не занимает места, замена усиленной привычки его снимает', () => {
    const habits: Habit[] = ['ladle', 'early', 'thick', 'quiet', 'stash'];
    let s: State = { ...at(6, {}, { week: 14, coupons: 60, habits, up: ['early'] }), phase: 'shop', shop: { habits: ['ladle', 'brunch'], foods: [null, null], rerolls: 0 } };
    s = run(s, { t: 'buy', offer: 0 }).state;
    expect([s.habits, s.up]).toEqual([habits, ['early', 'ladle']]);
    expect(apply(s, { t: 'buy', offer: 1 }).refused).toBe('needReplace');
    s = run(s, { t: 'buy', offer: 1, replace: 1 }).state;
    expect([s.habits, s.up]).toEqual([['ladle', 'brunch', 'thick', 'quiet', 'stash'], ['ladle']]);
    expect(weekSpoons(s)).toBe(20);
  });
  it('с магазина 12-й недели слева своя привычка, справа новая; до него – как раньше', () => {
    for (const seed of seeds(80)) {
      const shop = (week: number, more: Partial<State>): State => fight({ ...bossOf(1, { week, spoons: 5, ...more }), seed });
      const mine: Habit[] = ['ladle', 'early', 'clip'];
      for (const week of [12, 15, 23, 27]) {
        const [left, right] = shop(week, { habits: mine, up: ['early'] }).shop!.habits;
        expect(['ladle', 'clip']).toContain(left);
        expect(mine).not.toContain(right);
      }
      expect(shop(11, { habits: mine }).shop!.habits.some((h) => mine.includes(h!))).toBe(false);
      // Усиливать нечего – и слева новая.
      const all = shop(14, { habits: mine, up: mine }).shop!.habits;
      expect(new Set(all).size).toBe(2);
      expect(all.some((h) => mine.includes(h!))).toBe(false);
      expect(shop(12, {}).shop!.habits).toHaveLength(2);
      const again = run({ ...shop(14, { habits: mine }), coupons: 5 }, { t: 'reroll' }).state.shop!.habits;
      expect([mine.includes(again[0]!), mine.includes(again[1]!)]).toEqual([true, false]);
    }
  });
});

describe('фейерверк', () => {
  const foods: Food[] = ['firework'];
  it('в будни и без босса – отказ со своей причиной', () => {
    expect(apply(at(2, { 2: [prob('gym', 9)] }, { foods }), { t: 'food', slot: 0 }).refused).toBe('sundayOnly');
    expect(apply({ ...at(6, {}, { foods }), phase: 'boss', boss: null }, { t: 'food', slot: 0 }).refused).toBe('noBoss');
    const down = run(bossOf(1, { foods, spoons: 3 }), { t: 'hitBoss' }).state;
    expect(apply(down, { t: 'food', slot: 0 }).refused).toBe('noBoss');
  });
  it('–10 силы, купонов не прибавил; добил босса – бой кончился', () => {
    const r = run(bossOf(24, { foods, spoons: 3, coupons: 7 }), { t: 'food', slot: 0 });
    expect(r.state).toMatchObject({ coupons: 7, spoons: 3, foods: [], boss: { power: 14, max: 24, coupons: 0 } });
    expect(r.events).toEqual([{ t: 'food', food: 'firework' }, { t: 'firework', from: 24, to: 14 }]);
    const end = run(bossOf(8, { foods, spoons: 3, coupons: 7 }), { t: 'food', slot: 0 });
    expect(end.events.at(-1)).toEqual({ t: 'bossDown', power: 8, exact: false });
    expect(apply(end.state, { t: 'hitBoss' }).refused).toBe('fight');
    expect(run(end.state, { t: 'endSunday' }).state).toMatchObject({ phase: 'shop', coupons: 7, nerves: 10 });
    // Даже без единой ложки: удар делает не она.
    expect(run(bossOf(8, { foods, spoons: 0 }), { t: 'food', slot: 0 }).state.boss!.power).toBe(0);
  });
  it('лежит на первой полке еды в магазинах 24–27-й недель и больше нигде', () => {
    for (const seed of seeds(60)) for (let week = 1; week < WEEKS; week++) {
      const s = run({ ...fight({ ...bossOf(1, { week, spoons: 5 }), seed }), coupons: 3 }).state;
      for (const shop of [s.shop!, run(s, { t: 'reroll' }).state.shop!]) {
        expect(shop.foods[0] === 'firework').toBe(week >= 24);
        expect(shop.foods[1]).not.toBe('firework');
        expect(new Set(shop.foods).size).toBe(2);
      }
    }
  });
});

describe('итоги года', () => {
  const boss = (power: number, code: KindCode, week: number, top?: TopBoss[]): State => fight({
    ...bossOf(power, { week, spoons: 60 }), boss: { power, max: power, coupons: 0, from: [{ id: 1, code, power, parts: [code] }] },
    stats: { ...newRun(1).stats, ...(top ? { top, best: top[0]! } : {}) },
  });
  it('stats.top хранит трех самых больших побежденных, при равных раньше тот, что раньше', () => {
    let top: TopBoss[] | undefined;
    for (const [power, code, week] of [[9, 'gym', 2], [20, 'mom', 5], [12, 'tax', 7], [20, 'lift', 9], [8, 'leak', 10], [15, 'uncle', 14]] as const) top = boss(power, code, week, top).stats.top;
    expect(top).toEqual([{ power: 20, week: 5, codes: ['mom'] }, { power: 20, week: 9, codes: ['lift'] }, { power: 15, week: 14, codes: ['uncle'] }]);
    // Непобежденный не в счет.
    expect(fight(bossOf(30, { spoons: 5 })).stats.top).toBeUndefined();
  });
  const last = (more: Partial<State> = {}, cells: Partial<Record<number, Problem[]>> = {}): State =>
    ({ ...decemberRun(), week: 28, day: 6, phase: 'morning', cells: [0, 1, 2, 3, 4, 5, 6].map((d) => cells[d] ?? []), ...more });
  it('в последнее воскресенье трое возвращаются половиной силы, с округлением', () => {
    expect(yearPower(last())).toBe(30);
    const r = run(last({}, { 6: [prob('gym', 3)] }), { t: 'startDay' });
    expect(r.state.boss).toMatchObject({ power: 33, max: 33 });
    expect(r.state.boss!.from.map((p) => [p.code, p.power, p.parts])).toEqual([
      ['tax', 11, ['tax', 'mom', 'report']], ['dentist', 10, ['dentist', 'guests', 'lift']], ['uncle', 9, ['uncle', 'gym', 'mail']], ['gym', 3, ['gym']],
    ]);
    expect(new Set(r.state.boss!.from.map((p) => p.id)).size).toBe(4);
    expect(r.events.map((e) => e.t)).toEqual(['year', 'boss']);
    // Воскресенье пустое – они все равно приходят. Неделей раньше – нет.
    expect(run(last(), { t: 'startDay' }).state.boss!.power).toBe(30);
    expect(run(last({ week: 27 }), { t: 'startDay' }).state.boss).toBeNull();
  });
  it('прогноз последней недели их уже считает, раньше – нет', () => {
    const s = { ...last({ day: 2, phase: 'day' }, { 6: [prob('gym', 3)] }) };
    expect(sundayForecast(s).power).toBe(33);
    expect(sundayForecast({ ...s, week: 27 }).power).toBe(3);
  });
  it('не добил, но нервы остались – Новый год наступил; кончились – нет', () => {
    expect(fight(run(last({ spoons: 2, nerves: 6 }), { t: 'startDay' }).state)).toMatchObject({ phase: 'won', nerves: 1, shop: null });
    expect(fight(run(last({ spoons: 2, nerves: 5 }), { t: 'startDay' }).state).phase).toBe('lost');
    expect(fight(run(last({ spoons: 40 }), { t: 'startDay' }).state)).toMatchObject({ phase: 'won', nerves: 10, stats: { weeks: 25 } });
  });
  it('никого за год не победил и воскресенье пустое – выходной и победа', () => {
    const s = run(last({ stats: newRun(1).stats }), { t: 'startDay' }).state;
    expect(s.boss).toBeNull();
    expect(run(s, { t: 'endSunday' }).state.phase).toBe('won');
  });
});

describe('сохранение второй половины', () => {
  const back = (s: State): State | null => decodeRun(encodeRun({ state: s, checkpoint: s }))?.state ?? null;
  it('недели до 28, усиления только из своих привычек, тройка боссов целая', () => {
    const s = decemberRun();
    expect(back(s)).toEqual(s);
    expect(back({ ...s, week: 28 })).toEqual({ ...s, week: 28 });
    for (const bad of [{ week: 29 }, { up: ['stash'] }, { up: ['early', 'early'] }, { up: ['coffee'] }, { up: 'early' }]) expect(back({ ...s, ...bad } as State), JSON.stringify(bad)).toBeNull();
    for (const top of [[{ power: 0, week: 1, codes: ['gym'] }], [{ power: 5, week: 1, codes: [] }], [{ power: 5, week: 1, codes: ['нет'] }], [1, 2, 3, 4].map(() => s.stats.top![0]), {}]) {
      expect(back({ ...s, stats: { ...s.stats, top } } as State), JSON.stringify(top)).toBeNull();
    }
  });
  it('старое, без up и top, читается; самый большой босс из него попадает в итоги года', () => {
    const old = { ...newRun(9), week: 11, stats: { ...newRun(9).stats, best: { power: 14, week: 6, codes: ['mom' as const] } } };
    const text = encodeRun({ state: old, checkpoint: old });
    expect(text).not.toMatch(/"up"|"top"/);
    expect(decodeRun(text)!.state).toEqual(old);
    expect(yearPower(old)).toBe(7);
    expect(fight({ ...bossOf(4, { week: 11, spoons: 9 }), stats: old.stats }).stats.top).toEqual([{ power: 14, week: 6, codes: ['mom'] }, { power: 4, week: 11, codes: ['gym'] }]);
  });
  it('понедельник 25-й недели по ссылке', () => {
    const s = decemberRun();
    expect(s).toMatchObject({ seed: 16, week: 25, day: 0, phase: 'morning', nerves: 10, coupons: 24, spoons: 25, weekSpoons: 25, foods: ['coffee', 'pelmeni', 'firework'] });
    expect([isState(s), yearPower(s), hitsLeft(s), run(s, { t: 'startDay' }).state.phase]).toEqual([true, 30, 25, 'day']);
  });
});
