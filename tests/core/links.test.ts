import { describe, expect, it } from 'vitest';
import { linksOf } from '../../src/core/links.ts';
import { mayRun } from '../../src/core/may.ts';
import { apply, arrivalsFor, legalActions, newRun } from '../../src/core/rules.ts';
import { pick, stream } from '../../src/core/rng.ts';
import { decodeRun, encodeRun, isState } from '../../src/core/save.ts';
import { KINDS } from '../../src/core/content.ts';
import type { State } from '../../src/core/types.ts';
import { at, find, move, prob, run } from './helpers.ts';

/** Связи словами: «leak+plumber» или «leak+plumber!», если сойдутся этой ночью. */
const links = (s: State): string[] => linksOf(s).map((l) => `${l.key}${l.tonight ? '!' : ''}`).sort();
const urgent = { sticker: 'urgent' as const };

describe('знакомые на дверце', () => {
  it('Протечка сегодня, Сантехник в пятницу – связь; оба в пятнице – сойдутся этой ночью', () => {
    const s = at(2, { 2: [prob('leak')], 4: [prob('plumber')] });
    const before = structuredClone(s);
    expect(links(s)).toEqual(['leak+plumber']);
    expect(s).toEqual(before);
    expect(links(run(s, move(s, 'leak', 4)).state)).toEqual(['leak+plumber!']);
  });
  it('трое в одном дне: сойдется только первая пара, со «Сводником» – две', () => {
    const cell = () => ({ 4: [prob('plumber'), prob('diet'), prob('leak')] });
    expect(links(at(2, cell()))).toEqual(['leak+plumber!']);
    const four = () => ({ 6: [prob('plumber'), prob('diet'), prob('leak'), prob('cake')] });
    expect(links(at(2, four()))).toEqual(['leak+plumber!']);
    expect(links(at(2, four(), { habits: ['match'] }))).toEqual(['diet+cake!', 'leak+plumber!']);
  });
  it('двое в клетке, где первой сойдется другая пара, – связи нет', () => {
    // Дядя склеится с Сантехником раньше, чем до того дойдет Протечка.
    expect(links(at(2, { 6: [prob('uncle'), prob('plumber'), prob('leak')] }))).toEqual(['uncle+plumber!']);
  });
  it('знакомого уже занял другой – не обещаем; если помеху можно убрать, связь есть', () => {
    const cells = (fresh: boolean) => ({ 2: [prob('leak')], 4: [prob('plumber'), prob('uncle', 3, { fresh })] });
    expect(links(at(2, cells(false)))).toEqual(['uncle+plumber!']);
    expect(links(at(2, cells(true)))).toEqual(['leak+plumber', 'uncle+plumber!']);
  });
  it('исход берется из журнала', () => {
    const s = at(2, { 2: [prob('leak')], 4: [prob('plumber')] });
    expect(linksOf(s)[0]!.outcome).toBeNull();
    expect(linksOf({ ...s, journal: ['leak+plumber'] })[0]!.outcome).toBe('C');
  });
  it('кто этой ночью уйдет сам, никого не встретит', () => {
    expect(links(at(2, { 2: [prob('diet')], 4: [prob('cake', 1)] }))).toEqual([]);
    expect(links(at(2, { 2: [prob('diet')], 4: [prob('cake', 2)] }))).toEqual(['diet+cake']);
    expect(links(at(2, { 4: [prob('diet'), prob('cake', 1)] }))).toEqual([]);
    expect(links(at(2, { 4: [prob('diet'), prob('cake', 1, { iced: true })] }))).toEqual(['diet+cake!']);
  });
  it('день полон, другого общего нет', () => {
    const full = () => [prob('plumber'), prob('gym'), prob('fence')];
    expect(links(at(2, { 2: [prob('leak')], 4: full() }))).toEqual([]);
    expect(links(at(2, { 2: [prob('leak')], 4: full() }, { habits: ['clip'] }))).toEqual(['leak+plumber']);
    // Двое сегодняшних ищут два места, а не одно.
    const busy = () => [prob('gym'), prob('fence')];
    expect(links(at(5, { 5: [prob('leak'), prob('plumber')], 6: [...busy(), ...busy()] }))).toEqual(['leak+plumber']);
    expect(links(at(4, { 4: [prob('leak', 2, urgent), prob('plumber')], 5: busy() }))).toEqual(['leak+plumber']);
    expect(links(at(4, { 4: [prob('leak', 2, urgent), prob('plumber')], 5: [...busy(), prob('call')] }))).toEqual([]);
  });
  it('«СРОЧНО» ходит только на завтра', () => {
    expect(links(at(1, { 1: [prob('leak', 2, urgent)], 3: [prob('plumber')] }))).toEqual([]);
    expect(links(at(1, { 1: [prob('leak', 2, urgent)], 2: [prob('plumber')] }))).toEqual(['leak+plumber']);
  });
  it('конверта для знаков нет', () => {
    const letter = { sticker: 'envelope' as const };
    expect(links(at(2, { 2: [prob('leak', 2, letter)], 4: [prob('plumber')] }))).toEqual([]);
    expect(links(at(2, { 4: [prob('leak', 2, letter), prob('plumber')] }))).toEqual([]);
  });
  it('оба переложены раньше в разные дни – уже не свести; переложенное сегодня – можно', () => {
    expect(links(at(2, { 3: [prob('leak')], 4: [prob('plumber')] }))).toEqual([]);
    expect(links(at(2, { 3: [prob('leak', 2, { fresh: true })], 4: [prob('plumber')] }))).toEqual(['leak+plumber']);
  });
  it('утром, в бою и в магазине связей нет', () => {
    const s = at(2, { 4: [prob('leak'), prob('plumber')] });
    for (const phase of ['morning', 'boss', 'shop'] as const) expect(linksOf({ ...s, phase })).toEqual([]);
  });

  it('линия не врет: что обещано, то и случилось, и наоборот', () => {
    let nights = 0, met = 0, wrong = 0, fall = 0, last = 0;
    for (let seed = 1; seed <= 140; seed++) {
      let s: State = { ...newRun(seed, (['yours', 'student', 'granny'] as const)[seed % 3]!), nerves: 200, maxNerves: 200, coupons: 60 };
      const rng = stream(seed, 9, 2);
      for (let i = 0; i < 6000 && s.phase !== 'won' && s.phase !== 'lost'; i++) {
        const all = legalActions(s);
        const later = all.filter((a) => a.t === 'move' && a.day > s.day);
        const a = all.find((x) => x.t === 'endDay') ?? pick(rng, later.length && rng() < 0.7 ? later : all);
        const before = s;
        const r = apply(s, a);
        s = r.state;
        if (a.t !== 'endDay') continue;
        nights++;
        if (before.week > 12) fall++;
        if (before.week === 28) last++;
        // В клетке с конвертом тот, кто внутри, может вмешаться.
        const open = (d: number): boolean => !before.cells[d]!.some((p) => p.sticker === 'envelope');
        const dayOf = (id: number): number => before.cells.findIndex((c) => c.some((p) => p.id === id));
        const said = linksOf(before).filter((l) => l.tonight && open(dayOf(l.a))).map((l) => [l.key, ...[l.a, l.b].sort((x, y) => x - y)].join()).sort();
        const real = r.events.flatMap((e) => (e.t === 'meet' && open(e.day) ? [[e.key, ...[e.first.id, e.second.id].sort((x, y) => x - y)].join()] : [])).sort();
        met += real.length;
        if (said.join('|') !== real.join('|')) wrong++;
      }
    }
    expect(wrong).toBe(0);
    expect(nights).toBeGreaterThan(15000);
    // И за отпуском: там длинные ночи и мороз.
    expect(fall).toBeGreaterThan(5000);
    expect(last).toBeGreaterThan(100);
    expect(met).toBeGreaterThan(5000);
  }, 60000);

  it('пунктир не врет: такую пару можно свести ходами этого дня', () => {
    let checked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let s: State = { ...newRun(seed), week: 6, nerves: 90, maxNerves: 90 };
      const rng = stream(seed, 9, 3);
      for (let i = 0; i < 300 && s.phase !== 'won' && s.phase !== 'lost'; i++) {
        for (const l of linksOf(s).filter((x) => !x.tonight)) {
          // Перебираем: убрать помехи, положить обоих, посмотреть, обещана ли встреча.
          const ways: State[] = [s];
          for (const id of [...s.cells.flat().filter((p) => p.fresh && p.id !== l.a && p.id !== l.b).map((p) => p.id)]) for (const w of ways.slice()) { const r = apply(w, { t: 'move', id, day: w.day }); if (!r.refused) ways.push(r.state); }
          const put = (w: State, ids: number[], day: number): State => ids.reduce((x, id) => apply(x, { t: 'move', id, day }).state, w);
          const ok = ways.some((w) => [1, 2, 3, 4, 5, 6].some((d) => d > s.day && [[l.a, l.b], [l.b, l.a]].some((ids) => linksOf(put(w, ids, d)).some((x) => x.tonight && x.a === l.a && x.b === l.b || x.tonight && x.a === l.b && x.b === l.a))));
          expect(ok, JSON.stringify([l, s.day, s.cells])).toBe(true);
          checked++;
        }
        const all = legalActions(s);
        const later = all.filter((a) => a.t === 'move' && a.day > s.day);
        s = apply(s, all.find((x) => x.t === 'endDay' && rng() < 0.7) ?? pick(rng, later.length && rng() < 0.7 ? later : all)).state;
      }
    }
    expect(checked).toBeGreaterThan(500);
  }, 60000);
});

describe('май растет ступенями', () => {
  const may = (week: number) => Array.from({ length: 700 }, (_, seed) => [0, 1, 2, 3, 4, 5].flatMap((d) => arrivalsFor({ ...newRun(seed), week }, d))).flat();
  it('на девятой неделе сильнее половина дел, на десятой три четверти, с одиннадцатой все', () => {
    const share = (week: number): number => { const all = may(week); return all.filter((a) => a.power === KINDS[a.code].power + 1).length / all.length; };
    expect(share(9)).toBeGreaterThan(0.47); expect(share(9)).toBeLessThan(0.53);
    expect(share(10)).toBeGreaterThan(0.72); expect(share(10)).toBeLessThan(0.78);
    expect([share(8), share(11), share(12)]).toEqual([0, 1, 1]);
  });
  it('кто пришел и с какой наклейкой, от этого не зависит', () => {
    // Отпечаток набора, снятый до правки: коды и наклейки девятой недели первых зерен.
    const print = [1, 2, 3].map((seed) => [0, 1, 2, 3, 4, 5].map((d) => arrivalsFor({ ...newRun(seed), week: 9 }, d).map((a) => a.code + (a.sticker ? `:${a.sticker[0]}` : '')).join()).join(' '));
    expect(print).toEqual([
      'hello:u,password,memory:e guests,hello,guests violin,memory:u,guests meeting:u,memory,router party:e,drill,guests:u party:u,clean,drill',
      'plumber:u,password,drill lift,drill,update update:u,clean:u,violin lift,guests:u,dishes dishes,party leak,party,update',
      'update:e,sprouts,sprouts zucchini,sprouts:e update,fence,update leak,fence router:e,garden sprouts,memory,guests',
    ]);
  });
});

describe('последний месяц по ссылке', () => {
  it('понедельник девятой недели проходит проверку сохранения и играется', () => {
    const s = mayRun();
    expect(isState(s)).toBe(true);
    expect(decodeRun(encodeRun({ state: s, checkpoint: s }))!.state).toEqual(s);
    expect(s).toMatchObject({ week: 9, day: 0, phase: 'morning', nerves: 10, coupons: 9, spoons: 23, weekSpoons: 23, scripted: false, tutor: 3 });
    expect(s.journal).toHaveLength(8);
    const day = run(s, { t: 'startDay' }).state;
    expect(day.cells[0]!.map((p) => [p.code, p.power, p.sticker])).toEqual([['nephew', 2, 'urgent'], ['tax', 4, null]]);
    expect(find(day, 'tax').power).toBe(KINDS.tax.power + 1);
  });
});
