// Стили игры из раздела 10 плана. Бот правит свою копию состояния тем же act, что и игра.
import { HALF, KINDS, MAX_FOODS, MAX_HABITS, PRICES, SUNDAY } from '../core/content.ts';
import { brunchHits, hitsLeft, isUp, yearDue } from '../core/items.ts';
import { hitCost, imagineMarks, marksOf } from '../core/marks.ts';
import { powerBy } from '../core/preview.ts';
import { act, canMove, clone, imagineOnly, legalActions, refuse } from '../core/rules.ts';
import { pick, shuffle, type Rng } from '../core/rng.ts';
import type { Action, Food, GameEvent, Habit, Problem, State } from '../core/types.ts';

export type Style = 'now' | 'later' | 'novice' | 'growth' | 'calc' | 'learner';
export type Log = GameEvent[] | null;

const GROWING = ['double', 'plus2', 'plus1', 'bomb3'];
const LEAVING = new Set(['minus1', 'gone2', 'gift2', 'gift3']);
const today = (s: State): Problem[] => s.cells[s.day]!;
const isGrowing = (p: Problem): boolean => GROWING.includes(KINDS[p.code].nature) && !(KINDS[p.code].nature === 'bomb3' && p.age >= 3);

function hitOut(s: State, p: Problem, log: Log, times = Infinity): boolean {
  while (times-- > 0 && p.power > 0 && s.spoons >= hitCost(s)) act(s, { t: 'hit', id: p.id }, log);
  return p.power <= 0;
}

/** Нужный день, иначе ближайший свободный, иначе воскресенье. */
function put(s: State, p: Problem, want: number, log: Log): void {
  let day = want;
  if (canMove(s, p, s.day, day)) {
    day = SUNDAY;
    for (let d = s.day + 1; d < SUNDAY; d++) if (!canMove(s, p, s.day, d)) { day = d; break; }
    if (canMove(s, p, s.day, day)) day = s.day + 1;
  }
  act(s, { t: 'move', id: p.id, day }, log);
}

/** Сила босса к воскресенью; в последнюю неделю – вместе с тремя боссами года. */
const bossForecast = (s: State): number => s.cells[SUNDAY]!.reduce((sum, p) => sum + powerBy(s, p, SUNDAY), yearDue(s));
const bossHits = (s: State): number => hitsLeft(s) + (s.day < SUNDAY ? brunchHits(s) : 0);

function useFood(s: State, log: Log): void {
  for (let i = s.foods.length - 1; i >= 0; i--) if (s.foods[i] === 'tea' && s.maxNerves - s.nerves >= 2) act(s, { t: 'food', slot: i }, log);
  for (let i = s.foods.length - 1; i >= 0; i--) {
    const food = s.foods[i]!;
    const growing = today(s).filter(isGrowing).sort((a, b) => b.power - a.power);
    const need = growing.reduce((sum, p) => sum + p.power, 0) * hitCost(s);
    // Фейерверк ждет воскресенья.
    if (need <= s.spoons || food === 'tea' || food === 'firework') continue;
    if (food === 'coffee' || food === 'energy') act(s, { t: 'food', slot: i }, log);
    else if (food !== 'ice' || !growing[0]!.iced) act(s, { t: 'food', slot: i, id: growing[0]!.id }, log);
  }
}

/** «Видит рост»: день целиком. */
function growthDay(s: State, log: Log, rng: Rng | null = null): void {
  useFood(s, log);
  if (rng) for (const p of today(s).slice()) if (rng() < 0.15) put(s, p, s.day + 1 + Math.floor(rng() * (SUNDAY - s.day)), log);
  // Конверт сначала вскрывают ударом: что внутри, не видно.
  for (const p of today(s).slice()) if (p.sticker === 'envelope') hitOut(s, p, log, 1);
  const cell = today(s).slice().sort((a, b) => GROWING.indexOf(KINDS[a.code].nature) - GROWING.indexOf(KINDS[b.code].nature) || a.power - b.power);
  for (const p of cell.filter(isGrowing)) if (!hitOut(s, p, log)) put(s, p, s.day + 1, log);
  for (const p of cell.filter((x) => !isGrowing(x) && x.power > 0)) {
    if (LEAVING.has(KINDS[p.code].nature)) {
      let day = SUNDAY;
      for (let d = s.day + 1; d < SUNDAY; d++) if (powerBy(s, p, d) === 0) { day = d; break; }
      put(s, p, day, log);
    } else if (bossForecast(s) + powerBy(s, p, SUNDAY) <= bossHits(s) && !canMove(s, p, s.day, SUNDAY)) put(s, p, SUNDAY, log);
    else if (!hitOut(s, p, log)) put(s, p, s.day + 1, log);
  }
}

function nowDay(s: State, log: Log): void {
  for (const p of today(s).slice().sort((a, b) => a.power - b.power)) if (!hitOut(s, p, log)) put(s, p, s.day + 1, log);
}
function laterDay(s: State, log: Log): void {
  for (const p of today(s).slice()) put(s, p, SUNDAY, log);
}

export function fight(s: State, log: Log): void {
  const boss = s.boss;
  if (boss) {
    // Фейерверк снимает сразу десять, поэтому идет раньше кофе, но только когда ложек не хватает.
    for (let i = s.foods.length - 1; i >= 0; i--) if (s.foods[i] === 'firework' && boss.power > hitsLeft(s)) act(s, { t: 'food', slot: i }, log);
    for (let i = s.foods.length - 1; i >= 0; i--) {
      const f = s.foods[i];
      if ((f === 'coffee' || f === 'energy') && boss.power > hitsLeft(s)) act(s, { t: 'food', slot: i }, log);
    }
    while (boss.power > 0 && hitsLeft(s) > 0) act(s, { t: 'hitBoss' }, log);
  }
  act(s, { t: 'endSunday' }, log);
}

// ---------- «Расчет» и «Ученик» ----------

interface Choice { hits: number; day: number }

function variants(s: State, rng: Rng): Choice[][] {
  const lists = today(s).map((p) => {
    const out: Choice[] = [];
    const need = p.power * hitCost(s);
    if (need <= s.spoons + 1) out.push({ hits: Infinity, day: -1 });
    for (let day = s.day + 1; day <= SUNDAY; day++) {
      if (canMove(s, p, s.day, day)) continue;
      out.push({ hits: 0, day });
      if (p.power > 1 && s.spoons >= hitCost(s)) out.push({ hits: 1, day });
    }
    return out.length ? out : [{ hits: 0, day: s.day + 1 }];
  });
  const total = lists.reduce((n, l) => n * l.length, 1);
  if (total > 130) return Array.from({ length: 170 }, () => lists.map((l) => pick(rng, l)));
  let all: Choice[][] = [[]];
  for (const l of lists) all = all.flatMap((head) => l.map((c) => [...head, c]));
  return all;
}

/** Выполняет вариант; false – ложек или места не хватило. */
function perform(s: State, choice: Choice[], ids: number[], log: Log): boolean {
  for (let i = 0; i < ids.length; i++) {
    const c = choice[i]!;
    const p = today(s).find((x) => x.id === ids[i])!;
    if (c.hits > 0 && !hitOut(s, p, log, c.hits) && c.day < 0) return false;
    if (p.power <= 0) continue;
    if (c.day < 0 || canMove(s, p, s.day, c.day)) return false;
    act(s, { t: 'move', id: p.id, day: c.day }, log);
  }
  return true;
}

const score = (s: State): number => (s.phase === 'lost' ? -40 : 0) + s.nerves + 0.6 * Math.min(5, s.nerves) + 0.25 * s.coupons;

/** Доигрывает неделю стилем «Видит рост» с чужим зерном: будущих дел бот не знает. */
function rollout(from: State, rng: Rng): number {
  const s = clone(from);
  s.seed = Math.floor(rng() * 0x7fffffff);
  act(s, { t: 'endDay' }, null);
  while (s.day < SUNDAY) {
    act(s, { t: 'startDay' }, null);
    growthDay(s, null);
    act(s, { t: 'endDay' }, null);
  }
  act(s, { t: 'startDay' }, null);
  fight(s, null);
  return score(s);
}

function calcDay(s: State, log: Log, rng: Rng, learner: boolean): void {
  useFood(s, log);
  if (!today(s).length) return;
  const ids = today(s).map((p) => p.id);
  // Зерно в прикидках чужое, а пометки недели игрок видит на календаре.
  imagineMarks(marksOf(s));
  if (learner) { const journal = new Set(s.journal); imagineOnly((key) => journal.has(key)); }
  const tried: { choice: Choice[]; after: State; sum: number; n: number }[] = [];
  for (const choice of variants(s, rng)) {
    const after = clone(s);
    if (!perform(after, choice, ids, null)) continue;
    let sum = 0;
    for (let i = 0; i < 3; i++) sum += rollout(after, rng);
    tried.push({ choice, after, sum, n: 3 });
  }
  const mean = (t: { sum: number; n: number }): number => t.sum / t.n;
  tried.sort((a, b) => mean(b) - mean(a));
  const top = tried.slice(0, 10);
  for (const t of top) { for (let i = 0; i < 14; i++) t.sum += rollout(t.after, rng); t.n += 14; }
  imagineOnly(null);
  imagineMarks(null);
  top.sort((a, b) => mean(b) - mean(a));
  if (!top.length) return growthDay(s, log);
  perform(s, (learner && rng() < 0.12 ? pick(rng, top) : top[0]!).choice, ids, log);
}

// ---------- магазин ----------

const WISH: Habit[] = ['ladle', 'early', 'brunch', 'twomin', 'stash', 'thick', 'melt', 'quiet', 'match', 'perfect'];
const SNACKS: Food[] = ['firework', 'energy', 'coffee', 'pelmeni'];
/** Сколько купонов держать на усиление: после отпуска оно важнее второй еды. */
const SAVE_UP = 14;

function shopping(s: State, log: Log): void {
  const buy = (offer: number): boolean => {
    if (refuse(s, { t: 'buy', offer })) return false;
    act(s, { t: 'buy', offer }, log);
    return true;
  };
  for (let rerolls = 0; ; rerolls++) {
    const shop = s.shop!, better = (): boolean => s.week >= HALF && s.habits.some((h) => WISH.includes(h) && !isUp(s, h));
    for (const h of WISH) { const i = shop.habits.indexOf(h); if (i >= 0) buy(i); }
    if (s.maxNerves - s.nerves >= 3 && !s.foods.includes('tea')) { const i = shop.foods.indexOf('tea'); if (i >= 0) buy(2 + i); }
    for (const f of SNACKS) {
      const i = shop.foods.indexOf(f);
      if (i >= 0 && s.coupons - PRICES[f] >= (better() && s.foods.length > 0 ? SAVE_UP : s.habits.length < MAX_HABITS ? 4 : 0)) buy(2 + i);
    }
    const wants = s.habits.length < MAX_HABITS || s.foods.length < MAX_FOODS || better();
    if (s.coupons < 10 || !wants || rerolls >= 6) break;
    act(s, { t: 'reroll' }, log);
  }
}

function randomShopping(s: State, rng: Rng, log: Log): void {
  for (const offer of shuffle(rng, [0, 1, 2, 3])) if (rng() < 0.7 && !refuse(s, { t: 'buy', offer })) act(s, { t: 'buy', offer }, log);
}

// ---------- ход любого стиля ----------

/** Один шаг захода: утро, день с ночью, воскресенье или магазин. */
export function step(s: State, style: Style, rng: Rng, log: Log): void {
  if (s.phase === 'morning') return act(s, { t: 'startDay' }, log);
  if (s.phase === 'boss') return fight(s, log);
  if (s.phase === 'shop') {
    if (style === 'novice') randomShopping(s, rng, log);
    else if (style !== 'now' && style !== 'later') shopping(s, log);
    return act(s, { t: 'leaveShop' }, log);
  }
  // Обучение первой недели пропускает только нужное действие.
  if (s.tutor < 3) {
    const only: Action = legalActions(s)[0]!;
    act(s, only, log);
    return;
  }
  // Вторник первой недели: среда подсвечена, игрок ставит туда и второе дело.
  if (s.scripted && s.week === 1 && s.day === 1) for (const p of today(s).slice()) put(s, p, 2, log);
  if (style === 'now') nowDay(s, log);
  else if (style === 'later') laterDay(s, log);
  else if (style === 'growth') growthDay(s, log);
  else if (style === 'novice') growthDay(s, log, rng);
  else calcDay(s, log, rng, style === 'learner');
  act(s, { t: 'endDay' }, log);
}

