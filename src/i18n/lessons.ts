// Тексты обучения: lessons.json и подстановка чисел. Отдельно от ru.ts и en.ts, у них другой предел длины.
import type { Lang } from '../core/types.ts';
import data from './lessons.json' with { type: 'json' };

export type Lessons = typeof data.ru;
export const LESSONS: Record<Lang, Lessons> = { ru: data.ru, en: data.en };
export type Vars = Record<string, number | string>;

/** Форма слова по числу: по-русски 1, 2–4, 5 и больше; по-английски 1 и остальные. */
export function plural(lang: Lang, n: number, forms: readonly string[]): string {
  if (lang === 'en') return forms[n === 1 ? 0 : 1]!;
  const a = n % 10, b = n % 100;
  return forms[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2]!;
}

/** {n} – число или слово, {n:ложка|ложки|ложек} – слово по числу. */
export const fill = (lang: Lang, text: string, vars: Vars = {}): string =>
  text.replace(/\{(\w+)(?::([^}]*))?\}/g, (whole, key: string, forms?: string) => {
    const v = vars[key];
    if (v === undefined) return whole;
    return forms === undefined ? String(v) : plural(lang, Number(v), forms.split('|'));
  });
