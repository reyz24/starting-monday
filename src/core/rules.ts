// Правила: утро, удар, перенос, ночь, воскресенье, магазин.
// Снаружи состояние неизменяемое: apply копирует его и правит копию. Боты зовут act напрямую на своей копии.
import {
  ARRIVALS, CALM, FIREWORK_SHOPS, FOODS, FRIDGES, GROWING, HABITS, HALF, KINDS, KINDS_BY_THEME, MAX_FOODS, MAX_HABITS, MONTHS, REROLL_PRICE,
  STRONG, SUMMER, SUNDAY, THEME_LIST, VACATION_PAY, WEEKS, findMeeting, monthOf, themesOf,
} from './content.ts';
import { AFTER_FIRST_HIT, FIRST_ARRIVALS, FIRST_SHOP, FIRST_SPOONS, FIRST_THEMES, isScripted, tutorAllows, tutorStep } from './firstWeek.ts';
import {
  COFFEE, ENERGY, ENERGY_DEBT, FIREWORK, NEEDS_TARGET, PELMENI, TEA,
  biteOf, brunchHits, cellCap, has, hitPower, hitsLeft, isQuiet, isUp, isUpgrade, meetingsPerNight, meltBy, nextBoost, perfectBy, priceOf, stashMax, weekSpoons,
  topOf, yearParts, yearPower,
} from './items.ts';
import { hitCost, marksOf } from './marks.ts';
import { STREAM, pick, shuffle, stream } from './rng.ts';
import type {
  Action, BossPart, Food, FridgeCode, GameEvent, Habit, KindCode, MeetingOutcome, Problem, Refusal, Result, State, Sticker, Theme, TopBoss, Who,
} from './types.ts';

type Log = GameEvent[] | null;

export interface RunOptions { calm?: boolean; scripted?: boolean; journal?: string[] }

export function newRun(seed: number, fridge: FridgeCode = 'yours', options: RunOptions = {}): State {
  const f = FRIDGES[fridge];
  const nerves = options.calm ? Math.max(CALM.nerves, f.nerves) : f.nerves;
  const mixed = shuffle(stream(seed, STREAM.themes), THEME_LIST);
  const themes: Theme[] = options.scripted
    ? [...FIRST_THEMES, ...mixed.filter((t) => !FIRST_THEMES.includes(t))].slice(0, 7)
    : mixed.slice(0, 7);
  const spoons = options.scripted ? FIRST_SPOONS : f.spoons;
  return {
    seed: seed | 0, fridge, calm: !!options.calm, scripted: !!options.scripted, tutor: options.scripted ? 0 : 3,
    week: 1, day: 0, phase: 'morning',
    spoons, weekSpoons: spoons, forks: f.forks, extraHits: 0, nerves, maxNerves: nerves, coupons: 0, debt: 0, carry: 0,
    ladleUsed: false, cells: [[], [], [], [], [], [], []], habits: [], foods: [], themes, boss: null, shop: null,
    journal: options.journal?.slice() ?? [], nextId: 1, mixes: 0,
    stats: { weeks: 0, meetings: 0, postponed: 0, bosses: 0, best: null },
  };
}

/** Копия, которую можно править: общими остаются только списки, которые правила заменяют целиком. */
export function clone(s: State): State {
  const c = { ...s };
  c.cells = s.cells.map((cell) => (cell.length ? cell.map((p) => ({ ...p })) : []));
  if (s.boss) c.boss = { ...s.boss };
  if (s.shop) c.shop = { habits: s.shop.habits.slice(), foods: s.shop.foods.slice(), rerolls: s.shop.rerolls };
  c.stats = { ...s.stats };
  return c;
}

export function apply(state: State, action: Action): Result {
  const refused = refuse(state, action);
  if (refused) return { state, events: [], refused };
  const next = clone(state);
  const events: GameEvent[] = [];
  act(next, action, events);
  return { state: next, events };
}

// ---------- что можно ----------

export const findProblem = (s: State, id: number | undefined): { p: Problem; day: number; index: number } | null => {
  if (id === undefined) return null;
  for (let day = 0; day < 7; day++) {
    const index = s.cells[day]!.findIndex((p) => p.id === id);
    if (index >= 0) return { p: s.cells[day]![index]!, day, index };
  }
  return null;
};

export function canMove(s: State, p: Problem, from: number, to: number): Refusal | null {
  if (from !== s.day && !p.fresh) return 'notToday';
  if (!Number.isInteger(to) || to < s.day || to > SUNDAY || to === from) return 'badDay';
  // Перенесенное сегодня можно вернуть и на сегодня.
  if (to === s.day) return null;
  if (p.sticker === 'urgent') return to === s.day + 1 ? null : 'urgent';
  if (to !== SUNDAY && s.cells[to]!.length >= cellCap(s)) return 'full';
  return null;
}

/** Причина, по которой действие недопустимо, или null. */
export function refuse(s: State, a: Action): Refusal | null {
  switch (a.t) {
    case 'startDay': return s.phase === 'morning' ? null : 'phase';
    case 'leaveShop': return s.phase === 'shop' ? null : 'phase';
    case 'hit': {
      if (s.phase !== 'day') return 'phase';
      const f = findProblem(s, a.id);
      if (!f) return 'noProblem';
      if (f.day !== s.day) return 'notToday';
      if (!tutorAllows(s, a)) return 'tutor';
      return s.spoons <= 0 ? 'noSpoons' : s.spoons < hitCost(s) ? 'sick' : null;
    }
    case 'move': {
      if (s.phase !== 'day') return 'phase';
      const f = findProblem(s, a.id);
      if (!f) return 'noProblem';
      if (!tutorAllows(s, a)) return 'tutor';
      return canMove(s, f.p, f.day, a.day);
    }
    case 'endDay':
      if (s.phase !== 'day') return 'phase';
      if (!tutorAllows(s, a)) return 'tutor';
      return s.cells[s.day]!.length === 0 ? null : 'notEmpty';
    case 'food': {
      if (s.phase !== 'day' && s.phase !== 'boss') return 'phase';
      const food = s.foods[a.slot];
      if (!food) return 'noFood';
      if (!tutorAllows(s, a)) return 'tutor';
      if (food === 'tea') return s.nerves < s.maxNerves ? null : 'useless';
      if (food === 'firework') return s.phase === 'day' ? 'sundayOnly' : s.boss && s.boss.power > 0 ? null : 'noBoss';
      if (!NEEDS_TARGET.has(food)) return null;
      if (s.phase === 'boss') return 'phase';
      const f = findProblem(s, a.id);
      if (!f) return a.id === undefined ? 'needTarget' : 'noProblem';
      return food === 'ice' && f.p.iced ? 'useless' : null;
    }
    case 'hitBoss':
      if (s.phase !== 'boss') return 'phase';
      if (!s.boss || s.boss.power <= 0) return 'fight';
      return hitsLeft(s) > 0 ? null : 'noSpoons';
    case 'endSunday':
      if (s.phase !== 'boss') return 'phase';
      return !s.boss || s.boss.power <= 0 || hitsLeft(s) === 0 ? null : 'fight';
    case 'buy': {
      if (s.phase !== 'shop' || !s.shop) return 'phase';
      const isHabit = a.offer < 2;
      const item = isHabit ? s.shop.habits[a.offer] : s.shop.foods[a.offer - 2];
      if (!item) return 'noOffer';
      if (s.coupons < priceOf(s, item)) return 'noCoupons';
      if (isUpgrade(s, item)) return null;
      const owned = isHabit ? s.habits.length : s.foods.length;
      if (owned < (isHabit ? MAX_HABITS : MAX_FOODS)) return null;
      return a.replace !== undefined && a.replace >= 0 && a.replace < owned && Number.isInteger(a.replace) ? null : 'needReplace';
    }
    case 'reroll':
      if (s.phase !== 'shop') return 'phase';
      return s.coupons >= REROLL_PRICE ? null : 'noCoupons';
  }
}

export function legalActions(s: State): Action[] {
  const all: Action[] = [];
  const add = (a: Action): void => { if (!refuse(s, a)) all.push(a); };
  if (s.phase === 'morning') return [{ t: 'startDay' }];
  if (s.phase === 'day') {
    for (const p of s.cells[s.day]!) add({ t: 'hit', id: p.id });
    for (const cell of s.cells) for (const p of cell) for (let d = s.day; d <= SUNDAY; d++) add({ t: 'move', id: p.id, day: d });
    add({ t: 'endDay' });
  }
  if (s.phase === 'day' || s.phase === 'boss') {
    s.foods.forEach((food, slot) => {
      if (!NEEDS_TARGET.has(food)) add({ t: 'food', slot });
      else for (const cell of s.cells) for (const p of cell) add({ t: 'food', slot, id: p.id });
    });
  }
  if (s.phase === 'boss') { add({ t: 'hitBoss' }); add({ t: 'endSunday' }); }
  if (s.phase === 'shop') {
    for (let offer = 0; offer < 4; offer++) {
      const full = offer < 2 ? s.habits.length >= MAX_HABITS : s.foods.length >= MAX_FOODS;
      if (!full) add({ t: 'buy', offer });
      else for (let replace = 0; replace < (offer < 2 ? MAX_HABITS : MAX_FOODS); replace++) add({ t: 'buy', offer, replace });
    }
    add({ t: 'reroll' });
    add({ t: 'leaveShop' });
  }
  return all;
}

// ---------- что происходит ----------

/** Выполняет допустимое действие прямо на переданном состоянии. */
export function act(s: State, a: Action, log: Log): void {
  switch (a.t) {
    case 'startDay': return s.day === SUNDAY ? startSunday(s, log) : startDay(s, log);
    case 'hit': return hit(s, a.id, a, log);
    case 'move': return move(s, a.id, a.day, a, log);
    case 'food': return eat(s, a.slot, a.id, log);
    case 'endDay': return night(s, log);
    case 'hitBoss': return hitBoss(s, log);
    case 'endSunday': return endSunday(s, log);
    case 'buy': return buy(s, a.offer, a.replace, log);
    case 'reroll':
      pay(s, REROLL_PRICE, log);
      s.shop = makeShelves(s, s.shop!.rerolls + 1);
      log?.push({ t: 'shelves' });
      return;
    case 'leaveShop': return newWeek(s, log);
  }
}

const who = (p: Problem, day: number): Who => ({ id: p.id, code: p.code, day });

function setCoupons(s: State, to: number, why: 'boss' | 'gift' | 'buy' | 'vacation', log: Log): void {
  if (to === s.coupons) return;
  log?.push({ t: 'coupons', from: s.coupons, to, why });
  s.coupons = to;
}
const pay = (s: State, price: number, log: Log): void => setCoupons(s, s.coupons - price, 'buy', log);

function addNerves(s: State, by: number, why: 'boss' | 'rest' | 'gift' | 'food' | 'month' | 'vacation', log: Log): void {
  const to = Math.max(0, Math.min(s.maxNerves, s.nerves + by));
  if (to === s.nerves) return;
  log?.push({ t: 'nerves', from: s.nerves, to, why });
  s.nerves = to;
}

// ---------- утро ----------

export interface Arrival { code: KindCode; power: number; sticker: Sticker | null }

/** Кто придет в этот день. Зависит только от зерна, недели и дня, поэтому «Список дел» может подсмотреть. */
export function arrivalsFor(s: Pick<State, 'seed' | 'week' | 'calm' | 'themes' | 'scripted'>, day: number): Arrival[] {
  if (day >= SUNDAY) return [];
  if (s.scripted && s.week === 1) return FIRST_ARRIVALS[day]!.map((code) => ({ code, power: KINDS[code].power, sticker: null }));
  const rng = stream(s.seed, STREAM.arrivals, s.week, day);
  const mean = ARRIVALS[s.week - 1]! * (s.calm ? CALM.rate : 1);
  const count = Math.floor(mean) + (rng() < mean % 1 ? 1 : 0);
  const month = MONTHS[monthOf(s.week)]!;
  const themes = themesOf(s.themes, s.week);
  // Май и осень растут ступенями. Кто именно сильнее, решает свой поток: набор дел от этого не меняется.
  const share = STRONG[s.week - 1]!;
  const out: Arrival[] = [];
  for (let i = 0; i < count; i++) {
    const theme = pick(rng, themes);
    const code = pick(rng, KINDS_BY_THEME[theme]);
    const urgent = rng() < month.urgent;
    const envelope = rng() < month.envelope;
    const strong = share > 0 && stream(s.seed, STREAM.strong, s.week, day * 10 + i)() < share;
    out.push({ code, power: KINDS[code].power + (strong ? 1 : 0), sticker: urgent ? 'urgent' : envelope ? 'envelope' : null });
  }
  return out;
}

function arrive(s: State, a: Arrival, log: Log): void {
  const p: Problem = { id: s.nextId++, code: a.code, power: a.power, age: 0, sticker: a.sticker, parts: [a.code], fresh: false, iced: false };
  s.cells[s.day]!.push(p);
  log?.push({ t: 'arrive', ...who(p, s.day), power: p.power, sticker: p.sticker });
}

function startDay(s: State, log: Log): void {
  s.phase = 'day';
  s.ladleUsed = false;
  for (const a of arrivalsFor(s, s.day)) arrive(s, a, log);
  if (has(s, 'twomin')) for (let day = s.day; day <= (isUp(s, 'twomin') ? SUNDAY : s.day); day++) {
    s.cells[day] = s.cells[day]!.filter((p) => {
      if (p.power !== 1) return true;
      log?.push({ t: 'done', by: 'twomin', ...who(p, day) });
      return false;
    });
  }
}

// ---------- день ----------

function reveal(p: Problem, day: number, log: Log): void {
  if (p.sticker !== 'envelope') return;
  p.sticker = null;
  log?.push({ t: 'reveal', ...who(p, day), power: p.power });
}

function weaken(s: State, p: Problem, day: number, by: number, how: 'hit' | 'food', log: Log): void {
  const from = p.power;
  p.power = Math.max(0, p.power - by);
  log?.push({ t: 'hit', ...who(p, day), from, to: p.power });
  reveal(p, day, log);
  if (p.power > 0) return;
  s.cells[day]!.splice(s.cells[day]!.indexOf(p), 1);
  log?.push({ t: 'done', by: how, ...who(p, day) });
}

function hit(s: State, id: number, a: Action, log: Log): void {
  const { p } = findProblem(s, id)!;
  const by = hitPower(s);
  s.ladleUsed = true;
  s.spoons -= hitCost(s);
  weaken(s, p, s.day, by, 'hit', log);
  // Стоматолог приходит и к тому, кто обучение пропустил: набор дел первой недели один для всех.
  if (isScripted(s) && s.day === 0 && s.nextId === 2) arrive(s, { code: AFTER_FIRST_HIT, power: KINDS[AFTER_FIRST_HIT].power, sticker: null }, log);
  tutorStep(s, a);
}

function move(s: State, id: number, to: number, a: Action, log: Log): void {
  const { p, day, index } = findProblem(s, id)!;
  s.cells[day]!.splice(index, 1);
  s.cells[to]!.push(p);
  if (day === s.day) s.stats.postponed++;
  else if (to === s.day) s.stats.postponed--;
  p.fresh = to !== s.day;
  log?.push({ t: 'move', ...who(p, to), from: day });
  tutorStep(s, a);
}

function addSpoons(s: State, by: number, why: 'food' | 'warm', log: Log): void {
  log?.push({ t: 'spoons', from: s.spoons, to: s.spoons + by, why });
  s.spoons += by;
}

function eat(s: State, slot: number, id: number | undefined, log: Log): void {
  const food = s.foods[slot]!;
  s.foods = s.foods.filter((_, i) => i !== slot);
  const target = findProblem(s, id);
  log?.push(target ? { t: 'food', food, id: target.p.id } : { t: 'food', food });
  switch (food) {
    case 'coffee': return addSpoons(s, COFFEE, 'food', log);
    case 'energy': s.debt += ENERGY_DEBT; return addSpoons(s, ENERGY, 'food', log);
    case 'tea': return addNerves(s, TEA, 'food', log);
    case 'firework': return launch(s, log);
    case 'pelmeni': return weaken(s, target!.p, target!.day, PELMENI, 'food', log);
    case 'ice':
      target!.p.iced = true;
      log?.push({ t: 'iced', ...who(target!.p, target!.day) });
      return;
    case 'kompot': {
      const p = target!.p;
      const was = p.code;
      const pool = themesOf(s.themes, s.week).flatMap((t) => KINDS_BY_THEME[t]).filter((c) => c !== was);
      p.code = pick(stream(s.seed, STREAM.kompot, s.mixes++), pool);
      p.parts = [p.code];
      p.age = 0;
      log?.push({ t: 'swap', ...who(p, target!.day), was, power: p.power });
    }
  }
}

// ---------- ночь ----------

export type NightFate = 'same' | 'grow' | 'melt' | 'boom' | 'gone' | 'nerve' | 'coupons';
export const GIFT_NERVES = 1;
export const GIFT_COUPONS = 3;
export const BOMB = 5;

export interface Aging { code: KindCode; power: number; age: number; iced: boolean }
/** После такого исхода дела на дверце нет. */
export const hasLeft = (f: NightFate): boolean => f === 'gone' || f === 'nerve' || f === 'coupons';

/** Что станет с делом за одну ночь по его характеру. Меняет силу и возраст, возвращает исход. */
export function ageOne(p: Aging, evening: number, s: Pick<State, 'habits' | 'up'>): NightFate {
  if (p.iced || isQuiet(s, evening)) return 'same';
  const fast = meltBy(s);
  p.age++;
  switch (KINDS[p.code].nature) {
    case 'plus1': p.power += 1; return 'grow';
    case 'plus2': p.power += 2; return 'grow';
    case 'double': p.power *= 2; return 'grow';
    case 'flat': return 'same';
    case 'minus1': p.power -= 1 + fast; return p.power > 0 ? 'melt' : 'gone';
    case 'gone2': return p.age >= 2 - fast ? 'gone' : 'same';
    case 'bomb3': if (p.age !== 3) return 'same'; p.power += BOMB; return 'boom';
    case 'gift2': return p.age >= 2 - fast ? 'nerve' : 'same';
    case 'gift3': return p.age >= 3 - fast ? 'coupons' : 'same';
  }
}

/**
 * Вся ночь после вечера evening для дела, которое лежит в клетке day: мороз, длинная ночь, привычки, характер.
 * Единственное место, где это решается: по нему же считают прогноз, линии знакомых и боты.
 */
export function liveNight(p: Aging, evening: number, day: number, s: Pick<State, 'habits' | 'up' | 'seed' | 'week'>): NightFate {
  const marks = marksOf(s);
  if (marks.frost === day) return 'same';
  const first = ageOne(p, evening, s);
  // Ушло на первом проходе – второго нет.
  if (marks.clock !== evening || hasLeft(first)) return first;
  const second = ageOne(p, evening, s);
  return second === 'same' ? first : second;
}

function night(s: State, log: Log): void {
  const evening = s.day;
  for (let day = evening + 1; day <= SUNDAY; day++) {
    let cell = s.cells[day]!;
    if (!cell.length) continue;
    let left = false;
    for (const p of cell) {
      p.fresh = false;
      const from = p.power;
      const fate = liveNight(p, evening, day, s);
      const w = log && who(p, day);
      if (log && w) {
        if (fate === 'grow') log.push({ t: 'grow', ...w, from, to: p.power });
        else if (fate === 'melt') log.push({ t: 'melt', ...w, from, to: p.power });
        else if (fate === 'boom') log.push({ t: 'boom', ...w, from, to: p.power });
        else if (fate === 'gone') log.push({ t: 'gone', ...w, from });
        else if (fate === 'nerve') log.push({ t: 'gift', ...w, gift: 'nerve', amount: GIFT_NERVES });
        else if (fate === 'coupons') log.push({ t: 'gift', ...w, gift: 'coupons', amount: GIFT_COUPONS });
      }
      if (fate === 'nerve') addNerves(s, GIFT_NERVES, 'gift', log);
      if (fate === 'coupons') setCoupons(s, s.coupons + GIFT_COUPONS, 'gift', log);
      if (hasLeft(fate)) { p.power = 0; left = true; }
      else reveal(p, day, log);
    }
    if (left) cell = s.cells[day] = cell.filter((p) => p.power > 0);
    for (let n = meetingsPerNight(s); n > 0; n--) if (!meetOnce(s, day, log)) break;
  }
  s.day++;
  s.phase = 'morning';
}

/** Только для ботов: «Ученик» просчитывает ходы, не зная пар, которых еще не видел. В игре всегда null. */
let known: ((key: string) => boolean) | null = null;
export const imagineOnly = (filter: ((key: string) => boolean) | null): void => { known = filter; };

/** Первая пара по порядку в клетке, которая есть в таблице встреч. По ней же считает знаки links.ts. */
export function firstPair(cell: readonly Problem[]): { key: string; outcome: MeetingOutcome; first: Problem; second: Problem } | null {
  for (let i = 0; i < cell.length; i++) {
    for (let j = i + 1; j < cell.length; j++) {
      const a = cell[i]!, b = cell[j]!, m = findMeeting(a.code, b.code);
      if (!m || (known && !known(m.key))) continue;
      return { key: m.key, outcome: m.outcome, first: a.code === m.first ? a : b, second: a.code === m.first ? b : a };
    }
  }
  return null;
}

function meetOnce(s: State, day: number, log: Log): boolean {
  const cell = s.cells[day]!;
  const m = firstPair(cell);
  if (!m) return false;
  const { first, second } = m;
  const isNew = !s.journal.includes(m.key);
  if (isNew) s.journal = [...s.journal, m.key];
  s.stats.meetings++;
  const side = (p: Problem) => ({ id: p.id, code: p.code, power: p.power, parts: p.parts });
  log?.push({ t: 'meet', day, key: m.key, outcome: m.outcome, first: side(first), second: side(second), isNew });
  const from = first.power;
  if (m.outcome === 'C' || m.outcome === 'G') {
    s.cells[day] = cell.filter((p) => p !== first && p !== second);
    if (m.outcome === 'G') setCoupons(s, s.coupons + GIFT_COUPONS, 'gift', log);
    if (FRIDGES[s.fridge].warm) addSpoons(s, 1, 'warm', log);
  } else {
    s.cells[day] = cell.filter((p) => p !== second);
    if (m.outcome === 'E') {
      first.power += 1;
      log?.push({ t: 'fed', ...who(first, day), from, to: first.power });
    } else {
      first.power += second.power + 1;
      first.parts = [...first.parts, ...second.parts];
      log?.push({ t: 'merge', ...who(first, day), from, to: first.power, parts: first.parts });
    }
  }
  return true;
}

// ---------- воскресенье ----------

function startSunday(s: State, log: Log): void {
  s.phase = 'boss';
  const cell = s.cells[SUNDAY]!;
  s.extraHits = brunchHits(s);
  const year = s.week === WEEKS ? yearBosses(s) : [];
  if (!cell.length && !year.length) {
    s.boss = null;
    log?.push({ t: 'rest' });
    addNerves(s, 2, 'rest', log);
    return;
  }
  if (year.length) log?.push({ t: 'year', bosses: topOf(s.stats), power: yearPower(s) });
  const from: BossPart[] = [...cell.map((p) => ({ id: p.id, code: p.code, power: p.power, parts: p.parts })), ...year].sort((a, b) => b.power - a.power);
  const power = from.reduce((sum, p) => sum + p.power, 0);
  s.cells[SUNDAY] = [];
  s.boss = { power, max: power, coupons: 0, from };
  log?.push({ t: 'boss', power, from });
}

/** Три самых больших босса захода возвращаются половиной силы. */
const yearBosses = (s: State): BossPart[] => {
  const parts = yearParts(s);
  return topOf(s.stats).map((b, i) => ({ id: s.nextId++, code: b.codes[0]!, power: parts[i]!, parts: b.codes }));
};

const isExact = (s: State): boolean => has(s, 'perfect') && hitsLeft(s) === 0;

/** Фейерверк: босс слабеет сразу на десять, купонов за это нет. */
function launch(s: State, log: Log): void {
  const boss = s.boss!, from = boss.power;
  boss.power = Math.max(0, from - FIREWORK);
  log?.push({ t: 'firework', from, to: boss.power });
  if (boss.power === 0) log?.push({ t: 'bossDown', power: boss.max, exact: isExact(s) });
}

function hitBoss(s: State, log: Log): void {
  const boss = s.boss!;
  // Вилки и завтрак годятся только для босса, поэтому уходят раньше ложек.
  const kind = s.forks > 0 ? 'fork' : s.extraHits > 0 ? 'brunch' : 'spoon';
  if (kind === 'fork') s.forks--;
  else if (kind === 'brunch') s.extraHits--;
  else s.spoons--;
  boss.power--;
  boss.coupons++;
  log?.push({ t: 'bossHit', from: boss.power + 1, to: boss.power, with: kind });
  if (boss.power === 0) log?.push({ t: 'bossDown', power: boss.max, exact: isExact(s) });
}

/** Побежденный босс встает в тройку самых больших; при равной силе раньше тот, что раньше побежден. */
function remember(s: State, b: TopBoss): void {
  const { stats } = s;
  stats.top = [...topOf(stats), b].sort((x, y) => y.power - x.power).slice(0, 3);
  if (!stats.best || b.power > stats.best.power) stats.best = b;
}

function endSunday(s: State, log: Log): void {
  const boss = s.boss;
  if (boss && boss.power === 0) {
    s.stats.bosses++;
    remember(s, { power: boss.max, week: s.week, codes: [...new Set(boss.from.map((p) => p.code))].slice(0, 3) });
    setCoupons(s, s.coupons + boss.coupons * (isExact(s) ? perfectBy(s) : 1), 'boss', log);
  } else if (boss) {
    setCoupons(s, s.coupons + Math.floor(boss.coupons / 2), 'boss', log);
    const amount = biteOf(s, boss.power);
    log?.push({ t: 'bite', left: boss.power, amount });
    const lost = Math.min(amount, s.nerves);
    if (lost > 0) {
      const grown = boss.from.reduce((n, p) => n + (GROWING.has(KINDS[p.code].nature) ? p.power : 0), 0);
      s.stats.bites = [...(s.stats.bites ?? []), { week: s.week, power: boss.max, hits: boss.max - boss.power, lost, grown }];
    }
    addNerves(s, -amount, 'boss', log);
  }
  s.boss = null;
  s.carry = Math.min(stashMax(s), s.spoons);
  if (s.nerves <= 0) { s.phase = 'lost'; log?.push({ t: 'lose' }); return; }
  s.stats.weeks++;
  if (s.week === WEEKS) { s.phase = 'won'; log?.push({ t: 'win' }); return; }
  if (s.week === HALF) {
    log?.push({ t: 'vacation' });
    setCoupons(s, s.coupons + VACATION_PAY, 'vacation', log);
    addNerves(s, s.maxNerves, 'vacation', log);
  }
  s.phase = 'shop';
  s.shop = isScripted(s) ? { habits: FIRST_SHOP.habits.slice(), foods: FIRST_SHOP.foods.slice(), rerolls: 0 } : makeShelves(s, 0);
}

// ---------- холодильник ----------

function makeShelves(s: State, rerolls: number): { habits: (Habit | null)[]; foods: (Food | null)[]; rerolls: number } {
  const rng = stream(s.seed, STREAM.shop, s.week, rerolls);
  const fresh = shuffle(rng, HABITS.filter((h) => !has(s, h)));
  const foods = shuffle(rng, FOODS);
  // После отпуска слева – своя привычка, но сильнее. Усиливать нечего – и слева новая; новых нет – и справа усиление.
  const better = s.week >= HALF ? shuffle(rng, s.habits.filter((h) => !isUp(s, h))) : [];
  const december = s.week >= FIREWORK_SHOPS.from && s.week <= FIREWORK_SHOPS.to;
  return {
    habits: better.length ? [better[0]!, ...[...fresh, ...better.slice(1)].slice(0, 1)] : fresh.slice(0, 2),
    foods: december ? ['firework', foods[0]!] : foods.slice(0, 2),
    rerolls,
  };
}

function buy(s: State, offer: number, replace: number | undefined, log: Log): void {
  const shop = s.shop!;
  const isHabit = offer < 2;
  const item = (isHabit ? shop.habits[offer] : shop.foods[offer - 2])!;
  pay(s, priceOf(s, item), log);
  if (isUpgrade(s, item)) {
    s.up = [...(s.up ?? []), item as Habit];
    shop.habits[offer] = null;
    log?.push({ t: 'bought', offer, item, replaced: null, up: true });
    return;
  }
  const put = <T extends Habit | Food>(list: T[], x: T, max: number): { list: T[]; replaced: T | null } => {
    if (list.length < max) return { list: [...list, x], replaced: null };
    return { list: list.map((y, i) => (i === replace ? x : y)), replaced: list[replace!]! };
  };
  let replaced: Habit | Food | null;
  if (isHabit) {
    const r = put(s.habits, item as Habit, MAX_HABITS);
    s.habits = r.list; replaced = r.replaced; shop.habits[offer] = null;
    // Заменил усиленную – усиление пропало.
    if (s.up) s.up = s.up.filter((h) => h !== replaced);
  } else {
    const r = put(s.foods, item as Food, MAX_FOODS);
    s.foods = r.list; replaced = r.replaced; shop.foods[offer - 2] = null;
  }
  log?.push({ t: 'bought', offer, item, replaced });
}

/** Накопилось за лето: четыре разных растущих дела сентября со вторника по пятницу. Удваивающихся нет: к пятнице они вырастали до сотни. */
function pileUp(s: State): void {
  const codes = themesOf(s.themes, s.week).flatMap((t) => KINDS_BY_THEME[t]).filter((c) => KINDS[c].nature === 'plus1' || KINDS[c].nature === 'plus2');
  shuffle(stream(s.seed, STREAM.summer), codes).slice(0, SUMMER.powers.length).forEach((code, i) => {
    s.cells[i + 1] = [{ id: s.nextId++, code, power: SUMMER.powers[i]!, age: SUMMER.age, sticker: null, parts: [code], fresh: false, iced: false }];
  });
}

function newWeek(s: State, log: Log): void {
  const f = FRIDGES[s.fridge];
  s.week++;
  s.day = 0;
  s.phase = 'morning';
  s.shop = null;
  s.spoons = s.weekSpoons = weekSpoons(s);
  s.debt = 0;
  s.carry = 0;
  s.forks = f.forks;
  s.extraHits = 0;
  if ((s.week - 1) % 4 === 0) {
    log?.push({ t: 'month', month: monthOf(s.week) });
    addNerves(s, 3, 'month', log);
  }
  if (s.week === HALF + 1) pileUp(s);
  log?.push({ t: 'week', week: s.week });
}

/** «Начать март заново»: чекпойнт месяца, нервов не меньше 6, ложек в неделю больше с каждым повтором. Открытые пары не забываются. */
export function retryMonth(checkpoint: State, journal: readonly string[]): State {
  const c = clone(checkpoint);
  c.nerves = Math.min(c.maxNerves, Math.max(6, c.nerves));
  c.journal = [...new Set([...c.journal, ...journal])];
  c.boost = nextBoost(checkpoint);
  const more = c.boost - (checkpoint.boost ?? 0);
  c.spoons += more;
  c.weekSpoons += more;
  return c;
}
export const isMonthStart = (s: State): boolean => s.phase === 'morning' && s.day === 0 && (s.week - 1) % 4 === 0;
