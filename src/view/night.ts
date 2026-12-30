// Ночь: темнота, рост по клеткам, встречи под лампой морозилки.
import { Container, Matrix, type Sprite } from 'pixi.js';
import type { GameEvent } from '../core/types.ts';
import { L, T, lang } from '../i18n/index.ts';
import { tagOf } from '../core/preview.ts';
import { problemName } from '../core/names.ts';
import { Actor } from './actor.ts';
import { ui } from './assets.ts';
import { sfx } from './audio.ts';
import { tagText, tagTexture, themeColors, type Card } from './card.ts';
import type { Door } from './door.ts';
import { clamp, clock, ease, onFrame, rand, shake, tween, wait } from './juice.ts';
import { pill } from './marks.ts';
import { magnetText, ribbon, sprite, tape } from './text.ts';

type Of<K extends GameEvent['t']> = Extract<GameEvent, { t: K }>;
const LETTERS = ['#2F8BFF', '#FF6FB1', '#2EC4E6', '#FFC22E', '#FF4B4B', '#35C46B', '#9B5CF6'];

/** Слово из букв-магнитов: шлепаются по одной. */
export function letters(word: string, parent: Container, cx: number, y: number, width: number, size: number, gap = 40): Promise<void> {
  const chars = [...word.toUpperCase()];
  const step = Math.min(size * 1.08, width / chars.length);
  const k = Math.min(1, step / (size * 0.92));
  const drops = chars.map(async (ch, i) => {
    const s = sprite(magnetText(ch, size, LETTERS[i % LETTERS.length]!));
    const x = cx + (i - (chars.length - 1) / 2) * step, ty = y + ((i * 37) % 13) - 6;
    s.position.set(x, ty); s.rotation = (((i * 53) % 17) - 8) * 0.017; s.visible = false;
    parent.addChild(s);
    await wait(i * gap);
    if (s.destroyed) return;
    s.visible = true;
    sfx.play('letter', i);
    await tween(150, (p) => { if (!s.destroyed) { s.scale.set(k * (1.9 - 0.9 * p)); s.alpha = Math.min(1, p * 2); s.y = ty - 40 * (1 - p); } }, ease.out);
  });
  return Promise.all(drops).then(() => undefined);
}

export class Night {
  private readonly door: Door;
  private readonly glow = new Container();
  private readonly cone = ui('cone');
  private readonly spot = ui('spot');
  private readonly bar = ui('lampbar');
  private readonly stage = new Container();
  private aim = { lamp: 0, x: 0, on: 0 };
  private off: (() => void) | null = null;

  constructor(door: Door) {
    this.door = door;
    for (const s of [this.cone, this.spot]) s.blendMode = 'screen';
    this.glow.addChild(this.cone, this.spot, this.bar);
  }

  async play(events: GameEvent[]): Promise<void> {
    const { door } = this;
    sfx.play('switch');
    door.setNight(true);
    door.say('night', true);
    door.lamp = null;
    await wait(220);
    // Сначала меняются все клетки слева направо, потом встречи.
    const days = [1, 2, 3, 4, 5, 6];
    const cells = days.map((d) => events.filter((e) => 'day' in e && e.day === d && !['meet', 'merge', 'fed'].includes(e.t)));
    await Promise.all(cells.filter((c) => c.length).map(async (list, i) => {
      await wait(i * 90);
      for (const e of list) { this.change(e, events); await wait(45); }
    }));
    if (cells.some((c) => c.length)) await wait(650);
    const meets = events.filter((e) => e.t === 'meet');
    for (const m of meets) {
      const at = events.indexOf(m);
      await this.meet(m, events.slice(at + 1, at + 4));
    }
    await wait(meets.length ? 120 : 250);
    door.lamp = null;
    this.dark();
  }

  /** Одно ночное изменение дела. */
  private change(e: GameEvent, all: GameEvent[]): void {
    const { door } = this;
    if (!('id' in e) || e.id === undefined) return;
    const c = door.cards.get(e.id);
    if (!c) return;
    if ((e.t === 'grow' || e.t === 'melt' || e.t === 'boom') && !c.hidden) this.because(c);
    switch (e.t) {
      case 'grow': c.setPower(e.to, door.state, door.fx); c.actor?.squish(1.18); sfx.play('grow', e.to); break;
      case 'melt': c.setPower(e.to, door.state, door.fx); c.actor?.squish(0.8); sfx.play('melt', e.to); break;
      case 'boom':
        sfx.play('boom'); shake(9);
        door.fx.burst('flake', 30, c.center.x, c.center.y, ['#FFE45C', '#FF8A3D', '#FF4B4B'], 640, 20);
        c.setPower(e.to, door.state, door.fx);
        break;
      case 'reveal': {
        c.p = { ...c.p, sticker: null };
        door.fx.burst('shard', 12, c.center.x, c.center.y, ['#E8BE86', '#FFE9C4'], 380);
        c.dress(door.state); c.actor?.squish(0.55);
        break;
      }
      case 'gone': case 'gift': {
        const at = c.center;
        sfx.play(e.t === 'gone' ? 'leave' : 'gift');
        if (e.t === 'gift') {
          const next = all.find((x) => x.t === (e.gift === 'nerve' ? 'nerves' : 'coupons'));
          if (e.gift === 'coupons') void this.coupons(at.x, at.y, e.amount);
          else void this.heart(at.x, at.y);
          if (next?.t === 'nerves') void wait(520).then(() => door.hud.setEggs(next.to, door.state.maxNerves));
        }
        void this.vanish(c);
        break;
      }
    }
  }

  /** У цифры выскакивает бирка: видно, почему она меняется. */
  private because(c: Card): void {
    const { door } = this;
    const s = sprite(tagTexture(tagText(tagOf(door.state, c.p))));
    const at = c.spots.number;
    door.over.addChild(s);
    const x = at.x + 4, y = at.y - 34;
    void tween(200, (k) => { if (!s.destroyed) { s.scale.set(1.45 * k); s.position.set(x, y + 16 * (1 - k)); } }, ease.back)
      .then(() => wait(420))
      .then(() => tween(160, (k) => { if (!s.destroyed) { s.alpha = 1 - k; s.y = y - 14 * k; } }))
      .then(() => { if (!s.destroyed) s.destroy(); });
  }

  private async vanish(c: Card): Promise<void> {
    c.gone = true;
    c.top.alpha = 0;
    const y = c.y.x;
    for (let i = 0; i < 6; i++) this.door.fx.add(ui('puff').texture, { x: c.center.x + rand(-30, 30), y: c.center.y + rand(-20, 40), vx: rand(-40, 40), vy: rand(-90, -20), g: -60, life: 0.8, size: 1.1, spin: 1, flip: 0, tint: 0xb9c4ff });
    await tween(420, (k) => { c.root.alpha = 1 - k; c.shadow.visible = false; c.y.x = c.y.to = y - 34 * k; }, ease.in);
    this.door.removeCard(c);
  }

  /** Купоны летят в стопку. */
  async coupons(x: number, y: number, n: number): Promise<void> {
    const { door } = this;
    const to = door.hud.couponSpot();
    await Promise.all(Array.from({ length: n }, async (_, i) => {
      await wait(i * 90);
      const s = ui((['coupon', 'couponG', 'couponB'] as const)[i % 3]!);
      const k = s.scale.x;
      door.over.addChild(s);
      const mx = (x + to.x) / 2 + rand(-60, 60), my = Math.min(y, to.y) - 90;
      await tween(520, (t) => {
        const u = 1 - t;
        s.position.set(u * u * x + 2 * u * t * mx + t * t * to.x, u * u * y + 2 * u * t * my + t * t * to.y);
        s.rotation = t * 7; s.scale.set(k * (0.9 - 0.2 * t));
      }, ease.inOut);
      s.destroy();
      sfx.play('coupon');
      door.hud.addCoupon(1);
    }));
  }
  private async heart(x: number, y: number): Promise<void> {
    const s = ui('heart');
    this.door.over.addChild(s);
    const k = s.scale.x;
    await tween(560, (t) => { s.position.set(x + (1240 - x) * t, y + (792 - y) * t - Math.sin(t * Math.PI) * 120); s.scale.set(k * (0.5 + 0.5 * Math.sin(t * Math.PI))); }, ease.inOut);
    s.destroy();
  }

  // ---------- лампа ----------

  private async light(lampX: number, x: number): Promise<void> {
    const { door, aim } = this;
    const first = aim.on === 0;
    if (!this.glow.parent) door.scene.addChildAt(this.glow, 0);
    if (first) {
      aim.lamp = lampX; aim.x = x;
      this.off = onFrame(() => this.sway());
    }
    const from = { ...aim };
    sfx.play('switch');
    await tween(first ? 160 : 260, (k) => { aim.lamp = from.lamp + (lampX - from.lamp) * k; aim.x = from.x + (x - from.x) * k; aim.on = from.on + (1 - from.on) * k; }, ease.inOut);
  }
  /** Луч качается, за ним едут блики и тени. */
  private sway(): void {
    const { aim, door } = this;
    const s = clock.still ? 0 : Math.sin(clock.now * 2.1) * 22 + Math.sin(clock.now * 3.7) * 6;
    const x = aim.x + s;
    this.glow.alpha = aim.on;
    // Конус нарисован прямо вниз от точки (780, 176): сдвигаем к лампе и наклоняем на сцену.
    const lean = (x - aim.lamp) / 524;
    this.cone.anchor.set(0);
    this.cone.setFromMatrix(new Matrix(2.5, 0, 2.5 * lean, 2.5, aim.lamp - 380 - 26 * lean, 150));
    this.spot.position.set(x, 556); this.spot.scale.set((1 / 0.64) * 4.3, (1 / 0.64) * 2.05);
    this.bar.position.set(aim.lamp, 173);
    door.lamp = { x: aim.lamp + s * 6, y: 173, power: aim.on };
  }
  stop(): void { this.off?.(); this.off = null; }
  private dark(): void {
    this.off?.(); this.off = null;
    this.aim.on = 0;
    this.glow.removeFromParent();
    this.door.cal.light(-1);
  }

  // ---------- встреча ----------

  private async meet(m: Of<'meet'>, after: GameEvent[]): Promise<void> {
    const { door } = this;
    const a = door.cards.get(m.first.id), b = door.cards.get(m.second.id);
    if (!a || !b) return;
    door.meeting = m.key;
    // Первый раз сценка длится 2,6 с, знакомая – 0,9 с.
    const slow = m.isNew ? 1 : 0.35;
    const ms = (n: number): number => n * slow;
    const col = door.cal.cols[m.day]!;
    const lampX = col.x + col.w / 2;
    const cx = clamp(lampX < 800 ? lampX + 255 : lampX - 265, 440, 1160);
    door.cal.light(m.day);
    door.front.addChild(this.stage);
    void this.light(lampX, cx);
    const strip = sprite(ribbon(T.meetings[m.key]!));
    strip.position.set(clamp(cx, 570, 1030), 742); strip.rotation = -0.02;
    door.over.addChild(strip);
    void tween(ms(220), (k) => { strip.scale.set(0.2 + 0.8 * k, k); }, ease.back);

    // Шутка не всегда говорит, чем кончилось: исход – ярлыком под лентой.
    const end = pill(L.outcome[m.outcome], m.outcome === 'C' || m.outcome === 'G' ? 'good' : 'bad');
    end.position.set(strip.x + 6, 800); end.scale.set(0);
    door.over.addChild(end);
    void wait(m.isNew ? 900 : 300).then(() => tween(140, (k) => { if (!end.destroyed) end.scale.set(k); }, ease.back));

    // Пара выходит на свет.
    const tea = m.key === 'mom+dentist';
    const pair = [a, b];
    pair.forEach((c, i) => {
      const side = i === 0 ? -1 : 1;
      const w = c.box[2];
      const k = Math.min(1.12, 380 / w, 330 / c.box[3]);
      c.vinyl = true; c.top.visible = false;
      c.top.alpha = 0;
      if (!plasticFor(c)) c.actor?.setNight(false);
      c.x.hz = c.y.hz = c.k.hz = 5 / Math.max(0.5, slow); c.x.damp = c.y.damp = 0.75;
      c.x.to = cx + side * 168; c.k.to = k; c.y.to = 664 - c.feet * k;
      door.front.addChild(c.root);
    });
    const tops = this.stage;
    await wait(ms(480));
    // Смотрят друг на друга и чуть наклоняются.
    a.actor?.squish(1.08); b.actor?.squish(1.08);

    if (m.outcome === 'C' || m.outcome === 'G') {
      let guests: { root: Container; actor: Actor }[] = [];
      if (tea) guests = [this.teaTime(a, 'mom', tops), this.teaTime(b, 'dentist', tops)];
      else pair.forEach((c, i) => { c.x.to = cx + (i ? 1 : -1) * 118; });
      if (tea) await this.hearts(cx, ms(1100)); else { await wait(ms(420)); }
      if (m.outcome === 'G') {
        const box = ui('gift');
        const k0 = box.scale.x * 2.2;
        box.position.set(cx, 560);
        tops.addChild(box);
        sfx.play('gift');
        await tween(ms(260), (k) => { box.scale.set(k0 * k); box.y = 560 - Math.sin(k * Math.PI) * 60; }, ease.back);
        door.fx.burst('flake', 26, cx, 540, LETTERS, 620, 20);
        const got = after.find((e) => e.t === 'coupons');
        if (got?.t === 'coupons') void this.coupons(cx, 540, got.to - got.from);
        box.destroy();
      }
      const warm = after.find((e) => e.t === 'spoons');
      if (warm) door.hud.addSpoon();
      sfx.play('door');
      // Уходят за ближний край, подпрыгивая.
      const away = cx < 800 ? -1 : 1;
      const from = pair.map((c) => c.x.to);
      const walkers = pair.map((c, i) => ({ c, y: c.y.to, x: from[i]!, g: guests[i] }));
      const gone = tween(ms(tea ? 620 : 760), (k) => {
        walkers.forEach((w, i) => {
          const x = w.x + away * 1250 * k, y = w.y - Math.abs(Math.sin(k * Math.PI * 5 + i)) * 38;
          if (w.g) { w.g.root.position.set(x, w.g.root.y); w.g.root.y = y; } else { w.c.x.x = w.c.x.to = x; w.c.y.x = w.c.y.to = y; w.c.x.v = away * 700; }
        });
      }, ease.in);
      await gone;
      for (const g of guests) g.root.destroy({ children: true });
      for (const c of pair) door.removeCard(c);
      await this.endMeet(strip, end, ms(160));
      return;
    }

    if (m.outcome === 'E') {
      await wait(ms(200));
      a.actor?.squish(1.35, 1.25);
      sfx.play('gulp');
      const s = { x: b.x.x, y: b.y.x, k: b.k.x };
      const mouth = { x: a.x.x + 20, y: a.y.x };
      await tween(ms(380), (k) => {
        b.x.x = b.x.to = s.x + (mouth.x - s.x) * k; b.y.x = b.y.to = s.y + (mouth.y - s.y) * k - Math.sin(k * Math.PI) * 60;
        b.k.x = b.k.to = Math.max(0.05, s.k * (1 - k)); b.root.rotation = k * 5;
      }, ease.in);
      door.removeCard(b);
      a.actor?.squish(0.62);
      door.fx.burst('dot', 12, a.center.x, a.center.y, themeColors(b.p.code), 380, 20);
      const fed = after.find((e) => e.t === 'fed');
      a.top.visible = true; a.top.alpha = 1;
      if (fed?.t === 'fed') a.setPower(fed.to, door.state, door.fx);
      await wait(ms(620));
    } else {
      // Склеились: сдвинулись, изолента, шлепок, новое имя.
      a.x.to = cx - 74; b.x.to = cx + 74;
      await wait(ms(230));
      const bands = [[36, 0.05, 430], [78, -0.06, 380]].map(([dy, r, w]) => { const t = sprite(tape(w!, 40)); t.position.set(cx, 560 + dy!); t.rotation = r!; t.scale.x = 0; door.front.addChild(t); return t; });
      sfx.play('tape');
      await tween(ms(260), (k) => { bands[0]!.scale.x = Math.min(1, k * 1.6); bands[1]!.scale.x = Math.max(0, k * 1.6 - 0.6); }, ease.out);
      sfx.play('magnet', a.shown + b.shown); shake(6);
      a.actor?.squish(0.72); b.actor?.squish(0.72);
      const merged = after.find((e) => e.t === 'merge');
      const parts = merged?.t === 'merge' ? merged.parts : [...a.p.parts, ...b.p.parts];
      const name = new Container();
      tops.addChild(name);
      const word = problemName({ code: a.p.code, parts }, lang);
      void letters(word, name, cx, 268, 640, 50, ms(34));
      await wait(ms(900));
      door.fx.burst('flake', 18, cx, 540, themeColors(a.p.code), 480, 40);
      for (const t of bands) t.destroy();
      door.removeCard(b);
      a.p = { ...a.p, parts };
      if (merged?.t === 'merge') a.shown = merged.to;
      a.dress(door.state);
      if (!plasticFor(a)) a.actor?.setNight(false);
      a.actor?.squish(0.6);
      a.top.visible = true; a.top.alpha = 1;
      await wait(ms(260));
      name.destroy({ children: true });
    }
    // Победитель возвращается в свою клетку.
    a.x.hz = a.y.hz = 3.2; a.k.hz = 3.6; a.x.damp = a.y.damp = 0.62;
    a.vinyl = false; a.actor?.setNight(true);
    door.cardLayer.addChild(a.root);
    a.place(a.slot);
    await this.endMeet(strip, end, ms(260));
  }

  private async endMeet(strip: Sprite, end: Sprite, ms: number): Promise<void> {
    await tween(Math.max(60, ms), (k) => { strip.alpha = end.alpha = 1 - k; strip.y = 742 + 20 * k; });
    strip.destroy(); end.destroy();
    this.door.meeting = '';
    this.stage.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  /** Мама и Стоматолог пересаживаются за чай. */
  private teaTime(c: Card, code: 'mom' | 'dentist', parent: Container): { root: Container; actor: Actor } {
    const root = new Container();
    const actor = new Actor(code, 'tea', c.id);
    const k = 1.12;
    actor.setVinyl(true);
    actor.scale.set(k);
    root.addChild(actor);
    root.position.set(c.x.to + (code === 'mom' ? -30 : 0), 664 - actor.feet * k);
    c.root.visible = c.shadow.visible = false;
    parent.addChild(root);
    actor.squish(0.6);
    const off = onFrame((dt) => {
      if (root.destroyed) { off(); return; }
      const l = this.door.lamp;
      const lx = ((l?.x ?? root.x) - root.x) / k, ly = (173 - root.y) / k, d = Math.hypot(lx, ly) || 1, r = Math.min(d, actor.box[3] * 1.1);
      actor.light = { x: (lx / d) * r, y: (ly / d) * r, z: actor.box[3] * 0.65, night: 1, lamp: 1 };
      actor.gaze = { x: code === 'mom' ? 300 : -300, y: -20 };
      actor.update(dt);
    });
    return { root, actor };
  }
  private async hearts(x: number, ms: number): Promise<void> {
    const list = [[-54, 352, 1.05, -0.1], [-108, 300, 0.6, -0.35], [6, 292, 0.68, 0.28], [-46, 252, 0.42, 0.14]] as const;
    list.forEach(([dx, y, k, r], i) => {
      const h = ui(i ? 'heartP' : 'heart');
      const s = h.scale.x * k;
      h.position.set(x + dx, y + 60); h.rotation = r; h.scale.set(0);
      this.stage.addChild(h);
      void wait(i * ms * 0.12).then(() => tween(ms * 0.4, (t) => { if (!h.destroyed) { h.scale.set(s * t); h.y = y + 60 * (1 - t); } }, ease.back));
      const off = onFrame(() => { if (h.destroyed) { off(); return; } h.rotation = r + Math.sin(clock.now * 3 + i) * 0.08; });
    });
    await wait(ms);
  }
}
const plasticFor = (c: Card): boolean => { c.actor?.setVinyl(true); return !!c.actor?.vinyl; };
