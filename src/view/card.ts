// Дело на дверце: персонаж, тень, цифра, бирка, имя, наклейки.
import { Container, type Sprite } from 'pixi.js';
import { KINDS, THEMES, formOf } from '../core/content.ts';
import { problemName } from '../core/names.ts';
import { tagOf, type Tag } from '../core/preview.ts';
import type { Problem, State } from '../core/types.ts';
import { T, lang } from '../i18n/index.ts';
import { Actor, shadowOf } from './actor.ts';
import { castInfo, ui } from './assets.ts';
import { sfx } from './audio.ts';
import { Spring, clamp, clock, shake, tween } from './juice.ts';
import { growOf, type Body, type Slot } from './layout.ts';
import type { Particles } from './particles.ts';
import { cached, glowText, label, magnetText, paint, setLabel, sprite, tape, textTexture, widthOf } from './text.ts';

export const powerColor = (n: number): string => (n >= 16 ? '#8A3FFC' : n >= 8 ? '#FF4B3E' : n >= 4 ? '#FFB81F' : '#2FBF6B');
export const themeColors = (code: Problem['code']): string[] => {
  const c = THEMES[KINDS[code].theme].color;
  return [c, c, '#FFFFFF', '#FFE45C'];
};

export function tagText(t: Tag): string {
  switch (t.t) {
    case 'plus': return T.tags.plus(t.n);
    case 'minus': return T.tags.minus(t.n);
    case 'leaves': return T.tags.leaves(t.nights);
    case 'boom': return T.tags.boom(t.nights);
    case 'gift': return T.tags.gift(t.nights);
    default: return T.tags[t.t];
  }
}
export const tagTexture = (text: string) => cached(`tag|${text}`, () => {
  const w = Math.max(43, widthOf(text, '900 21px Nunito') + 24);
  return paint(w + 20, 54, w / 2 + 10, 25, (g) => {
    g.shadowColor = 'rgba(18,35,63,.35)'; g.shadowBlur = 12; g.shadowOffsetX = 4; g.shadowOffsetY = 8;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w / 2, -15, w, 30, 9); g.fill(); g.shadowColor = 'transparent';
    g.font = '900 21px Nunito'; g.textAlign = 'center'; g.fillStyle = '#5b4a86'; g.fillText(text, 0, 7.5);
  });
});
const stamp = (text: string) => cached(`stamp|${text}`, () => {
  const w = widthOf(text, '900 24px Rubik') + 30;
  return paint(w + 24, 70, w / 2 + 12, 32, (g) => {
    g.shadowColor = 'rgba(18,35,63,.35)'; g.shadowBlur = 12; g.shadowOffsetX = 4; g.shadowOffsetY = 8;
    g.fillStyle = '#FF2E4D'; g.beginPath(); g.roundRect(-w / 2, -20, w, 40, 8); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([9, 5]); g.beginPath(); g.roundRect(-w / 2 + 5, -15, w - 10, 30, 5); g.stroke();
    g.font = '900 24px Rubik'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, 0, 8.5);
  });
});

const ENVELOPE: [number, number, number, number] = [-90, -56, 180, 118];

/** Середина и размеры надписи на поле. */
export interface Spot { x: number; y: number; w: number; h: number }

export class Card {
  readonly id: number;
  p: Problem;
  /** Сила, которую видит игрок: догоняет настоящую, когда долетит ложка. */
  shown: number;
  readonly root = new Container();
  /** Цифра, бирка и имя: лежат выше всех соседей, в тесной клетке их не закрывают. */
  readonly top = new Container();
  /** Персонаж и все, что гнется вместе с ним. */
  readonly bodyLayer = new Container();
  actor: Actor | null = null;
  shadow: Sprite;
  readonly x = new Spring(0, 3.2, 0.62);
  readonly y = new Spring(0, 3.2, 0.62);
  readonly k = new Spring(1, 3.6, 0.62);
  readonly lift = new Spring(0, 5, 0.8);
  /** Куда падает тень: от света. */
  fall: [number, number] = [5, 12];
  slot: Slot = { x: 0, feet: 0, k: 1, room: 200 };
  held = false;
  night = false;
  gone = false;
  form: number;
  /** Пластик нужен крупным делам: сегодняшним, в руке, в сцене. */
  vinyl = false;
  private lastV = 0;
  private envelope: Sprite | null = null;
  private ice: Sprite | null = null;
  private stampSprite: Sprite | null = null;
  private glue: Sprite | null = null;
  private readonly number: Sprite;
  private readonly tag: Sprite;
  private readonly name: Sprite;
  private readonly pop = new Spring(1, 5, 0.3);
  private morphing = 0;
  private readonly shadows: Container;
  private big = false;
  private numberX = 0;

  constructor(p: Problem, s: Pick<State, 'habits'>, layer: Container, tops: Container, shadows: Container) {
    this.id = p.id;
    this.p = p;
    this.shown = p.power;
    this.shadows = shadows;
    this.form = formOf(p.code, p.power);
    this.root.addChild(this.bodyLayer);
    this.number = sprite(magnetText('1', 58, '#2FBF6B'));
    this.tag = sprite(tagTexture('+1'));
    this.name = label('', { size: 27, color: '#1E1B2E' });
    this.top.addChild(this.tag, this.name, this.number);
    layer.addChild(this.root);
    tops.addChild(this.top);
    this.shadow = shadowOf(`${p.code}-1`);
    shadows.addChild(this.shadow);
    this.dress(s);
  }

  get hidden(): boolean { return this.p.sticker === 'envelope'; }
  get box(): [number, number, number, number] { return this.hidden ? ENVELOPE : castInfo(`${this.p.code}-${this.form}`).box; }
  get feet(): number { const b = this.box; return b[1] + b[3]; }
  get body(): Body {
    const b = this.box;
    const w = Math.max(-b[0], b[0] + b[2]) * 2;
    return { w: Math.min(w, b[2] * 1.15), h: b[3], form: this.hidden ? 1 : this.form, grow: this.hidden ? 1 : growOf(KINDS[this.p.code].forms, this.shown) };
  }
  /** Середина рисунка на поле. */
  get center(): { x: number; y: number } { const b = this.box; return { x: this.x.x, y: this.y.x + (b[1] + b[3] / 2) * this.k.x }; }

  /** Где на поле цифра, бирка, имя и штамп: обучение показывает на них и не должно их закрыть. */
  get spots(): { number: Spot; tag: Spot; name: Spot; stamp: Spot | null } {
    const k = this.k.x;
    const spot = (s: Sprite, w: number, h: number, up = 0): Spot => ({ x: this.x.x + s.x * k, y: this.y.x + s.y * k - up * s.scale.y * k, w: w * s.scale.x * k, h: h * s.scale.y * k });
    const n = this.number.texture.width - 58 * 0.7;
    return {
      number: spot(this.number, n, 48, 17), tag: spot(this.tag, this.tag.texture.width - 20, 30), name: spot(this.name, this.name.texture.width - 19, 27),
      stamp: this.stampSprite ? { x: this.x.x + this.stampSprite.x * k, y: this.y.x + this.stampSprite.y * k, w: (this.stampSprite.texture.width - 24) * k, h: 48 * k } : null,
    };
  }

  /** Собирает карточку заново по делу: персонаж, наклейки, бирка, имя. */
  dress(s: Pick<State, 'habits'>): void {
    this.form = formOf(this.p.code, this.shown);
    this.bodyLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.actor = null; this.envelope = null; this.ice = null; this.glue = null; this.stampSprite = null;
    this.shadow.destroy();
    if (this.hidden) {
      this.envelope = ui('envelope');
      this.bodyLayer.addChild(this.envelope);
      const q = sprite(magnetText('?', 30, '#FFFFFF', false)); q.position.set(0, 25); this.bodyLayer.addChild(q);
      this.shadow = ui('soft'); this.shadow.tint = 0x12233f;
    } else {
      this.actor = new Actor(this.p.code, this.form, this.id);
      if (this.shown >= 16) this.actor.tremble = 1.6;
      this.actor.setNight(this.night);
      this.actor.setVinyl(this.vinyl);
      this.bodyLayer.addChild(this.actor);
      this.shadow = shadowOf(this.actor.key);
      if (this.p.parts.length > 1) {
        const b = this.box;
        this.glue = sprite(tape(Math.round(Math.min(150, b[2] * 0.62)), 24));
        this.glue.position.set(0, this.feet - b[3] * 0.2); this.glue.rotation = -0.12;
        this.bodyLayer.addChild(this.glue);
      }
      if (this.p.iced) {
        const b = this.box;
        this.ice = ui('ice');
        this.ice.position.set(b[0] + b[2] / 2, b[1] + b[3] / 2);
        this.ice.scale.set(this.ice.scale.x * Math.min(1.5, (b[2] * 0.9) / 160), this.ice.scale.y * Math.min(1.6, (b[3] * 1.02) / 160));
        this.bodyLayer.addChild(this.ice);
      }
    }
    this.shadows.addChildAt(this.shadow, 0);
    if (this.p.sticker === 'urgent') {
      this.stampSprite = sprite(stamp(T.urgent));
      this.stampSprite.position.set(-10, this.box[1] + 6); this.stampSprite.rotation = -0.14;
      this.bodyLayer.addChild(this.stampSprite);
    }
    this.refresh(s);
  }

  /** Цифра, бирка и имя. */
  refresh(s: Pick<State, 'habits'>): void {
    const n = this.hidden ? '?' : String(this.shown);
    setLabel(this.number, this.night ? glowText(n, 54) : magnetText(n, 58, this.hidden ? '#9B5CF6' : powerColor(this.shown)));
    setLabel(this.tag, tagTexture(tagText(tagOf(s, this.p))));
    setLabel(this.name, textTexture(this.hidden ? T.envelope : problemName(this.p, lang), { size: 27, color: '#1E1B2E' }));
    const b = this.box;
    const right = clamp((b[0] + b[2]) * 0.8, 58, 128), left = clamp(b[0] * 0.72, -112, -50);
    this.numberX = right;
    this.number.position.set(right, this.feet - 25 + (n.length > 2 ? 6 : 0));
    this.tag.position.set(left + (this.tag.width - 60) * 0.2, this.feet - 14);
    this.name.position.y = this.feet + 28;
    this.tag.visible = this.name.visible = !this.night;
    this.showName(this.big);
  }

  /** Имя видно только у дел сегодняшней клетки. */
  showName(on: boolean): void { this.big = on; this.name.visible = on && !this.night; }

  setNight(on: boolean, s: Pick<State, 'habits'>): void {
    if (this.night === on) return;
    this.night = on;
    this.actor?.setNight(on);
    const tint = on ? 0x5a68b8 : 0xffffff;
    for (const x of [this.envelope, this.glue, this.stampSprite]) if (x) x.tint = tint;
    this.refresh(s);
  }

  /** Новая сила. Если форма сменилась, дело сжимается и выпрыгивает другим. */
  setPower(n: number, s: Pick<State, 'habits'>, fx: Particles): void {
    const was = this.form;
    this.shown = n;
    const next = formOf(this.p.code, n);
    this.pop.x = 1.45;
    if (this.hidden || next === was) { if (this.actor) this.actor.tremble = n >= 16 ? 1.6 : next === 3 ? 1 : 0; this.refresh(s); return; }
    void this.morph(next > was, next, s, fx);
  }

  private async morph(up: boolean, next: number, s: Pick<State, 'habits'>, fx: Particles): Promise<void> {
    const turn = ++this.morphing;
    this.refresh(s);
    const a = this.actor;
    if (a) { a.squash.to = 0.6; await tween(180, (k) => { if (!a.destroyed) a.squash.x = 1 - 0.4 * k; }); }
    if (turn !== this.morphing || this.gone) return;
    this.dress(s);
    const b = this.actor!;
    b.squash.x = 0.55; b.squash.to = 1;
    sfx.play(up ? 'formUp' : 'formDown', this.shown);
    // Чудовище один раз рычит и трясет клетку.
    if (up && next === 3) shake(5);
    if (up) fx.burst('flake', 20, this.center.x, this.center.y, themeColors(this.p.code), 520, 40);
    else b.ashamed = clock.now + 1;
  }

  /** Встать на место. */
  place(slot: Slot, instant = false): void {
    this.slot = slot;
    if (this.held) return;
    const y = slot.feet - this.feet * slot.k;
    if (instant) { this.x.set(slot.x); this.y.set(y); this.k.set(slot.k); }
    else { this.x.to = slot.x; this.y.to = y; this.k.to = slot.k; }
  }

  hits(x: number, y: number): boolean {
    const b = this.box, { slot } = this;
    const hw = Math.max(48, (b[2] * slot.k) / 2 + 4);
    const cx = slot.x + ((b[0] + b[2] / 2) * slot.k) / 2;
    return x > cx - hw && x < cx + hw && y > slot.feet - Math.max(80, b[3] * slot.k) && y < slot.feet + (this.big ? 44 : 8);
  }

  update(dt: number): void {
    const x = this.x.step(dt), y = this.y.step(dt), k = this.k.step(dt), lift = this.lift.step(dt);
    this.root.position.set(x, y);
    this.root.scale.set(k);
    const a = this.actor;
    if (a) {
      // Мелкие дела остаются спрайтами: пластик снимаем, когда дело доехало до своей клетки.
      if (this.vinyl !== a.vinyl && (this.vinyl || Math.abs(this.x.to - x) + Math.abs(this.k.to - k) * 100 < 4)) a.setVinyl(this.vinyl);
      // Голова отстает: изгиб толкает ускорение.
      a.bend.v -= clamp((this.x.v - this.lastV) * 0.0027, -5, 5) * (clock.still ? 0.5 : 1);
      this.lastV = this.x.v;
    }
    this.top.position.set(x, y);
    this.top.scale.set(k);
    this.top.visible = this.root.visible;
    this.actor?.update(dt);
    if (this.glue && this.actor) { this.glue.scale.y = this.actor.rig.scale.y; this.glue.y = this.feet - this.box[3] * 0.2 * this.actor.rig.scale.y; }
    // Цифра и бирка крупнее, чем требует масштаб: в маленькой клетке они должны читаться.
    const read = clamp(0.8 + (k - 0.58), 0.62, 1.1) / k;
    // В тесном воскресенье трехзначные цифры не должны слипаться: ужимаем до ширины места.
    const wide = this.number.texture.width * 0.86, fit = Math.min(read, this.slot.room / (wide * k));
    this.number.scale.set(fit * this.pop.step(dt));
    if (!this.held) this.number.x = Math.min(this.numberX, Math.max(0, (this.slot.room / k - wide * fit) / 2 + 6 / k));
    this.tag.scale.set(clamp(1 / k, 0.7, 1.5));
    this.name.scale.set(clamp((27 * k) / 1.28, 17, 27) / (27 * k));
    if (!this.night) this.tag.visible = k > 0.36 || this.big;
    // В руке имя мешает видеть клетку под делом.
    this.name.visible = this.big && !this.night && this.lift.x < 0.3;
    const s = this.shadow;
    const spread = 1 + lift * 0.05;
    if (this.hidden) { s.position.set(x + 6 * k, y + 10 * k); s.scale.set(3.1 * k, 1.8 * k); s.alpha = 0.3; return; }
    const rig = this.actor!.rig.scale;
    const base = 1 / 0.4;
    s.scale.set(base * k * spread * rig.x, base * k * spread * rig.y);
    const bend = this.actor!.vinyl ? this.actor!.bend.x * 0.5 : 0;
    s.rotation = this.actor!.rig.rotation;
    s.skew.x = -bend;
    const [lx, ly] = this.fall;
    s.position.set(x + (lx + lift * 12) * k + Math.sin(bend) * this.feet * k, y + (ly + lift * 26) * k + this.feet * (1 - rig.y) * k);
    s.alpha = this.night ? 0.5 : 0.34 - lift * 0.06;
  }

  destroy(): void {
    this.gone = true;
    this.root.destroy({ children: true });
    this.top.destroy({ children: true });
    this.shadow.destroy();
  }
}
