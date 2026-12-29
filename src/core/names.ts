import { KINDS } from './content.ts';
import type { BossPart, KindCode, Lang, Problem } from './types.ts';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Имя из частей: начало первой, начало второй, конец третьей. */
export function joinName(codes: readonly KindCode[], lang: Lang): string {
  const p = codes.map((c) => KINDS[c][lang]);
  const parts =
    p.length === 0 ? [] :
    p.length === 1 ? ['супер', p[0]!.end] :
    p.length === 2 ? [p[0]!.start, p[1]!.end] :
    [p[0]!.start, p[1]!.start, p[2]!.end];
  if (lang === 'en' && p.length === 1) parts[0] = 'super';
  return cap(parts.join('').toLowerCase());
}

/** Три самых сильных разных дела. Склеенное участвует как первая из своих частей. */
export function bossCodes(from: readonly BossPart[]): KindCode[] {
  const out: KindCode[] = [];
  for (const p of from) if (!out.includes(p.code)) out.push(p.code);
  return out.slice(0, 3);
}
export const bossName = (from: readonly BossPart[], lang: Lang): string => joinName(bossCodes(from), lang);

export const problemName = (p: Pick<Problem, 'code' | 'parts'>, lang: Lang): string =>
  p.parts.length > 1 ? joinName([p.parts[0]!, p.parts[p.parts.length - 1]!], lang) : KINDS[p.code][lang].name;
