// Заход и то, что живет между заходами. Экран спрашивает и выполняет действия только здесь.
import { FIRST_LESSONS } from '../core/firstWeek.ts';
import { decemberRun, mayRun } from '../core/may.ts';
import { apply, isMonthStart, newRun, retryMonth } from '../core/rules.ts';
import {
  META_KEY, RUN_KEY, decodeMeta, decodeRun, encodeMeta, encodeRun, newMeta, safeStore, type Meta, type Store,
} from '../core/save.ts';
import type { Action, FridgeCode, GameEvent, Result, State } from '../core/types.ts';

export type { Meta } from '../core/save.ts';
/** Месяц по ссылке ?from=may или ?from=december: все в памяти вкладки, настоящее сохранение не читается и не меняется. */
const DEMOS = { may: mayRun, december: decemberRun };
const from = new URLSearchParams(location.search).get('from');
const DEMO = from === 'may' || from === 'december' ? from : null;
const store: Store = DEMO ? { getItem: () => null, setItem: () => {}, removeItem: () => {} } : safeStore(() => window.localStorage);
const GALLERY_MAX = 60;

export class Game {
  state!: State;
  checkpoint!: State;
  meta: Meta;
  /** Есть заход, который можно продолжить. */
  hasRun = false;
  /** Сохранение было, но не прочиталось. */
  broken = false;
  /** Холодильник, который только что открылся: экран покажет и забудет. */
  unlocked: FridgeCode | null = null;

  readonly demo = DEMO;

  constructor() {
    if (DEMO) {
      this.state = this.checkpoint = DEMOS[DEMO]();
      this.meta = { ...newMeta(), runs: 1, journal: this.state.journal.slice(), lessons: [...FIRST_LESSONS] };
      this.hasRun = true;
      return;
    }
    this.meta = decodeMeta(store.getItem(META_KEY));
    const text = store.getItem(RUN_KEY);
    const saved = decodeRun(text);
    this.broken = !!text && !saved;
    if (saved && saved.state.phase !== 'won' && saved.state.phase !== 'lost') {
      this.state = saved.state;
      this.checkpoint = saved.checkpoint;
      this.hasRun = true;
    }
  }

  /** Обучение это уже показывало. */
  seen(key: string): boolean { return this.meta.lessons.includes(key); }
  see(...keys: string[]): void {
    this.meta.lessons = [...new Set([...this.meta.lessons, ...keys])];
    this.saveMeta();
  }
  /** Идет учебная неделя: говорят уроки, лишнее спрятано. */
  get teaching(): boolean { const s = this.state; return s.scripted && s.week === 1 && !this.seen('card') && !this.seen('skip'); }
  /** «Пропустить обучение»: уроки помечены, ограничения сняты, неделя идет дальше. */
  skip(): void {
    this.state = { ...this.state, tutor: 3 };
    this.see(...FIRST_LESSONS, 'skip');
    this.save();
  }
  /** «Пройти обучение заново». */
  relearn(): void { this.meta.lessons = []; this.saveMeta(); this.start(); }

  start(fridge: FridgeCode = this.meta.fridge, seed = (Math.random() * 0x7fffffff) | 0): void {
    const scripted = !this.seen('card') && !this.seen('skip');
    // Первую неделю могли бросить посередине: новый учебный заход начинается с первого урока.
    if (scripted) this.meta.lessons = this.meta.lessons.filter((k) => !(FIRST_LESSONS as readonly string[]).includes(k));
    this.state = newRun(seed, scripted ? 'yours' : fridge, { calm: this.meta.settings.calm, scripted, journal: this.meta.journal });
    this.checkpoint = this.state;
    this.meta.runs++;
    this.hasRun = true;
    this.broken = false;
    this.saveMeta();
    this.save();
  }

  retry(): void {
    this.state = this.checkpoint = retryMonth(this.checkpoint, this.meta.journal);
    // Уроки уже показаны, без них запреты первых дней непонятны.
    if (this.state.scripted && !this.teaching) this.state = this.checkpoint = { ...this.state, tutor: 3 };
    this.hasRun = true;
    this.save();
  }

  do(action: Action): Result {
    const r = apply(this.state, action);
    if (r.refused) return r;
    this.state = r.state;
    this.learn(r.events);
    if (isMonthStart(this.state) && this.state.week > this.checkpoint.week) this.checkpoint = this.state;
    if (this.state.phase === 'won' || this.state.phase === 'lost') this.hasRun = false;
    this.save();
    return r;
  }

  /** Журнал, галерея и холодильники сохраняются сразу, даже если заход бросили. */
  private learn(events: GameEvent[]): void {
    let changed = false;
    for (const e of events) {
      if (e.t === 'meet' && !this.meta.journal.includes(e.key)) { this.meta.journal.push(e.key); changed = true; }
      if (e.t === 'month') {
        // Холодильники открывают только апрель и май; осенью открывать уже нечего.
        const f = ([null, 'student', 'granny'] as const)[e.month];
        if (f && !this.meta.fridges.includes(f)) { this.meta.fridges.push(f); this.unlocked = f; changed = true; }
      }
      if (e.t === 'bossDown' && this.state.boss) {
        this.meta.gallery.unshift({ from: this.state.boss.from, power: e.power, week: this.state.week });
        this.meta.gallery.length = Math.min(this.meta.gallery.length, GALLERY_MAX);
        changed = true;
      }
      if (e.t === 'win') { this.meta.wins++; changed = true; }
    }
    if (changed) this.saveMeta();
  }

  save(): void {
    if (this.hasRun) store.setItem(RUN_KEY, encodeRun({ state: this.state, checkpoint: this.checkpoint }));
    else store.removeItem(RUN_KEY);
  }
  saveMeta(): void { store.setItem(META_KEY, encodeMeta(this.meta)); }

  reset(): void {
    const { settings } = this.meta;
    this.meta = { ...newMeta(), settings };
    this.hasRun = false;
    store.removeItem(RUN_KEY);
    this.saveMeta();
  }

  /** Только для отладки. */
  load(s: State): void { this.state = s; this.checkpoint = s; this.hasRun = true; this.save(); }
}
