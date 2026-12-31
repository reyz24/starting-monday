// Бумажный календарь на кольцах: колонки плавно меняют ширину, прошедшие дни зачеркнуты маркером.
import { Container, Graphics, NineSliceSprite, type Sprite } from 'pixi.js';
import { T } from '../i18n/index.ts';
import type { MarkKey, Marks } from '../core/marks.ts';
import { piece, ui } from './assets.ts';
import { ease, lerp, tween } from './juice.ts';
import { CAL, columns, type Rect } from './layout.ts';
import { cached, paint, setLabel, sprite, textTexture } from './text.ts';

const DAY = { paper: 0xfffbf0, today: 0xffefb0, sunday: 0xffe3df, sick: 0xffe3df, sickNow: 0xffd8a6, frost: 0xc8ebfb, line: 0xe9ddc4, past: 0xb9af9c, now: 0xffc22e, next: 0x2ec4e6, sun: 0xff4b4b, cross: 0xff4b4b, crossA: 0.85, text: '#ffffff', textNow: '#4a2f00' };
const NIGHT = { paper: 0x1c2456, today: 0x1c2456, sunday: 0x3a1f55, sick: 0x3a1f55, sickNow: 0x3a1f55, frost: 0x1d3f74, line: 0x33408c, past: 0x2a3373, now: 0x38428a, next: 0x2f3a80, sun: 0x6a2a66, cross: 0x7a2f6b, crossA: 0.5, text: '#8f9be0', textNow: '#8f9be0' };

export const dashed = (w: number, h: number) => cached(`dash|${w}|${h}`, () => paint(w + 12, h + 12, w / 2 + 6, h / 2 + 6, (g) => {
  g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 16); g.fillStyle = 'rgba(155,92,246,.14)'; g.fill();
  g.setLineDash([16, 11]); g.strokeStyle = '#9B5CF6'; g.lineWidth = 6; g.stroke();
}, 1.5));

const MARKS: [MarkKey, picture: string, size: number][] = [['clock', 'clock', 0.8], ['sick', 'thermo', 0.62], ['frost', 'snow', 0.72]];

export class Calendar extends Container {
  /** Колонки, как они нарисованы сейчас. */
  cols: Rect[] = columns(0);
  today = 0;
  /** Насколько дорисован крест последнего прошедшего дня. */
  private cross = 1;
  private readonly g = new Graphics();
  private readonly marks = new Graphics();
  private readonly heads: Sprite[] = [];
  private readonly nods = [0, 0, 0, 0, 0, 0, 0];
  private night = false;
  private lit = -1;
  readonly glow: Sprite;
  private readonly rings = new Container();
  /** Магниты пометок недели на верхнем крае. */
  private readonly magnets = {} as Record<MarkKey, Sprite>;
  private week: Marks = { clock: null, sick: null, frost: null };

  constructor() {
    super();
    const p = piece('ui', 'soft');
    const shadow = new NineSliceSprite({ texture: p.texture, leftWidth: 30, rightWidth: 30, topHeight: 30, bottomHeight: 30 });
    shadow.tint = 0x12233f; shadow.alpha = 0.36;
    // Кадр тени мельче единиц поля: рисуем в его пикселях и растягиваем.
    const k = 1 / 0.6;
    shadow.scale.set(k);
    shadow.width = (CAL.w + 60) / k; shadow.height = (CAL.h + 60) / k;
    shadow.position.set(CAL.x - 24, CAL.y - 16);
    this.addChild(shadow, this.g, this.marks);
    for (let i = 0; i < 7; i++) { const s = sprite(textTexture('', { size: 24, color: '#ffffff' })); this.heads.push(s); this.addChild(s); }
    for (let i = 0; i < 31; i++) { const r = ui('ring'); r.position.set(90 + i * 48.4, 200); this.rings.addChild(r); }
    this.addChild(this.rings);
    for (const [key, picture, size] of MARKS) { const s = this.magnets[key] = ui(picture); s.scale.set(s.scale.x * size); s.visible = false; this.addChild(s); }
    this.glow = sprite(dashed(180, 434));
    this.glow.visible = false;
    this.addChild(this.glow);
    this.draw();
  }

  /** Перейти к дню: колонки едут, вчерашний день зачеркивается. */
  async go(day: number, instant = false): Promise<void> {
    const from = this.cols, to = columns(day);
    const back = day < this.today;
    this.today = day;
    if (instant) { this.cols = to; this.cross = 1; this.draw(); return; }
    this.cross = back ? 1 : 0;
    await tween(420, (k) => {
      this.cols = to.map((r, i) => ({ ...r, x: lerp(from[i]!.x, r.x, k), w: lerp(from[i]!.w, r.w, k) }));
      this.cross = back ? 1 : k;
      this.draw();
    }, ease.inOut);
  }

  setNight(on: boolean): void {
    this.night = on;
    this.rings.tint = on ? 0x5a63b0 : 0xffffff;
    for (const s of Object.values(this.magnets)) s.tint = on ? 0x8f98dd : 0xffffff;
    this.draw();
  }
  /** Пометки новой недели. */
  setMarks(m: Marks): void {
    if (MARKS.every(([key]) => m[key] === this.week[key])) return;
    this.week = m;
    this.draw();
  }
  /** Где висит пометка; null – ее нет или она уже прошла. Мороз кончается, когда его день настал. */
  markAt(key: MarkKey): { x: number; y: number } | null {
    const day = this.week[key];
    if (day === null || (key === 'frost' ? this.today >= day : this.today > day)) return null;
    const r = this.cols[day]!, right = r.x + r.w;
    // Будильник – на границе двух дней; остальные у правого края своего дня и уступают ему место.
    return key === 'clock' ? { x: right, y: 226 } : { x: right - (this.week.clock === day ? 62 : 27), y: 206 };
  }
  /** Подсветить заголовок дня: туда светит лампа. */
  light(day: number): void { if (this.lit !== day) { this.lit = day; this.draw(); } }
  /** Клетка качнула головой: сюда нельзя. */
  nod(day: number): void { void tween(320, (k) => { this.nods[day] = Math.sin(k * Math.PI * 5) * 9 * (1 - k); this.draw(); }, ease.linear); }

  redraw(): void { this.draw(); }

  private draw(): void {
    const c = this.night ? NIGHT : DAY;
    const { g, marks, cols } = this;
    g.clear(); marks.clear();
    g.moveTo(66, 200).lineTo(1550, 200).lineTo(1550, 700);
    // Рваный низ бумаги.
    const waves = [[-60, 10, -120, 2], [-60, 8, -130, 2], [-75, 8, -150, 0], [-80, 8, -160, 2], [-85, 4, -170, -2], [-90, 4, -180, 2], [-75, 2, -150, -1], [-80, 3, -160, 2], [-70, 2, -140, -2], [-62, 2, -124, 1]];
    let x = 1550, y = 700;
    for (const [cx, cy, ex, ey] of waves) { g.quadraticCurveTo(x + cx!, y + cy! + 6, Math.max(66, x + ex!), y + ey!); x += ex!; y += ey!; }
    g.lineTo(66, 700).closePath().fill(c.paper);
    cols.forEach((r, d) => {
      const dx = this.nods[d]!;
      const sick = d === this.week.sick, now = d === this.today;
      if (now && this.today < 6) g.rect(r.x, 250, r.w, 448).fill(sick ? c.sickNow : c.today);
      else if (d > this.today && (sick || d === this.week.frost)) g.rect(r.x, 250, r.w, 448).fill(sick ? c.sick : c.frost);
      if (d === 6) g.rect(r.x, 250, r.w, 448).fill(c.sunday);
      g.rect(r.x, 200, r.w + 0.5, 50).fill(d < this.today ? c.past : d === this.today ? c.now : d === 6 ? c.sun : c.next);
      if (d > 0) g.moveTo(r.x, 250).lineTo(r.x, 696).stroke({ color: c.line, width: 3 });
      if (d < this.today) {
        const k = d === this.today - 1 ? this.cross : 1;
        const a = Math.min(1, k * 2), b = Math.max(0, k * 2 - 1);
        const cx = r.x + r.w / 2, hw = Math.min(19, r.w * 0.3);
        if (a > 0) marks.moveTo(cx - hw, 280).lineTo(cx - hw + 2 * hw * a, 280 + 386 * a);
        if (b > 0) marks.moveTo(cx + hw, 280).lineTo(cx + hw - 2 * hw * b, 280 + 386 * b);
        marks.stroke({ color: c.cross, width: 9, alpha: c.crossA, cap: 'round' });
      }
      const long = r.w > 120;
      const text = now && long && !this.night ? T.today(T.days[d]!) : long ? T.days[d]! : T.short[d]!;
      const s = this.heads[d]!;
      setLabel(s, textTexture(text, { size: now && long ? 27 : 24, color: d === this.lit ? '#ffffff' : now ? c.textNow : c.text }));
      s.position.set(r.x + r.w / 2 + dx, 225);
      s.scale.set(Math.min(1, (r.w - 10) / s.texture.width));
    });
    for (const [key] of MARKS) {
      const at = this.markAt(key), s = this.magnets[key];
      s.visible = !!at;
      if (at) s.position.set(at.x, at.y);
    }
  }
}
