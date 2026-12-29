import type { Food, FridgeCode, Habit, KindCode } from '../core/types.ts';

type Num = (n: number) => string;
export type NoteKey =
  | 'morning' | 'tomorrow' | 'sunday' | 'done' | 'noSpoons' | 'night' | 'boss' | 'bossDown' | 'bossLeft' | 'rest' | 'lost' | 'won';

export interface Texts {
  title: string;
  days: string[];
  short: string[];
  months: string[];
  today(day: string): string;
  week(month: string, n: number): string;
  vacation: Num;
  bossSum: Num;
  bossPower: string;
  tags: { plus: Num; double: string; waits: string; minus: Num; leaves: Num; boom: Num; gift: Num; hidden: string; iced: string };
  gone: string;
  urgent: string;
  envelope: string;
  ding: string;
  sleep: string;
  toShop: string;
  dayOff: string;
  shop: Record<'habits' | 'foods' | 'reroll' | 'leave' | 'sold' | 'note' | 'replaceHabit' | 'replaceFood' | 'poor' | 'cancel', string>;
  menu: Record<'start' | 'resume' | 'fridges' | 'journal' | 'gallery' | 'settings' | 'broken' | 'close' | 'restartAsk' | 'yes' | 'no' | 'quit' | 'soundOff' | 'soundOn', string> & { runs: Num };
  fridges: Record<FridgeCode, { name: string; text: string; lock: string }>;
  settings: Record<'sound' | 'music' | 'still' | 'lang' | 'calm' | 'calmText' | 'reset' | 'resetAsk' | 'on' | 'off', string>;
  journal: { title: string; count: Num; unknown: string };
  gallery: { title: string; empty: string; week: Num; power: Num };
  photo: { save: string; next: string; caption: string };
  end: Record<'weeks' | 'best' | 'none' | 'meetings' | 'postponed' | 'pairs' | 'fresh' | 'card' | 'cardText' | 'of', string> & { retry(month: string): string };
  rotate: string;
  target: Record<'pelmeni' | 'ice' | 'kompot', string>;
  tomorrowList: string;
  nobody: string;
  newMonth: string[];
  unlocked(name: string): string;
  notes: Record<NoteKey, string[]>;
  tutor: Record<'hit' | 'tomorrow' | 'meet' | 'urgent' | 'sunday', string>;
  lines: Record<KindCode, string>;
  goods: Record<Habit | Food, { name: string; text: string }>;
  meetings: Record<string, string>;
}
