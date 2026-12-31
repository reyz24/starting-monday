import { describe, expect, it } from 'vitest';
import { sundayForecast } from '../../src/core/preview.ts';
import { apply, legalActions, newRun } from '../../src/core/rules.ts';
import { pick, stream } from '../../src/core/rng.ts';
import { decodeMeta, decodeRun, encodeMeta, encodeRun, newMeta } from '../../src/core/save.ts';
import type { State } from '../../src/core/types.ts';
import { LESSONS, fill, plural } from '../../src/i18n/lessons.ts';
import { act, at, nights, powers, prob, run } from './helpers.ts';

describe('прогноз на воскресенье', () => {
  it('Спортзал 3, Роутер 2 и Гости 3 в субботу дают 7, а не 8', () => {
    const s = at(5, { 6: [prob('gym', 3), prob('router', 2), prob('guests', 3)] });
    const before = structuredClone(s);
    expect(sundayForecast(s)).toEqual({ power: 7, envelope: false, friends: false, hits: 20 });
    expect(s).toEqual(before);
  });
  it('Срочно! с одной оставшейся ночью не считается', () => {
    expect(sundayForecast(at(5, { 6: [prob('urgent', 4, { age: 1 }), prob('gym', 3)] })).power).toBe(3);
  });
  it('Стоматолог 2, положенный в понедельник, дает 128', () => {
    expect(sundayForecast(at(0, { 6: [prob('dentist', 2)] })).power).toBe(128);
  });
  it('конверт в силу не входит', () => {
    expect(sundayForecast(at(5, { 6: [prob('dentist', 9, { sticker: 'envelope' }), prob('gym', 3)] }))).toMatchObject({ power: 3, envelope: true });
  });
  it('Мама и Стоматолог в воскресенье дают знак «?»', () => {
    expect(sundayForecast(at(5, { 6: [prob('mom', 1), prob('dentist', 2)] }))).toMatchObject({ power: 7, friends: true });
    expect(sundayForecast(at(5, { 6: [prob('mom', 1), prob('gym', 2)] })).friends).toBe(false);
  });
  it('«Воскресный завтрак» добавляет 3 удара, вилки считаются', () => {
    expect(sundayForecast(at(1, {}, { habits: ['brunch'], spoons: 5 })).hits).toBe(8);
    expect(sundayForecast(at(1, {}, {}, 'student')).hits).toBe(19);
  });
  it('в субботу вечером равен силе босса утром, а перед каждой встречей стоит «?»; все 28 недель', () => {
    let checked = 0, met = 0, fall = 0, last = 0;
    for (let seed = 1; seed <= 70; seed++) {
      let s: State = { ...newRun(seed, (['yours', 'student', 'granny'] as const)[seed % 3]!), nerves: 200, maxNerves: 200, coupons: 40 };
      const rng = stream(seed, 9, 1);
      for (let i = 0; i < 6000 && s.phase !== 'won' && s.phase !== 'lost'; i++) {
        const all = legalActions(s);
        // Чаще откладываем на воскресенье: там и нужен прогноз.
        const later = all.filter((a) => a.t === 'move' && a.day === 6);
        const a = all.find((x) => x.t === 'endDay') ?? pick(rng, later.length && rng() < 0.6 ? later : all);
        const f = s.phase === 'day' && s.day === 5 && a.t === 'endDay' ? sundayForecast(s) : null;
        const r = apply(s, a);
        s = r.state;
        if (!f) continue;
        if (r.events.some((e) => e.t === 'meet' && e.day === 6)) { met++; expect(f.friends || f.envelope).toBe(true); continue; }
        if (f.envelope) continue;
        checked++;
        if (s.week > 12) fall++;
        if (s.week === 28) last++;
        // Босс настоящий, вместе с итогами года.
        expect(apply(s, { t: 'startDay' }).state.boss?.power ?? 0).toBe(f.power);
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(fall).toBeGreaterThan(150);
    expect(last).toBeGreaterThan(5);
    expect(met).toBeGreaterThan(50);
  }, 60000);
});

describe('укусы босса', () => {
  const boss = (spoons: number, more: Partial<State> = {}): State => ({ ...at(6, { 6: [prob('mom', 6), prob('gym', 4)] }, { spoons, ...more }), phase: 'morning' });
  const fight = (s: State): State => {
    s = run(s, { t: 'startDay' }).state;
    while (!apply(s, { t: 'hitBoss' }).refused) s = run(s, { t: 'hitBoss' }).state;
    return run(s, { t: 'endSunday' }).state;
  };
  it('пишутся, только когда босс забрал нервы, и сколько на самом деле', () => {
    expect(fight(boss(10)).stats.bites).toBeUndefined();
    expect(fight(boss(8, { habits: ['thick'] })).stats.bites).toBeUndefined();
    expect(fight(boss(7)).stats.bites).toEqual([{ week: 1, power: 10, hits: 7, lost: 3, grown: 6 }]);
    const lost = fight(boss(0, { nerves: 2, week: 4 }));
    expect([lost.phase, lost.stats.bites]).toEqual(['lost', [{ week: 4, power: 10, hits: 0, lost: 2, grown: 6 }]]);
  });
  it('старые сохранения без новых полей читаются', () => {
    const { lessons: _, ...old } = { ...newMeta(), runs: 3, journal: ['mom+dentist'] };
    expect(decodeMeta(JSON.stringify({ v: 1, ...old }))).toMatchObject({ runs: 3, journal: ['mom+dentist'], lessons: [] });
    expect(decodeMeta(encodeMeta({ ...newMeta(), lessons: ['goal', 'goal', 'hit'] })).lessons).toEqual(['goal', 'hit']);
    const s = boss(1);
    expect(decodeRun(encodeRun({ state: s, checkpoint: s }))!.state.stats.bites).toBeUndefined();
  });
});

describe('пропуск обучения', () => {
  it('снимает ограничения, но набор дел первой недели тот же', () => {
    let s = { ...run(newRun(5, 'yours', { scripted: true }), { t: 'startDay' }).state, tutor: 3 as const };
    s = { ...run(s, act('hit', s, 'dishes')).state, tutor: 3 };
    expect(powers(s, 0)).toEqual([['dentist', 2]]);
    s = { ...run(s, act('hit', s, 'dentist')).state, tutor: 3 };
    expect(powers(s, 0)).toEqual([['dentist', 1]]);
    expect(nights(run(s, act('hit', s, 'dentist')).state, 1).state.day).toBe(1);
  });
});

/** Все строки с путем: массивы и вложенные разделы раскрываются. */
const strings = (x: unknown, path = ''): [string, string][] =>
  typeof x === 'string' ? [[path, x]] : Object.entries(x as object).flatMap(([k, y]) => strings(y, path ? `${path}.${k}` : k));
const vars = (s: string): string[] => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]!))].sort();

describe('тексты обучения', () => {
  const ru = strings(LESSONS.ru), en = new Map(strings(LESSONS.en));
  it('одинаковые ключи и переменные в обоих языках', () => {
    expect([...en.keys()].sort()).toEqual(ru.map(([p]) => p).sort());
    for (const [p, s] of ru) expect(vars(en.get(p)!), p).toEqual(vars(s));
  });
  it('нет кириллицы в английском, «е» с точками и длинного тире; не длиннее 100 знаков', () => {
    for (const [p, s] of en) expect(/[а-яё]/i.test(s), `${p}: ${s}`).toBe(false);
    for (const l of ['ru', 'en'] as const) for (const [p, s] of strings(LESSONS[l])) {
      expect(/[ёЁ—]/.test(s), `${p}: ${s}`).toBe(false);
      for (const n of [1, 3, 11, 128]) {
        const text = fill(l, s, Object.fromEntries(vars(s).map((v) => [v, n])));
        expect(text, p).not.toMatch(/[{}]/);
        expect(text.length, `${p}: ${text}`).toBeLessThanOrEqual(100);
      }
    }
  });
  it('форма слова по числу', () => {
    const f = ['ложка', 'ложки', 'ложек'];
    expect([1, 2, 5, 11, 12, 21, 24, 111].map((n) => plural('ru', n, f))).toEqual(['ложка', 'ложки', 'ложек', 'ложек', 'ложек', 'ложка', 'ложки', 'ложек']);
    expect([1, 2, 21].map((n) => plural('en', n, ['spoon', 'spoons', 'spoons']))).toEqual(['spoon', 'spoons', 'spoons']);
    expect(fill('ru', 'Не хватит {n} – минус {n} {n:нерв|нерва|нервов}. [×2]', { n: 3 })).toBe('Не хватит 3 – минус 3 нерва. [×2]');
  });
});
