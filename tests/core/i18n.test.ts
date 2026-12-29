import { describe, expect, it } from 'vitest';
import { KIND_LIST, MEETING_LIST } from '../../src/core/content.ts';
import { TEXTS } from '../../src/i18n/index.ts';

/** Все строки словаря с путем; функции вызываются с числом или словом. */
function strings(x: unknown, path = ''): [string, string][] {
  if (typeof x === 'string') return [[path, x]];
  if (typeof x === 'function') return [1, 3, 11].map((n) => [path, String((x as (a: unknown, b?: unknown) => string)(path.endsWith('today') || path.endsWith('retry') || path.endsWith('week') && !path.includes('gallery') ? 'X' : n, n))]);
  if (Array.isArray(x)) return x.flatMap((y, i) => strings(y, `${path}.${i}`));
  return Object.entries(x as object).flatMap(([k, y]) => strings(y, `${path}.${k}`));
}
const paths = (l: 'ru' | 'en'): string[] => strings(TEXTS[l]).map(([p]) => p).sort();

describe('тексты', () => {
  it('у всех строк есть перевод', () => {
    expect(paths('en')).toEqual(paths('ru'));
    for (const l of ['ru', 'en'] as const) {
      expect(Object.keys(TEXTS[l].meetings).sort()).toEqual(MEETING_LIST.map((m) => m.key).sort());
      expect(Object.keys(TEXTS[l].lines).sort()).toEqual(KIND_LIST.map((k) => k.code).sort());
      for (const [p, s] of strings(TEXTS[l])) if (!p.endsWith('yours.lock')) expect(s.trim(), p).not.toBe('');
    }
  });
  it('в английском нет кириллицы, строки не длиннее 60 знаков', () => {
    for (const [p, s] of strings(TEXTS.en)) {
      expect(/[а-яё]/i.test(s), `${p}: ${s}`).toBe(false);
      expect(s.length, `${p}: ${s}`).toBeLessThanOrEqual(60);
    }
    for (const k of KIND_LIST) expect(/[а-яё]/i.test(Object.values(k.en).join('')), k.code).toBe(false);
  });
  it('по-русски: «е» без точек и короткое тире', () => {
    for (const [p, s] of strings(TEXTS.ru)) expect(/[ёЁ—"]/.test(s), `${p}: ${s}`).toBe(false);
  });
});
