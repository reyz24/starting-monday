// Обучение: один урок – одна мысль, записка стоит рядом с тем, о чем говорит. Что можно делать в понедельник и вторник, решает ядро, уроки только объясняют.
import { Container, Graphics } from 'pixi.js';
import { FIRST_ARRIVALS, TIPS, type LessonKey, type TipKey } from '../core/firstWeek.ts';
import { KINDS, SUNDAY } from '../core/content.ts';
import { biteOf, yearPower } from '../core/items.ts';
import type { MarkKey } from '../core/marks.ts';
import type { Link } from '../core/links.ts';
import { sundayForecast, tagOf, type Tag } from '../core/preview.ts';
import type { GameEvent, KindCode, Problem, State } from '../core/types.ts';
import { L, fill } from '../i18n/index.ts';
import type { Vars } from '../i18n/lessons.ts';
import { ui } from './assets.ts';
import { openCard } from './cards.ts';
import type { Card, Spot } from './card.ts';
import type { Door } from './door.ts';
import { AMBIENT, busy, clamp, clock, ease, onFrame, tween } from './juice.ts';
import type { Rect } from './layout.ts';
import { Dim, Hand, Note, drawArrow, drawRing, onBow, type Bow, type Gesture, type Oval, type P } from './marks.ts';
import { sheetOpen } from './sheets.ts';
import type { Shop } from './shop.ts';
import { cached, label, magnetText, paint, sprite, textTexture, widthOf } from './text.ts';

interface Place { x: number; /** Середина или low: нижний край на 886. */ y: number | 'low'; w: number }
interface Lesson {
  key: LessonKey | TipKey;
  when(s: State): boolean;
  /** Урок закрыт: игрок сделал то, о чем он говорит, пусть и по-своему. from – состояние, с которым урок открылся. */
  over?(s: State, from: State): boolean;
  main(s: State): string;
  voice?(s: State): string;
  place: Place;
  button?: true;
  /** Что остается ярким. Нет света – это совет, игра слушается как обычно. */
  light?(): Rect[];
  rings?(): Oval[];
  arrow?(n: Rect): Bow | null;
  hand?(): Gesture | null;
  open?(extra: Container): void;
  close?(): void;
}

const LOW = 886;
const FOREST: Oval = { x: 1435, y: 695, rx: 124, ry: 54 };
const SPOONS: Oval = { x: 102, y: 792, rx: 60, ry: 46 }, SPOONS_LIGHT: Rect = { x: 34, y: 706, w: 562, h: 166 };
const EGGS: Oval = { x: 1254, y: 808, rx: 206, ry: 58 }, EGGS_LIGHT: Rect = { x: 1042, y: 752, w: 420, h: 114 };
const SWITCH: Rect = { x: 1457, y: 726, w: 118, h: 148 }, SWITCH_AT: P = { x: 1516, y: 780 };

const clean = (t: string): string => t.replace(/[[\]]/g, '');

export class Tutor {
  private readonly door: Door;
  private readonly offs: (() => void)[] = [];
  private readonly back = new Container();
  private readonly marks = new Container();
  private readonly hand: Hand;
  private readonly helper: Hand;
  private readonly pillRoot = new Container();
  private open: { l: Lesson; from: State; since: number; note: Note; dim: Dim | null; rings: Graphics[]; arrow: Graphics; extra: Container; last: string; tip: boolean } | null = null;
  private quietAt = 0;
  private downAt = 0;
  private tipDay = -1;
  private events: GameEvent[] = [];
  shop: Shop | null = null;

  constructor(door: Door) {
    this.door = door;
    door.signs.addChild(this.back, this.marks, this.pillRoot);
    this.helper = new Hand(this.marks);
    this.hand = new Hand(this.marks);
    this.skipPill();
    door.hush = () => !!this.open || (door.game.teaching && door.state.phase === 'day' && !!this.next());
    door.taught = () => !!this.open && !this.open.tip;
    door.onStray = () => this.open?.note.shudder();
    door.onInfo = () => { if (this.open?.tip) this.close(true); };
    door.onRelabel = () => { if (this.open) this.close(false); this.skipPill(); };
    door.input.onDown = () => { this.downAt = clock.now; if (this.open?.tip) this.close(true); };
    // Под затемнением нажимается только то, что на свету и о чем урок.
    door.zone({
      z: 100, cursor: 'default', hit: (x, y) => !!this.open?.dim && !this.passes(x, y),
      press: (at) => { if (!this.open!.l.button) door.deny('tutor', at.x, at.y - 40); },
      tap: () => this.next_(),
    });
    // Нажатие по самой записке не проваливается на ложки под ней.
    door.zone({ z: 90, cursor: 'default', hit: (x, y) => { const r = this.open && !this.open.dim && this.noteRect; return !!r && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h; }, tap: () => {} });
    window.addEventListener('keydown', this.onKey);
    this.offs.push(onFrame(() => this.update()));
  }
  stop(): void {
    for (const off of this.offs) off();
    window.removeEventListener('keydown', this.onKey);
    this.door.input.onDown = null;
    if (this.open) this.close(false, true);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if ((e.code !== 'Space' && e.code !== 'Enter') || e.repeat || !this.open?.l.button || sheetOpen()) return;
    e.preventDefault();
    this.next_();
  };
  /** «Дальше»: не раньше, чем записку успели увидеть. */
  private next_(): void { if (this.open?.l.button && clock.now - this.open.since >= 0.35) this.close(true); }

  /** Ночью что-то случилось: утром об этом скажут подсказки. */
  tonight(events: GameEvent[]): void { this.events = events; }
  /** Ждет, пока урок покажут и закроют. */
  passed(key: LessonKey): Promise<void> {
    return new Promise((resolve) => { const off = onFrame(() => { if (this.door.game.seen(key)) { off(); resolve(); } }); this.offs.push(off); });
  }

  // ---------- где что ----------

  private get today(): Problem[] { return this.door.state.cells[this.door.state.day]!; }
  private card(code: KindCode, day = this.door.state.day): Card | null {
    const p = this.door.state.cells[day]?.find((x) => x.code === code);
    return (p && this.door.cards.get(p.id)) ?? null;
  }
  private col(a: number, b = a, h = 498): Rect { const { cols } = this.door.cal, l = cols[a]!, r = cols[b]!; return { x: l.x, y: 200, w: r.x + r.w - l.x, h }; }
  private numberRing(c: Card | null): Oval[] { if (!c) return []; const n = c.spots.number; return [{ x: n.x, y: n.y, rx: Math.max(46, n.w / 2 + 22), ry: 44 }]; }
  private tagRing(c: Card | null): Oval[] { if (!c) return []; const t = c.spots.tag; return [{ x: t.x, y: t.y, rx: t.w / 2 + 17, ry: 26 }]; }
  /** Вокруг всего дела; низ кольца выше имени. */
  private bodyRing(c: Card | null): Oval[] { const h = c ? (c.box[3] * c.k.x) / 2 : 0; return c ? [{ x: c.center.x, y: c.center.y - 8, rx: (c.box[2] * c.k.x) / 2 + 20, ry: h + 8 }] : []; }
  /** К бирке: понизу слева от записки, под левый край бирки, потому что имя начинается правее. Записка прямо под биркой – короткая стрелка вверх. */
  private toTag(c: Card | null, n: Rect): Bow | null {
    if (!c) return null;
    const t = c.spots.tag, left = t.x - t.w / 2;
    if (left > n.x - 50) { const x = Math.max(t.x + 34, n.x + 34); return { from: { x, y: n.y - 4 }, via: { x: x - 22, y: n.y - 14 }, to: { x: t.x + 4, y: t.y + 38 } }; }
    const from = { x: n.x - 6, y: n.y + n.h * 0.42 }, to = { x: left - 4, y: t.y + 36 };
    const bow = { from, via: { x: to.x - 8, y: from.y + 16 }, to };
    // На пути другое дело – хватает кольца.
    for (const o of this.door.cards.values()) {
      if (o === c || o.gone || !this.today.some((p) => p.id === o.id)) continue;
      const bad = [o.spots.name, o.spots.tag, o.spots.number].some((r) => { for (let i = 0; i <= 20; i++) if (inside(onBow(bow, i / 20), r, 16)) return true; return false; });
      if (bad) return null;
    }
    return bow;
  }
  private drag(c: Card | null, day: number): Gesture | null {
    if (!c) return null;
    const r = this.door.cal.cols[day]!, h = c.box[3] * c.k.x;
    return { t: 'drag', from: { x: c.center.x + 4, y: c.center.y - h / 2 + (h > 190 ? 8 : -12) }, to: { x: r.x + r.w / 2, y: 430 } };
  }
  private press(c: Card | null): Gesture | null {
    return c && { t: 'press', at: { x: c.center.x + c.box[2] * c.k.x * 0.14, y: c.center.y - c.box[3] * c.k.x * 0.22 } };
  }
  private inCell = (code: KindCode, day: number) => (s: State): boolean => s.phase === 'day' && s.day === day && s.cells[day]!.some((p) => p.code === code);
  private left = (code: KindCode, day: number) => (s: State): boolean => s.day !== day || !s.cells[day]!.some((p) => p.code === code);
  /** Стрелка от записки к выключателю. */
  private toSwitch = (n: Rect): Bow => ({ from: { x: n.x + n.w - 46, y: n.y + n.h + 8 }, via: { x: n.x + n.w + 60, y: 786 }, to: { x: 1446, y: 802 } });

  // ---------- уроки первой недели ----------

  private readonly lessons: Lesson[] = [
    {
      key: 'spoons', button: true, place: { x: 420, y: 540, w: 430 },
      when: (s) => s.phase === 'morning' && s.day === 0,
      main: (s) => fill(L.lessons.spoons.main, { n: s.spoons }), voice: () => L.lessons.spoons.voice,
      light: () => [SPOONS_LIGHT], rings: () => [SPOONS],
      arrow: (n) => ({ from: { x: n.x - 6, y: n.y + n.h * 0.7 }, via: { x: 128, y: n.y + n.h * 0.86 }, to: { x: 108, y: 736 } }),
    },
    {
      key: 'hit', place: { x: 690, y: 430, w: 430 },
      when: (s) => s.phase === 'day' && s.day === 0 && s.tutor === 0 && s.cells[0]!.length === 1, over: (s) => s.tutor !== 0 || s.day > 0,
      main: () => L.lessons.hit.main, voice: () => L.lessons.hit.voice,
      light: () => [this.col(0), SPOONS_LIGHT], rings: () => this.numberRing(this.card('dishes')), hand: () => this.press(this.card('dishes')),
      arrow: (n) => { const [o] = this.numberRing(this.card('dishes')); return o ? { from: { x: n.x - 4, y: n.y + n.h * 0.86 }, via: { x: (n.x + o.x + o.rx) / 2 - 20, y: n.y + n.h * 0.86 }, to: { x: o.x + o.rx + 14, y: o.y - 16 } } : null; },
    },
    {
      key: 'why', button: true, place: { x: 846, y: 'low', w: 484 },
      when: (s) => s.phase === 'day' && s.day === 0 && s.tutor === 1 && s.cells[0]!.length > 0,
      main: (s) => fill(L.lessons.why.main, { left: s.spoons, need: this.need(s) }), voice: () => L.lessons.why.voice,
      light: () => [this.col(0, 5), SPOONS_LIGHT], rings: () => [SPOONS],
      open: (extra) => this.ghosts(extra),
    },
    {
      key: 'tomorrow', place: { x: 1000, y: 530, w: 430 },
      when: (s) => s.phase === 'day' && s.day === 0 && s.tutor === 1 && s.cells[0]!.length > 0, over: (s) => s.tutor !== 1,
      main: () => L.lessons.tomorrow.main, voice: () => L.lessons.tomorrow.voice,
      light: () => { const r = this.col(2, 6); return [this.col(0, 1), { ...r, y: 250, h: 82 }]; },
      hand: () => this.drag(this.card('dentist'), 1),
      arrow: (n) => ({ from: { x: n.x - 6, y: 524 }, via: { x: 668, y: 552 }, to: { x: 562, y: 524 } }),
      open: (extra) => {
        this.door.showForecast(this.card('dentist'));
        const r = this.col(2, 6), t = label(L.lessons.tomorrow.caption, { size: 32, color: '#ffffff', font: 'Caveat', outline: '#6b35c9' });
        t.position.set(r.x + r.w / 2, 360); extra.addChild(t);
      },
      close: () => this.door.showForecast(null),
    },
    {
      key: 'sleep', place: { x: 1080, y: 570, w: 430 },
      when: (s) => s.phase === 'day' && s.day === 0 && !s.cells[0]!.length, over: (s) => s.day !== 0,
      main: () => L.lessons.sleep.main, voice: () => L.lessons.sleep.voice,
      light: () => [SWITCH], hand: () => ({ t: 'switch', at: SWITCH_AT }), arrow: this.toSwitch,
    },
    {
      key: 'grew', button: true, place: { x: 850, y: 380, w: 430 },
      when: (s) => this.inCell('dentist', 1)(s) && this.inCell('mom', 1)(s) && s.tutor === 2,
      main: () => L.lessons.grew.main, voice: () => L.lessons.grew.voice,
      light: () => [this.col(1)], rings: () => { const c = this.card('dentist'); return [...this.numberRing(c), ...this.tagRing(c)]; },
      arrow: (n) => { const [o] = this.numberRing(this.card('dentist')); return o ? { from: { x: n.x - 6, y: n.y + n.h * 0.62 }, via: { x: o.x + 20, y: n.y + n.h * 0.6 }, to: { x: o.x + 4, y: o.y - o.ry - 10 } } : null; },
    },
    {
      key: 'meet', place: { x: 1060, y: 470, w: 430 },
      when: (s) => s.phase === 'day' && s.day === 1 && s.tutor === 2, over: (s) => s.tutor === 3 || s.day !== 1,
      main: () => L.lessons.meet.main, voice: () => L.lessons.meet.voice,
      light: () => [this.col(1, 2)], hand: () => this.drag(this.card('mom') ?? this.card('dentist'), 2),
      arrow: (n) => this.toWednesday(n),
    },
    {
      key: 'meetSecond', place: { x: 1060, y: 470, w: 430 },
      when: (s) => s.phase === 'day' && s.day === 1 && s.cells[1]!.length === 1 && s.cells[2]!.length > 0, over: (s) => !s.cells[1]!.length || s.day !== 1,
      main: () => L.lessons.meetSecond.main,
      light: () => [this.col(1, 2)], hand: () => this.drag(this.card(this.today[0]?.code ?? 'mom'), 2),
      arrow: (n) => this.toWednesday(n),
    },
    {
      key: 'watch', place: { x: 1080, y: 570, w: 330 },
      when: (s) => s.phase === 'day' && s.day === 1 && !s.cells[1]!.length, over: (s) => s.day !== 1,
      main: () => L.lessons.watch.main,
      light: () => [this.col(2), SWITCH], hand: () => ({ t: 'switch', at: SWITCH_AT }), arrow: this.toSwitch,
    },
    {
      key: 'free', button: true, place: { x: 846, y: 'low', w: 484 },
      when: (s) => s.phase === 'day' && s.day === 2 && s.stats.meetings > 0 && s.journal.includes('mom+dentist'),
      main: () => L.lessons.free.main, voice: () => L.lessons.free.voice,
      light: () => [SPOONS_LIGHT], rings: () => [SPOONS],
    },
    this.advice('urgent', 'urgent', 2, () => this.drag(this.card('urgent'), 4)),
    this.advice('gym', 'gym', 2, () => this.drag(this.card('gym'), SUNDAY)),
    {
      key: 'boss', button: true, place: { x: 1000, y: 440, w: 470 },
      when: (s) => s.phase === 'day' && s.day > 0 && s.cells[SUNDAY]!.length > 0,
      main: (s) => fill(L.lessons.boss.main, { boss: sundayForecast(s).power }), voice: () => L.lessons.boss.voice,
      light: () => [this.col(SUNDAY, SUNDAY, 541)], rings: () => [FOREST],
      arrow: (n) => ({ from: { x: n.x + n.w - 82, y: n.y + n.h + 8 }, via: { x: 1262, y: 604 }, to: { x: 1300, y: 682 } }),
    },
    this.advice('rent', 'rent', 3, () => this.press(this.card('rent'))),
    this.advice('router', 'router', 4),
    {
      ...this.advice('guests', 'guests', 5, () => this.drag(this.card('guests'), SUNDAY)),
      main: (s) => fill(L.lessons.guests.main, this.boss(s)),
      voice: (s) => { const b = this.boss(s), { enough, exact, short } = L.lessons.guests; return b.boss < b.spoons ? enough : b.boss === b.spoons ? exact : short; },
      rings: () => (this.door.state.cells[SUNDAY]!.length ? [FOREST] : []),
      arrow: (n) => (this.door.state.cells[SUNDAY]!.length ? { from: { x: n.x + n.w + 6, y: n.y + 44 }, via: { x: 1170, y: 690 }, to: { x: 1298, y: 706 } } : null),
    },
    {
      key: 'nerves', button: true, place: { x: 800, y: 470, w: 484 },
      when: (s) => s.phase === 'day' && s.day === 5 && !s.cells[5]!.length,
      main: () => L.lessons.nerves.main, voice: () => L.lessons.nerves.voice,
      light: () => [EGGS_LIGHT], rings: () => [EGGS],
      arrow: (n) => ({ from: { x: n.x + n.w - 130, y: n.y + n.h + 8 }, via: { x: 1022, y: 660 }, to: { x: 1062, y: 752 } }),
      open: () => { this.door.scare = 2; this.door.drawBossTape(); },
      close: () => { this.door.scare = 0; this.door.drawBossTape(); },
    },
    {
      key: 'fight', place: { x: 282, y: 420, w: 372 },
      when: (s) => s.phase === 'boss' && this.door.mark === 'boss' && !!s.boss && s.boss.power === s.boss.max, over: (s) => s.phase !== 'boss' || !s.boss || s.boss.power < s.boss.max,
      main: () => L.lessons.fight.main, voice: () => L.lessons.fight.voice,
      hand: () => ({ t: 'press', at: { x: 880, y: 455 } }),
    },
    {
      key: 'shop', place: { x: 1402, y: 150, w: 368 },
      when: (s) => s.phase === 'shop' && this.door.mark === 'shop' && !!this.shop, over: (s, from) => s.phase !== 'shop' || s.habits.length + s.foods.length > from.habits.length + from.foods.length,
      main: () => L.lessons.shop.main, voice: () => L.lessons.shop.voice,
      rings: () => (this.shop?.plates ?? []).map((p) => ({ x: p.x, y: p.y, rx: p.w / 2 + 30, ry: 35 })),
      open: () => { if (this.shop) this.shop.note.visible = false; this.door.root.parent!.addChild(this.door.signs); },
      close: () => { if (this.shop && !this.shop.dead) this.shop.note.visible = true; },
    },
  ];

  /** Со среды – советы у бирки: можно сделать по-своему, и игра не спорит. */
  private advice(key: 'urgent' | 'gym' | 'rent' | 'router' | 'guests', code: KindCode, day: number, hand?: () => Gesture | null): Lesson {
    return {
      key, place: { x: 794, y: 'low', w: 396 }, when: this.inCell(code, day), over: this.left(code, day),
      main: () => L.lessons[key].main, voice: () => { const t = L.lessons[key]; return 'voice' in t ? t.voice : ''; },
      rings: () => this.tagRing(this.card(code)), arrow: (n) => this.toTag(this.card(code), n), ...(hand ? { hand } : {}),
    };
  }
  private toWednesday(n: Rect): Bow { const r = this.col(2), x = r.x + r.w + 8, y = n.y + n.h * 0.72; return { from: { x: n.x - 6, y: y - 14 }, via: { x: (n.x + x) / 2, y: y + 14 }, to: { x, y } }; }
  private boss(s: State): { boss: number; spoons: number } {
    const f = sundayForecast(s);
    return { boss: f.power + (s.cells[5]!.find((p) => p.code === 'guests')?.power ?? 0), spoons: f.hits };
  }
  /** Сколько ложек стоят дела, которые уже здесь и еще придут на этой неделе: игрок может сложить сам. */
  private need(s: State): number { return s.cells[0]!.reduce((n, p) => n + p.power, 0) + FIRST_ARRIVALS.slice(1).flat().reduce((n, c) => n + KINDS[c].power, 0); }
  /** Тени будущих дел с ценами: имен нет. */
  private ghosts(extra: Container): void {
    let i = 0;
    FIRST_ARRIVALS.forEach((list, day) => {
      if (!day) return;
      const r = this.door.cal.cols[day]!;
      list.forEach((code, n) => {
        const c = new Container();
        c.position.set(r.x + r.w / 2, list.length > 1 ? 379 + n * 171 : 470);
        c.addChild(sprite(cached('ghost', () => paint(170, 150, 85, 72, (g) => {
          g.shadowColor = 'rgba(18,35,63,.3)'; g.shadowBlur = 14; g.shadowOffsetX = 5; g.shadowOffsetY = 10;
          g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-69, -58, 138, 116, 18); g.fill(); g.shadowColor = 'transparent';
          g.strokeStyle = '#9B5CF6'; g.lineWidth = 4; g.stroke();
        }))));
        const q = sprite(textTexture('?', { size: 46, color: '#D9C8FB', font: 'Rubik' })); q.position.set(-32, 2);
        const spoon = ui('spoon'); spoon.scale.set(spoon.scale.x * 0.62); spoon.position.set(50, 8); spoon.rotation = 0.45;
        const num = sprite(magnetText(String(KINDS[code].power), 52, '#FFC22E')); num.position.set(24, 8);
        c.addChild(q, spoon, num);
        c.scale.set(0);
        extra.addChild(c);
        void tween(90 * i++ + 1, () => {}, ease.linear, AMBIENT).then(() => tween(240, (k) => { if (!c.destroyed) c.scale.set(k); }, ease.back, AMBIENT));
      });
    });
  }

  // ---------- подсказки по случаю ----------

  private tip(key: TipKey, when: (s: State) => boolean, rings: () => Oval[], vars: (s: State) => Vars = () => ({}), more: Partial<Lesson> = {}): Lesson {
    return { key, when, rings, main: (s) => fill(L.tips[key], vars(s)), place: { x: 794, y: 'low', w: 396 }, ...more };
  }
  private readonly all = (f: (p: Problem, day: number) => boolean) => (): Card | null => {
    const { state, cards } = this.door;
    for (let d = state.day; d < 7; d++) for (const p of state.cells[d]!) if (f(p, d)) return cards.get(p.id) ?? null;
    return null;
  };
  private readonly tagged = (t: Tag['t']) => this.all((p) => tagOf(this.door.state, p).t === t);
  private readonly tips: Lesson[] = (() => {
    const day = (s: State): boolean => s.phase === 'day';
    const boom = this.tagged('boom'), gift = this.tagged('gift'), glued = this.all((p) => p.parts.length > 1), undo = this.all((p) => p.fresh);
    const stamp = this.all((p) => p.sticker === 'urgent'), envelope = this.all((p) => p.sticker === 'envelope');
    const eater = this.all((p) => this.events.some((e) => e.t === 'fed' && e.id === p.id));
    const split = this.all((p, d) => d === this.door.state.day && p.power >= 5);
    const gap = (s: State): number => { const f = sundayForecast(s); return f.power - f.hits; };
    // Двое, которых можно свести, а их еще не свели; на обоих знаках кольца.
    const pair = (known: boolean): Link | undefined => this.door.links.all.find((l) => !!l.outcome === known && !l.tonight);
    const both = (known: boolean) => (): Oval[] => { const l = pair(known); return (l ? [l.a, l.b] : []).flatMap((id) => { const p = this.door.links.spot(id); return p ? [{ x: p.x, y: p.y, rx: 34, ry: 32 }] : []; }); };
    const friends = (key: 'question' | 'known'): Lesson => this.tip(key, (s) => day(s) && !!pair(key === 'known'), both(key === 'known'), undefined, { open: () => { this.door.links.pair = pair(key === 'known') ?? null; }, close: () => { this.door.links.pair = null; } });
    const slot = (at: P): Oval[] => [{ x: at.x, y: at.y, rx: 40, ry: 42 }];
    const up = (to: P) => (n: Rect): Bow => { const x = clamp(to.x + 60, n.x + 30, n.x + n.w - 30); return { from: { x, y: n.y - 4 }, via: { x: x - 4, y: n.y - 60 }, to: { x: to.x + 8, y: to.y + 56 } }; };
    const drinks = (s: State): number => s.foods.findIndex((f) => f === 'coffee' || f === 'energy' || f === 'firework');
    const week = (key: MarkKey): Lesson => this.tip(key, (s) => day(s) && !!this.door.cal.markAt(key), () => { const at = this.door.cal.markAt(key); return at ? [{ ...at, rx: 40, ry: 41 }] : []; });
    const starred = (s: State): number => s.habits.findIndex((h) => s.up?.includes(h));
    const list: Record<TipKey, Lesson> = {
      clock: week('clock'), sick: week('sick'), frost: week('frost'),
      star: this.tip('star', (s) => day(s) && starred(s) >= 0, () => { const i = starred(this.door.state); return i < 0 ? [] : slot(this.door.hud.habitAt(i)); }, undefined, { place: { x: 700, y: 360, w: 380 }, arrow: (n) => up(this.door.hud.habitAt(Math.max(0, starred(this.door.state))))(n) }),
      year: this.tip('year', (s) => day(s) && s.week >= 25 && yearPower(s) > 0, () => [{ x: 1206, y: 88, rx: 104, ry: 72 }], (s) => ({ n: yearPower(s) }), { place: { x: 1010, y: 346, w: 396 }, arrow: (n) => ({ from: { x: n.x + n.w * 0.62, y: n.y - 4 }, via: { x: n.x + n.w * 0.62 + 20, y: n.y - 50 }, to: { x: 1196, y: 172 } }) }),
      short: this.tip('short', (s) => day(s) && gap(s) > 0 && biteOf(s, gap(s)) > 0, () => [FOREST], (s) => { const f = sundayForecast(s); return { boss: f.power, spoons: f.hits, n: gap(s), bite: Math.min(s.nerves, biteOf(s, gap(s))) }; }),
      noSpoons: this.tip('noSpoons', (s) => day(s) && s.spoons === 0 && s.cells[s.day]!.length > 0, () => [SPOONS]),
      lastFood: this.tip('lastFood', (s) => s.phase === 'boss' && this.door.mark === 'giveup' && drinks(s) >= 0, () => { const i = drinks(this.door.state); return i < 0 ? [] : slot(this.door.hud.foodAt(i)); }, undefined, { place: { x: 420, y: 440, w: 372 } }),
      lowNerves: this.tip('lowNerves', (s) => day(s) && s.nerves <= 3, () => [EGGS]),
      boom: this.tip('boom', (s) => day(s) && !!boom(), () => this.tagRing(boom()), () => { const c = boom(), t = c && tagOf(this.door.state, c.p); return { n: t?.t === 'boom' ? t.nights : 3 }; }),
      gift: this.tip('gift', (s) => day(s) && !!gift(), () => this.tagRing(gift())),
      stamp: this.tip('stamp', (s) => day(s) && !!stamp()?.spots.stamp, () => { const t = stamp()?.spots.stamp; return t ? [{ x: t.x, y: t.y, rx: t.w / 2 + 18, ry: t.h / 2 + 16 }] : []; }),
      envelope: this.tip('envelope', (s) => day(s) && !!envelope(), () => this.bodyRing(envelope())),
      split: this.tip('split', (s) => day(s) && !!split(), () => this.numberRing(split())),
      question: friends('question'),
      known: friends('known'),
      glued: this.tip('glued', (s) => day(s) && !!glued(), () => this.bodyRing(glued())),
      eaten: this.tip('eaten', (s) => day(s) && !!eater(), () => this.bodyRing(eater())),
      undo: this.tip('undo', (s) => day(s) && !!undo(), () => this.bodyRing(undo())),
      food: this.tip('food', (s) => day(s) && s.foods.length > 0, () => slot(this.door.hud.foodAt(0)), undefined, { place: { x: 1010, y: 346, w: 340 }, arrow: (n) => up(this.door.hud.foodAt(0))(n) }),
      habit: this.tip('habit', (s) => day(s) && s.habits.length > 0, () => slot(this.door.hud.habitAt(0)), undefined, { place: { x: 700, y: 360, w: 380 }, arrow: (n) => up(this.door.hud.habitAt(0))(n) }),
    };
    return TIPS.map((k) => list[k]);
  })();

  // ---------- показ ----------

  /** Первый по порядку урок, который не показан и чье условие выполнено. */
  private next(): Lesson | null {
    const { game, state } = this.door;
    if (!game.teaching) return null;
    return this.lessons.find((l) => !game.seen(l.key) && l.when(state)) ?? null;
  }
  private nextTip(): Lesson | null {
    const { game, state: s } = this.door;
    // Не чаще одной в день и только после учебной недели.
    if (game.teaching || (s.scripted && s.week === 1) || s.week * 10 + s.day === this.tipDay) return null;
    return this.tips.find((l) => !game.seen(l.key) && l.when(s)) ?? null;
  }

  private show(l: Lesson, tip: boolean): void {
    const { door } = this;
    const s = door.state;
    door.hideBubble(); door.hideInfo();
    const lit = l.light?.();
    door.dimmed = !!lit;
    const dim = lit ? new Dim(door.stage, lit) : null;
    if (dim) this.back.addChild(dim);
    const extra = new Container(); this.back.addChild(extra);
    const note = new Note(l.main(s), l.voice?.(s) ?? '', l.place.w, l.button ? L.lessons.next : '');
    note.position.set(l.place.x, l.place.y === 'low' ? LOW - note.h / 2 : l.place.y);
    this.back.addChild(note);
    const arrow = new Graphics(), rings = (l.rings?.() ?? []).map(() => new Graphics());
    this.marks.addChildAt(arrow, 0);
    for (const r of rings) this.marks.addChildAt(r, 0);
    this.open = { l, from: s, since: clock.now, note, dim, rings, arrow, extra, last: '', tip };
    l.open?.(extra);
    if (tip) this.tipDay = s.week * 10 + s.day;
  }

  /** Урок закрыт. Дверцу здесь не пересобираем: на экране уже может идти ночь. */
  private close(done: boolean, now = false): void {
    const o = this.open;
    if (!o) return;
    this.open = null;
    this.door.dimmed = false;
    this.hand.hide();
    if (done) this.door.game.see(o.l.key);
    if (!now) o.l.close?.();
    for (const g of [...o.rings, o.arrow]) g.destroy();
    const gone = (): void => { for (const x of [o.note, o.dim, o.extra]) if (x && !x.destroyed) x.destroy({ children: true }); };
    if (now) return gone();
    void tween(130, (k) => { for (const x of [o.note, o.dim, o.extra]) if (x && !x.destroyed) x.alpha = 1 - k; }, ease.linear, AMBIENT).then(gone);
  }

  private get noteRect(): Rect | null { const n = this.open?.note; return n ? { x: n.x - n.w / 2, y: n.y - n.h / 2, w: n.w, h: n.h } : null; }

  private passes(x: number, y: number): boolean {
    const { door, open } = this;
    if (!open || open.l.button || !open.l.light!().some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) return false;
    if (door.hud.canSleep && x > SWITCH.x && y > SWITCH.y) return true;
    return [...door.cards.values()].some((c) => !c.gone && door.canTouch(c) && c.hits(x, y));
  }

  private update(): void {
    const { door } = this;
    const s = door.state;
    if (door.playing || door.held || busy() > 0 || sheetOpen() || openCard()) this.quietAt = clock.now;
    const quiet = clock.now - this.quietAt;
    this.pillRoot.visible = door.game.teaching && !door.playing && !openCard() && (s.phase === 'day' || s.phase === 'morning') && !door.isNight;
    const o = this.open;
    if (o) {
      if (o.l.over?.(s, o.from)) this.close(true);
      // Дело вернули обратно, и урок больше не о том: уберем, вернется, когда снова будет к месту.
      else if (!o.tip && !o.l.when(s)) this.close(false);
      else if (o.tip ? clock.now - o.since > 9 || door.playing || !!door.held : door.playing) this.close(o.tip);
      else this.draw();
    } else if (quiet >= 0.45) {
      const l = this.next(), t = l ? null : this.nextTip();
      if (l) this.show(l, false); else if (t) this.show(t, true);
    }
    // День пуст, а игрок не знает, что дальше: рука показывает на выключатель.
    const lost = !this.open && door.game.teaching && s.phase === 'day' && !this.today.length ? Math.min(quiet, clock.now - this.downAt) - 4 : -1;
    if (lost > 0) this.helper.show({ t: 'switch', at: SWITCH_AT }, lost); else this.helper.hide();
  }

  /** Кольца, стрелка и рука идут за делом, о котором речь; пока дело в руке, они спрятаны, а записка бледнеет. */
  private draw(): void {
    const o = this.open!, { l } = o, t = clock.now - o.since;
    o.note.sway();
    const away = !!this.door.held;
    o.note.alpha += ((away ? 0.25 : 1) - o.note.alpha) * Math.min(1, clock.dt * 14);
    this.marks.alpha = 1;
    const ovals = l.rings?.() ?? [], bow = l.arrow?.(this.noteRect!) ?? null;
    const grow = (from: number): number => (clock.still ? 1 : clamp((t - from) / 0.35, 0, 1));
    const a = grow(0.25), b = grow(o.rings.length ? 0.6 : 0.25);
    const key = JSON.stringify([away, a, b, ovals.map((r) => [Math.round(r.x), Math.round(r.y)]), bow && [Math.round(bow.to.x), Math.round(bow.to.y)]]);
    if (key !== o.last) {
      o.last = key;
      o.rings.forEach((g, i) => { const r = ovals[i]; if (r && !away) drawRing(g, r, ease.inOut(a)); else g.clear(); });
      if (bow && !away) drawArrow(o.arrow, bow, ease.out(b)); else o.arrow.clear();
    }
    const g = away || t < 0.9 ? null : l.hand?.() ?? null;
    if (g) this.hand.show(g, t - 0.9); else this.hand.hide();
  }

  // ---------- пропуск ----------

  private skipPill(): void {
    this.pillRoot.removeChildren().forEach((c) => c.destroy());
    const text = `${L.lessons.goal.skip}  »`, font = '900 20px Nunito', w = Math.round(widthOf(text, font)) + 36;
    this.pillRoot.addChild(sprite(cached(`skip|${text}`, () => paint(w + 4, 44, w / 2 + 2, 22, (g) => {
      g.fillStyle = 'rgba(12,28,54,.56)'; g.beginPath(); g.roundRect(-w / 2, -19, w, 38, 15); g.fill();
      g.font = font; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, 0, 7);
    }))));
    this.pillRoot.position.set(640, 84);
    if (this.pillZone) return;
    this.pillZone = true;
    this.door.zone({ z: 110, cursor: 'pointer', hit: (x, y) => this.pillRoot.visible && Math.abs(x - 640) < 150 && Math.abs(y - 84) < 34, tap: () => this.skip() });
  }
  private pillZone = false;
  /** Все уроки помечены, ограничения сняты, неделя идет дальше как обычная. */
  skip(): void {
    const { door } = this;
    if (this.open) this.close(false);
    door.game.skip();
    if (door.playing || door.state.phase !== 'day') return;
    door.sync();
    door.say('morning', true);
  }

  /** Что сейчас на экране: для тестов. Все в координатах поля. */
  look(): { key: string; words: number; age: number; tip: boolean; button: boolean; note: Rect | null; hand: Rect | null; rings: Oval[]; bow: P[]; spots: { number: Spot; tag: Spot; name: Spot } | null; text: string } | null {
    const c = openCard();
    if (c) return { key: c.key, words: c.words.split(/\s+/).length, age: clock.now - c.since, tip: false, button: true, note: null, hand: null, rings: [], bow: [], spots: null, text: c.words };
    const o = this.open;
    if (!o) return null;
    const text = clean(`${o.l.main(o.from)} ${o.l.voice?.(o.from) ?? ''}`).trim();
    const about: Partial<Record<string, KindCode>> = { hit: 'dishes', why: 'dentist', tomorrow: 'dentist', grew: 'dentist', meet: 'mom', urgent: 'urgent', gym: 'gym', rent: 'rent', router: 'router', guests: 'guests' };
    const code = o.l.key === 'meetSecond' ? this.today[0]?.code : about[o.l.key], card = code ? this.card(code) : null;
    const bow = o.l.arrow?.(this.noteRect!) ?? null, { number, tag, name } = card?.spots ?? {};
    return {
      key: o.l.key, words: text.split(/\s+/).length, age: clock.now - o.since, tip: o.tip, button: !!o.l.button, note: this.noteRect, hand: this.hand.rect,
      rings: o.l.rings?.() ?? [], bow: bow ? Array.from({ length: 21 }, (_, i) => onBow(bow, i / 20)) : [], spots: number && tag && name ? { number, tag, name } : null, text,
    };
  }
}

const inside = (p: P, r: Spot, pad: number): boolean => Math.abs(p.x - r.x) < r.w / 2 + pad && Math.abs(p.y - r.y) < r.h / 2 + pad;
