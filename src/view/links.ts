// Знакомства на дверце: знак у головы, дуги к знакомым, сплошная линия у тех, кто сойдется этой ночью. Кого соединять, решает core/links.ts.
import { Container, Graphics, type Sprite } from 'pixi.js';
import { linksOf, type Link } from '../core/links.ts';
import type { MeetingOutcome, State } from '../core/types.ts';
import { ui } from './assets.ts';
import type { Card } from './card.ts';
import { ICONS, type Door } from './door.ts';
import { Spring, clamp, clock } from './juice.ts';
import { drawFriend, onBow, type Bow, type P } from './marks.ts';
import { sheetOpen } from './sheets.ts';
import { cached, paint, setLabel, sprite } from './text.ts';

const R = 22, ICON = 27, TOP = 214, FAR = 90;
const LINE = 0x9b5cf6, DASH = 4.5, GAP = 7.2;

/** Знак у головы: «?», пока пара не открыта, потом значок исхода. */
export const friendMark = (known: boolean) => cached(`friend|${known}`, () => paint(60, 62, 30, 28, (g) => drawFriend(g, 0, 0, R, known)));

/** Значок исхода не больше size по длинной стороне. */
export function outcomeIcon(o: MeetingOutcome, size: number): Sprite {
  const s = ui(ICONS[o]);
  s.scale.set(s.scale.x * size / Math.max(s.width, s.height));
  s.anchor.set(0.5);
  return s;
}

class Mark {
  readonly root = new Container();
  /** Выскакивает, когда дело встало на место. */
  readonly on = new Spring(0, 4.6, 0.55);
  readonly big = new Spring(1, 4.6, 0.5);
  size = 1;
  private readonly face = sprite(friendMark(false));
  private icon: Sprite | null = null;
  private shows: MeetingOutcome | null = null;
  constructor(parent: Container) { this.root.addChild(this.face); this.root.scale.set(0); parent.addChild(this.root); }
  get outcome(): MeetingOutcome | null { return this.shows; }
  show(o: MeetingOutcome | null): void {
    if (o === this.shows) return;
    this.shows = o;
    setLabel(this.face, friendMark(!!o));
    this.icon?.destroy(); this.icon = null;
    if (o) { this.icon = outcomeIcon(o, ICON); this.root.addChild(this.icon); }
  }
  /** Радиус на поле: дуга начинается от края. */
  get r(): number { return R * this.root.scale.x; }
}

export class Links {
  readonly root = new Container();
  private readonly door: Door;
  private readonly lines = new Graphics();
  private readonly layer = new Container();
  private readonly marks = new Map<number, Mark>();
  private list: Link[] = [];
  private last: State | null = null;
  private focus = -1;
  /** Подсказка говорит об этой паре: знаки показывают ее исход. */
  pair: Link | null = null;

  constructor(door: Door) {
    this.door = door;
    this.root.addChild(this.lines, this.layer);
  }

  /** Связи текущего состояния: считаются один раз на состояние, а не каждый кадр. */
  get all(): Link[] {
    const s = this.door.state;
    if (s !== this.last) { this.last = s; this.list = linksOf(s); }
    return this.list;
  }
  of(id: number): Link[] { return this.all.filter((l) => l.a === id || l.b === id); }
  spot(id: number): P | null { const m = this.marks.get(id); return m && this.root.visible ? { x: m.root.x, y: m.root.y } : null; }

  update(dt: number): void {
    const { door } = this, { all } = this;
    this.root.visible = door.state.phase === 'day' && !door.playing && !door.isNight && !sheetOpen();
    if (!this.root.visible) { for (const m of this.marks.values()) m.on.set(0); this.focus = -1; return; }

    const ids = new Set(all.flatMap((l) => [l.a, l.b]));
    for (const [id, m] of this.marks) if (!ids.has(id) || !door.cards.has(id)) { m.root.destroy({ children: true }); this.marks.delete(id); }

    const card = door.held ?? door.pointed, near = card ? this.of(card.id) : [];
    const mate = (l: Link): number => (l.a === card!.id ? l.b : l.a);
    if ((card?.id ?? -1) !== this.focus) {
      this.focus = card?.id ?? -1;
      // Знакомые один раз подпрыгивают: «это я».
      if (!clock.still) for (const l of near) { const c = door.cards.get(mate(l)); if (c && !c.held && !c.gone) c.y.v = -330; }
    }

    for (const id of ids) {
      const c = door.cards.get(id);
      if (!c) continue;
      let m = this.marks.get(id);
      if (!m) this.marks.set(id, m = new Mark(this.layer));
      const own = this.of(id), about = card && id !== card.id ? near.find((l) => mate(l) === id) : this.pair && (id === this.pair.a || id === this.pair.b) ? this.pair : undefined;
      m.show(about ? about.outcome : own.some((l) => !l.outcome) ? null : own[0]!.outcome);
      const lit = !card || id === card.id ? near.length > 0 || !card : !!about;
      this.put(m, c, dt, !!card && lit, lit);
    }
    this.draw(card, near);
  }

  /** Справа у головы; в маленькой клетке знак не мельчает. */
  private put(m: Mark, c: Card, dt: number, big: boolean, lit: boolean): void {
    const k = c.k.x, b = c.box, down = c.held || Math.abs(c.y.x - c.y.to) < 14;
    if (c.gone || !c.root.visible) m.on.set(0); else if (down) m.on.to = 1;
    m.big.to = big ? 1.3 : 1;
    m.size = clamp(0.64 + k * 0.4, 0.82, 1.1);
    m.root.position.set(c.x.x + clamp((b[0] + b[2]) * 0.62, 34, 92) * k, c.y.x + (b[1] + 14) * k);
    m.root.scale.set(Math.max(0, m.on.step(dt)) * m.size * m.big.step(dt));
    m.root.rotation = big && !clock.still ? Math.sin(clock.now * 5) * 0.11 : 0;
    m.root.alpha += ((lit ? 1 : 0.3) - m.root.alpha) * Math.min(1, dt * 14);
    if (big && m.root.parent) m.root.parent.addChild(m.root);
  }

  /** Между соседями по горизонтали дуга идет верхом, между теми, кто друг над другом, – справа, мимо лиц. */
  private bow(a: P, b: P): Bow {
    const [from, to] = a.x <= b.x ? [a, b] : [b, a];
    const d = Math.hypot(to.x - from.x, to.y - from.y), h = clamp(d * 0.32, 44, FAR);
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const via = Math.abs(to.x - from.x) < Math.abs(to.y - from.y) ? { x: mid.x + h, y: mid.y } : { x: mid.x, y: Math.max(mid.y - h, TOP * 2 - mid.y) };
    return { from: a, via, to: b };
  }

  private draw(card: Card | null, near: Link[]): void {
    const g = this.lines.clear();
    for (const l of this.all) {
      const a = this.marks.get(l.a), b = this.marks.get(l.b), mine = near.includes(l);
      if (!a || !b || (!l.tonight && !mine) || a.r < 8 || b.r < 8) continue;
      // Дело в руке еще никуда не легло: обещания нет, есть только «они знакомы».
      const dashed = !l.tonight || !!card?.held, [from, to] = card && l.b === card.id ? [b, a] : [a, b];
      this.arc(g, this.bow(from.root.position, to.root.position), from.r - 2, to.r - 2, dashed, card && !mine ? 0.3 : 1);
    }
  }

  private arc(g: Graphics, bow: Bow, r0: number, r1: number, dashed: boolean, alpha: number): void {
    // Дуга ломаными по длине, без кусков под самими знаками.
    const N = 64, pts: { x: number; y: number; at: number }[] = [];
    let at = 0;
    for (let i = 0; i <= N; i++) {
      const p = onBow(bow, i / N), was = pts.at(-1);
      if (was) at += Math.hypot(p.x - was.x, p.y - was.y);
      pts.push({ ...p, at });
    }
    const end = at - r1;
    if (end <= r0) return;
    const point = (d: number): P => {
      const i = Math.max(1, pts.findIndex((p) => p.at >= d)), a = pts[i - 1]!, b = pts[i]!, k = (d - a.at) / (b.at - a.at || 1);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    };
    const part = (d0: number, d1: number): void => {
      const p = point(d0), q = point(d1);
      g.moveTo(p.x, p.y);
      for (const x of pts) if (x.at > d0 && x.at < d1) g.lineTo(x.x, x.y);
      g.lineTo(q.x, q.y);
    };
    part(r0, end); g.stroke({ width: 11, color: 0xffffff, alpha, cap: 'round', join: 'round' });
    if (!dashed) { part(r0, end); g.stroke({ width: 6, color: LINE, alpha, cap: 'round', join: 'round' }); return; }
    // Пунктир бежит от дела к знакомому.
    const step = DASH + GAP, shift = clock.still ? 0 : (clock.now * 34) % step;
    for (let d = r0 + shift - step; d < end; d += step) { const d0 = Math.max(r0, d), d1 = Math.min(end, d + DASH); if (d1 - d0 > 1) part(d0, d1); }
    g.stroke({ width: 6, color: LINE, alpha, cap: 'round', join: 'round' });
  }

  /** Что нарисовано: для тестов. */
  look(): { marks: { id: number; x: number; y: number; r: number; alpha: number; outcome: MeetingOutcome | null }[]; links: Link[] } {
    if (!this.root.visible) return { marks: [], links: [] };
    return { links: this.all, marks: [...this.marks].map(([id, m]) => ({ id, x: m.root.x, y: m.root.y, r: m.r, alpha: m.root.alpha, outcome: m.outcome })) };
  }
}
