import type { Lang } from '../core/types.ts';
import { en } from './en.ts';
import { LESSONS, fill as fillIn, type Lessons, type Vars } from './lessons.ts';
import { ru } from './ru.ts';
import type { Texts } from './types.ts';

export type { NoteKey, Texts } from './types.ts';
export const TEXTS: Record<Lang, Texts> = { ru, en };
export let lang: Lang = 'ru';
/** Тексты текущего языка. */
export let T: Texts = ru;
/** Тексты обучения на текущем языке. */
export let L: Lessons = LESSONS.ru;
export const setLang = (l: Lang): void => { lang = l; T = TEXTS[l]; L = LESSONS[l]; };
/** Подставляет числа в текст обучения. */
export const fill = (text: string, vars?: Vars): string => fillIn(lang, text, vars);
export const systemLang = (): Lang => ((navigator.languages?.[0] ?? navigator.language ?? 'ru').toLowerCase().startsWith('ru') ? 'ru' : 'en');
