import { describe, expect, it } from 'vitest';
import { FRIDGES, themesOf } from '../../src/core/content.ts';
import { apply, arrivalsFor, isMonthStart, newRun, retryMonth } from '../../src/core/rules.ts';
import { mayRun } from '../../src/core/may.ts';
import { decodeMeta, decodeRun, encodeMeta, encodeRun, newMeta, safeStore } from '../../src/core/save.ts';
import type { State } from '../../src/core/types.ts';
import { at, find, move, nights, prob, run } from './helpers.ts';

describe('СРОЧНО', () => {
  const urgent = () => prob('gym', 3, { sticker: 'urgent' });
  const full = () => [prob('lift'), prob('call'), prob('fence')];
  it('ложится только на завтра, даже в полную клетку', () => {
    const s = at(1, { 1: [urgent()], 2: full() });
    expect([3, 4, 5, 6].map((d) => apply(s, move(s, 'gym', d)).refused)).toEqual(['urgent', 'urgent', 'urgent', 'urgent']);
    expect(run(s, move(s, 'gym', 2)).state.cells[2]).toHaveLength(4);
  });
  it('из субботы идет в воскресенье', () => {
    const s = at(5, { 5: [urgent()] });
    expect(run(s, move(s, 'gym', 6)).state.cells[6]).toHaveLength(1);
  });
});

describe('КОНВЕРТ', () => {
  it('раскрывается от удара', () => {
    const s = at(0, { 0: [prob('gym', 4, { sticker: 'envelope' })] });
    const r = run(s, { t: 'hit', id: find(s, 'gym').id });
    expect(r.state.cells[0]![0]).toMatchObject({ sticker: null, power: 3 });
    expect(r.events.map((e) => e.t)).toEqual(['hit', 'reveal']);
  });
  it('раскрывается от ночи', () => {
    const r = nights(at(0, { 3: [prob('gym', 4, { sticker: 'envelope' })] }), 1);
    expect(r.state.cells[3]![0]).toMatchObject({ sticker: null, power: 4 });
    expect(r.events.map((e) => e.t)).toEqual(['reveal']);
  });
});

describe('месяцы', () => {
  it('темы месяцев пересекаются по одной', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { themes } = newRun(seed);
      const [a, b, c] = [themesOf(themes, 1), themesOf(themes, 5), themesOf(themes, 12)];
      expect([a.length, b.length, c.length]).toEqual([3, 3, 3]);
      expect(a.filter((t) => b.includes(t))).toHaveLength(1);
      expect(b.filter((t) => c.includes(t))).toHaveLength(1);
      expect(a.filter((t) => c.includes(t))).toHaveLength(0);
    }
  });
  it('наклейки: март – нет, апрель – 20 %, май – 25 % и 15 % из остальных', () => {
    const share = (week: number): number[] => {
      const all = Array.from({ length: 700 }, (_, seed) => [0, 1, 2, 3, 4, 5].flatMap((d) => arrivalsFor({ ...newRun(seed), week }, d))).flat();
      return ['urgent', 'envelope'].map((k) => all.filter((a) => a.sticker === k).length / all.length);
    };
    expect(share(3)).toEqual([0, 0]);
    const april = share(6), may = share(10);
    expect(april[0]).toBeGreaterThan(0.18); expect(april[0]).toBeLessThan(0.22); expect(april[1]).toBe(0);
    expect(may[0]).toBeGreaterThan(0.23); expect(may[0]).toBeLessThan(0.27);
    expect(may[1]).toBeGreaterThan(0.095); expect(may[1]).toBeLessThan(0.13);
  });
  it('после 4-й и 8-й недели +3 нерва', () => {
    const next = (week: number): State => run({ ...at(6, {}, { nerves: 5, week }), phase: 'shop', shop: { habits: [], foods: [], rerolls: 0 } }, { t: 'leaveShop' }).state;
    expect([3, 4, 8, 9].map((w) => next(w).nerves)).toEqual([5, 8, 8, 5]);
    expect([isMonthStart(next(4)), isMonthStart(next(3))]).toEqual([true, false]);
  });
  it('чекпойнт: месяц заново с нервами не меньше 6, журнал не забывается', () => {
    const start = { ...newRun(4), week: 5, nerves: 2, journal: ['a'] };
    expect(retryMonth(start, ['b'])).toMatchObject({ week: 5, nerves: 6, journal: ['a', 'b'] });
    expect(retryMonth({ ...start, nerves: 9 }, []).nerves).toBe(9);
  });
  it('второе дыхание: повторы дают +2, +4, +6 и не больше 20, сразу и во все следующие недели', () => {
    const first = newRun(4);
    expect('boost' in first).toBe(false);
    let s: State = { ...first, week: 5, habits: ['early'], spoons: 25, weekSpoons: 25 };
    const seen: number[][] = [];
    for (let i = 0; i < 12; i++) { s = retryMonth(s, []); seen.push([s.boost!, s.spoons, s.weekSpoons]); }
    // 25 – это 20 и 3 за ранний подъем и 2 из заначки: повтор прибавляет только свое.
    expect(seen.slice(0, 3)).toEqual([[2, 27, 27], [4, 29, 29], [6, 31, 31]]);
    expect(seen.slice(8)).toEqual([[18, 43, 43], [20, 45, 45], [20, 45, 45], [20, 45, 45]]);
    // Прибавка живет до конца захода, в том числе в следующем месяце и в его повторе.
    const shop = (week: number, boost?: number): State => run({ ...at(6, {}, { week, ...(boost ? { boost } : {}) }), phase: 'shop', shop: { habits: [], foods: [], rerolls: 0 } }, { t: 'leaveShop' }).state;
    expect([shop(6).spoons, shop(6, 4).spoons, shop(8, 4).weekSpoons]).toEqual([20, 24, 24]);
    expect(retryMonth(shop(8, 4), [])).toMatchObject({ week: 9, boost: 6, spoons: 26, weekSpoons: 26 });
    // Дела те же: зерно не меняется, исходный чекпойнт цел.
    expect(retryMonth(first, []).seed).toBe(first.seed);
    expect(first.spoons).toBe(20);
  });
  it('второе дыхание в показе мая', () => {
    expect(retryMonth(mayRun(), [])).toMatchObject({ week: 9, boost: 2, spoons: 25, weekSpoons: 25 });
  });
});

describe('холодильники', () => {
  it('Студент: вилки не тратятся в будни, в бою уходят раньше ложек', () => {
    let s = at(0, { 0: [prob('gym', 2)] }, {}, 'student');
    expect([s.spoons, s.forks]).toEqual([11, 8]);
    s = run(s, { t: 'hit', id: find(s, 'gym').id }).state;
    expect([s.spoons, s.forks]).toEqual([10, 8]);
    s = run(at(6, { 6: [prob('gym', 10)] }, { phase: 'morning', spoons: 5 }, 'student'), { t: 'startDay' }).state;
    for (let i = 0; i < 8; i++) s = run(s, { t: 'hitBoss' }).state;
    expect([s.spoons, s.forks]).toEqual([5, 0]);
    expect(run(s, { t: 'hitBoss' }).state.spoons).toBe(4);
  });
  it('Бабушкин: клетка на 4, встреча C или G возвращает ложку, M – нет', () => {
    expect(FRIDGES.granny).toMatchObject({ spoons: 16, nerves: 12, cap: 4 });
    const after = (a: Parameters<typeof prob>[0], b: Parameters<typeof prob>[0]): number => nights(at(0, { 3: [prob(a), prob(b)] }, {}, 'granny'), 1).state.spoons;
    expect([after('mom', 'dentist'), after('gym', 'diet'), after('lift', 'drill')]).toEqual([17, 17, 16]);
  });
  it('спокойный режим: 16 нервов и меньше дел', () => {
    expect(newRun(1, 'yours', { calm: true }).nerves).toBe(16);
    const count = (calm: boolean): number => Array.from({ length: 800 }, (_, seed) => arrivalsFor({ ...newRun(seed, 'yours', { calm }), week: 9 }, 2).length).reduce((a, b) => a + b);
    expect(count(true) / count(false)).toBeGreaterThan(0.84);
    expect(count(true) / count(false)).toBeLessThan(0.92);
  });
});

describe('сохранение', () => {
  it('посреди среды: состояние то же, продолжение то же', () => {
    let s = run(newRun(321), { t: 'startDay' }).state;
    const play = (x: State): State => {
      for (const p of x.cells[x.day]!.slice()) x = run(x, { t: 'move', id: p.id, day: 6 }).state;
      return run(x, { t: 'endDay' }, { t: 'startDay' }).state;
    };
    s = play(play(s));
    const back = decodeRun(encodeRun({ state: s, checkpoint: newRun(321) }))!;
    expect(back.state).toEqual(s);
    expect(back.state.day).toBe(2);
    expect(play(back.state)).toEqual(play(s));
  });
  it('старое сохранение без прибавки читается, с прибавкой тоже', () => {
    const old = newRun(9), text = encodeRun({ state: old, checkpoint: old });
    expect(text).not.toContain('boost');
    expect(decodeRun(text)).toEqual({ state: old, checkpoint: old });
    expect(retryMonth(decodeRun(text)!.checkpoint, []).spoons).toBe(22);
    const next = retryMonth(old, []);
    expect(decodeRun(encodeRun({ state: next, checkpoint: next }))!.state.boost).toBe(2);
    for (const boost of [-2, 1.5, 22, '2', null]) expect(decodeRun(encodeRun({ state: { ...old, boost } as State, checkpoint: old }))).toBeNull();
  });
  it('битое и старое не читается и не роняет игру', () => {
    const good = JSON.parse(encodeRun({ state: newRun(1), checkpoint: newRun(1) }));
    const bad = [null, '', '{', '[]', '{"v":1}', JSON.stringify({ ...good, v: 0 }), JSON.stringify({ ...good, state: { ...good.state, cells: [[]] } }),
      JSON.stringify({ ...good, state: { ...good.state, cells: [[{ id: 1, code: 'нет', power: 1 }], [], [], [], [], [], []] } }),
      JSON.stringify({ ...good, state: { ...good.state, spoons: 'много' } })];
    for (const text of bad) expect(decodeRun(text)).toBeNull();
    expect(decodeMeta('{')).toEqual(newMeta());
    expect(decodeMeta(encodeMeta({ ...newMeta(), journal: ['mom+dentist'], wins: 2 }))).toMatchObject({ journal: ['mom+dentist'], wins: 2 });
  });
  it('закрытое хранилище не бросает', () => {
    const s = safeStore(() => { throw new Error('SecurityError'); });
    s.setItem('a', 'b');
    expect(s.getItem('a')).toBeNull();
  });
});
