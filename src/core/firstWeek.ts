// Сценарий самого первого захода: дела всегда одни и те же, до первых переносов доступно только нужное действие.
import type { Action, Food, Habit, KindCode, State, Theme } from './types.ts';

export const FIRST_SPOONS = 10;
export const FIRST_THEMES: Theme[] = ['home', 'health', 'family'];
export const FIRST_ARRIVALS: KindCode[][] = [
  ['dishes'], ['mom'], ['urgent', 'gym'], ['rent'], ['router'], ['guests'],
];
/** Приходит в понедельник сразу после удара по посуде. */
export const AFTER_FIRST_HIT: KindCode = 'dentist';
export const FIRST_SHOP: { habits: Habit[]; foods: Food[] } = { habits: ['stash', 'perfect'], foods: ['coffee', 'tea'] };

/** Уроки первой недели по порядку. */
export const FIRST_LESSONS = [
  'goal', 'spoons', 'hit', 'why', 'tomorrow', 'sleep', 'grew', 'meet', 'meetSecond', 'watch', 'free', 'urgent', 'gym', 'boss', 'rent',
  'router', 'guests', 'nerves', 'fight', 'shop',
] as const;
/** Подсказки по случаю, со второй недели; порядок – важность. Первые пять бывают только осенью. */
export const TIPS = [
  'clock', 'sick', 'frost', 'star', 'year',
  'short', 'noSpoons', 'lastFood', 'lowNerves', 'boom', 'gift', 'stamp', 'envelope', 'split', 'question', 'known', 'glued', 'eaten', 'undo',
  'food', 'habit',
] as const;
export type LessonKey = (typeof FIRST_LESSONS)[number];
export type TipKey = (typeof TIPS)[number];
/** Все, что обучение может пометить показанным. */
export const ALL_LESSONS: string[] = [...FIRST_LESSONS, 'card', ...TIPS];

export const isScripted = (s: State): boolean => s.scripted && s.week === 1;

/** Пропускает ли обучение это действие. */
export function tutorAllows(s: State, a: Action): boolean {
  if (s.tutor === 3 || s.phase !== 'day') return true;
  const today = s.cells[s.day]!;
  if (s.tutor === 0) return a.t === 'hit' && today.some((p) => p.id === a.id && p.code === 'dishes');
  if (s.tutor === 1) return a.t === 'move' && a.day === 1;
  if (s.day === 0) return a.t === 'endDay';
  return a.t === 'move' && a.day === 2;
}

/** Шаг вперед после разрешенного действия. */
export function tutorStep(s: State, a: Action): void {
  if (s.tutor === 0 && a.t === 'hit') s.tutor = 1;
  else if (s.tutor === 1 && a.t === 'move') s.tutor = 2;
  else if (s.tutor === 2 && a.t === 'move' && s.day === 1) s.tutor = 3;
}
