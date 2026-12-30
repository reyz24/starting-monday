// Дверца холодильника: день, ночь и босс происходят на одном экране.
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { KINDS, MAX_FOODS, MAX_HABITS, SUNDAY } from '../core/content.ts';
import { NEEDS_TARGET } from '../core/items.ts';
import { forecast } from '../core/preview.ts';
import { arrivalsFor, refuse } from '../core/rules.ts';
import type { Food, GameEvent, Habit, Problem, State } from '../core/types.ts';
import { T, type NoteKey } from '../i18n/index.ts';
import type { Stage } from './app.ts';
import { piece, ui } from './assets.ts';
import { sfx } from './audio.ts';
import { Calendar, dashed } from './calendar.ts';
import { Card, themeColors } from './card.ts';
import type { Game } from './game.ts';
import { Hud } from './hud.ts';
import { inRect, type Input, type Point, type Zone } from './input.ts';
import { clamp, clock, ease, freeze, onFrame, rand, tween, wait } from './juice.ts';
import { futureSlots, todaySlots } from './layout.ts';
import { Particles } from './particles.ts';
import { cached, paint, plate, setLabel, sprite, textTexture, widthOf } from './text.ts';

type OutcomeIcon = 'door' | 'gift' | 'teeth' | 'tapeRoll';
export const ICONS: Record<'C' | 'G' | 'E' | 'M', OutcomeIcon> = { C: 'door', G: 'gift', E: 'teeth', M: 'tapeRoll' };

const chip = (hot: boolean, w: number) => cached(`chip|${hot}|${w}`, () => paint(w + 8, 68, w / 2 + 4, 34, (g) => {
  g.beginPath(); g.roundRect(-w / 2, hot ? -30 : -26, w, hot ? 60 : 52, hot ? 18 : 16); g.fillStyle = hot ? '#9B5CF6' : 'rgba(155,92,246,.18)'; g.fill();
}));

export class Door {
  readonly root = new Container();
  readonly hud = new Hud();
  readonly cal = new Calendar();
  readonly cards = new Map<number, Card>();
  readonly shadows = new Container();
  readonly cardLayer = new Container();
  readonly topLayer = new Container();
  readonly fx = new Particles();
  readonly over = new Container();
  /** Слой сцен ночи и босса. */
  readonly scene = new Container();
  /** Крупные персонажи сцены: выше света лампы. */
  readonly front = new Container();
  private readonly vignette = ui('vign');
  readonly game: Game;
  readonly input: Input;
  readonly stage: Stage;
  private readonly bgDay = new Sprite(piece('bg-day', 'day').texture);
  private readonly bgNight = new Sprite(piece('bg-night', 'night').texture);
  private readonly seam = new Graphics();
  private readonly hints = new Container();
  private readonly bubble = new Container();
  private bubbleUntil = 0;
  private bubbleOf: Card | null = null;
  private readonly tomorrow = new Container();
  private tomorrowKey = '';
  private zones: Zone[] = [];
  private readonly offs: (() => void)[] = [];
  /** Идет ночь, утро или сцена: щелчки ее ускоряют. */
  playing = false;
  /** Какой экран ждет игрока: для тестов и отладки. */
  mark: 'day' | 'boss' | 'giveup' | 'photo' | 'rest' | 'shop' | 'end' = 'day';
  isNight = false;
  held: Card | null = null;
  private hot = -1;
  private armed = -1;
  private dying = 0;
  private noteDay = -1;
  private tapped = 0;
  onSleep: () => void = () => {};
  onMenu: () => void = () => {};
  /** Подсветка обучения: дело или день. */
  hintDay = -1;
  hintCard: Card | null = null;

  constructor(stage: Stage, game: Game, input: Input) {
    this.stage = stage;
    this.game = game;
    this.input = input;
    this.root.addChild(this.bgDay, this.bgNight, this.seam, this.cal, this.tomorrow, this.shadows, this.cardLayer, this.topLayer, this.hints, this.hud.root, this.vignette, this.scene, this.front, this.bubble, this.over, this.fx);
    this.bgNight.visible = this.vignette.visible = false;
    this.vignette.anchor.set(0);
    this.menuButton();
    this.offs.push(onFrame((dt) => this.update(dt)));
    this.offs.push(stage.onResize(() => this.cover()));
    this.cover();
    this.zone({ z: 5, hit: inRect(1462, 730, 108, 142), cursor: 'pointer', tap: () => this.sleep() });
    this.root.addChild(this.tip);
    for (let i = 0; i < MAX_HABITS + MAX_FOODS; i++) this.goodsZone(i);
  }

  get state(): State { return this.game.state; }

  zone(z: Zone): Zone { this.input.add(z); this.zones.push(z); return z; }

  /** Эмаль и шов продолжаются за краями поля. */
  private cover(): void {
    const v = this.stage.view;
    for (const b of [this.bgDay, this.bgNight, this.vignette]) { b.position.set(v.x, v.y); b.setSize(v.w, v.h); }
    this.drawSeam();
  }
  private drawSeam(): void {
    const v = this.stage.view, n = this.isNight;
    this.seam.clear().rect(v.x, 158, v.w, 4).fill({ color: n ? 0x070a24 : 0x2f8377, alpha: 0.35 })
      .rect(v.x, 162, v.w, 11).fill(n ? 0x070a24 : 0x2f8377).rect(v.x, 173, v.w, 3).fill({ color: n ? 0x3a4699 : 0xd8fff6, alpha: 0.9 });
  }

  private readonly menu = new Container();
  private menuButton(): void {
    const c = this.menu;
    c.addChild(sprite(cached('menu', () => paint(100, 100, 50, 46, (g) => {
      g.shadowColor = 'rgba(18,35,63,.34)'; g.shadowBlur = 16; g.shadowOffsetX = 6; g.shadowOffsetY = 14;
      g.fillStyle = '#a6324b'; g.beginPath(); g.arc(0, 5, 32, 0, 7); g.fill(); g.shadowColor = 'transparent';
      const f = g.createRadialGradient(-9, -14, 0, -9, -14, 50); f.addColorStop(0, '#ff9797'); f.addColorStop(0.42, '#FF4B4B'); f.addColorStop(1, '#cc3d4b');
      g.fillStyle = f; g.beginPath(); g.arc(0, 0, 32, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
      for (const y of [-10, 0, 10]) { g.beginPath(); g.moveTo(-13, y); g.lineTo(13, y); g.stroke(); }
    }))));
    c.position.set(1026, 852);
    this.hud.root.addChildAt(c, 1);
    this.zone({ z: 6, hit: (x, y) => Math.hypot(x - 1026, y - 852) < 40, cursor: 'pointer', tap: () => this.onMenu() });
  }

  // ---------- вещи в морозилке ----------

  private readonly tip = new Container();
  /** Привычка объясняет себя, еду можно щелкнуть или бросить в дело. */
  private goodsZone(i: number): void {
    const food = i - MAX_HABITS;
    const home = food >= 0 ? this.hud.foodAt(food) : this.hud.habitAt(i);
    const item = () => (food >= 0 ? this.state.foods[food] : this.state.habits[i]);
    const node = () => this.hud.goods[food >= 0 ? this.state.habits.length + food : i];
    const zone: Zone = {
      z: 7, cursor: food >= 0 ? 'grab' : 'help',
      hit: (x, y) => !!item() && Math.abs(x - home.x) < 34 && Math.abs(y - home.y) < 40,
      hover: (on) => { if (on && item()) this.showTip(item()!, home); else this.tip.visible = false; },
      tap: () => {
        if (food >= 0 && !this.playing) { this.armFood(food); return; }
        if (item()) { this.showTip(item()!, home); void wait(2200).then(() => { this.tip.visible = false; }); }
      },
    };
    if (food >= 0) zone.drag = {
      start: () => { this.tip.visible = false; this.disarm(); const g = node(); if (g) g.held = true; sfx.play('pick'); },
      move: (at) => { const g = node(); if (g) { g.root.position.set(at.x, at.y); g.root.scale.set(1.3); } },
      cancel: () => { const g = node(); if (g) g.held = false; },
      drop: (at) => {
        const g = node();
        if (g) g.held = false;
        const f = this.state.foods[food];
        if (!f || this.playing) return;
        if (!NEEDS_TARGET.has(f)) { if (at.y > 180) this.useFood(food, null); return; }
        const c = [...this.cards.values()].reverse().find((x) => !x.gone && x.hits(at.x, at.y));
        if (c && this.state.phase === 'day') this.useFood(food, c);
      },
    };
    this.zone(zone);
  }

  private showTip(item: Habit | Food, home: Point): void {
    this.tip.removeChildren().forEach((x) => x.destroy());
    const t = T.goods[item];
    this.tip.addChild(sprite(plate(330, 96, 14, '#ffffff', { shadow: 2 })));
    const a = sprite(textTexture(t.name, { size: 22, color: '#1E1B2E', align: 'left' })), b = sprite(textTexture(t.text, { size: 17, color: '#5a5676', weight: 700, align: 'left', wrap: 298, fit: 44 }));
    a.position.set(-150, -26); b.position.set(-150, 14);
    this.tip.addChild(a, b);
    this.tip.position.set(clamp(home.x, 190, 1400), 184);
    this.tip.visible = true;
  }

  // ---------- карточки ----------

  addCard(p: Problem): Card {
    const c = new Card(p, this.state, this.cardLayer, this.topLayer, this.shadows);
    this.cards.set(p.id, c);
    c.setNight(this.isNight, this.state);
    const zone: Zone = {
      z: 10,
      hit: (x, y) => !this.playing && !c.gone && this.canTouch(c) && c.hits(x, y),
      cursor: 'grab',
      tap: () => this.tapCard(c),
      hover: (on) => { if (on && !this.playing && !this.held) this.speak(c, 2200); },
      drag: {
        start: (at) => this.grab(c, at),
        move: (at) => this.carry(c, at),
        drop: (at) => this.release(c, at),
        cancel: () => this.putBack(c),
      },
    };
    this.input.add(zone);
    this.zoneOf.set(c, zone);
    return c;
  }
  private readonly zoneOf = new Map<Card, Zone>();

  removeCard(c: Card): void {
    const z = this.zoneOf.get(c);
    if (z) this.input.remove(z);
    this.zoneOf.delete(c);
    this.cards.delete(c.id);
    if (this.held === c) { this.held = null; this.hideHints(); }
    if (this.hintCard === c) this.hintCard = null;
    if (this.bubbleOf === c) this.hideBubble();
    c.destroy();
  }

  /** Можно ли взять или ударить: сегодняшнее, перенесенное сегодня, а с едой в руке – любое. */
  private canTouch(c: Card): boolean {
    const s = this.state;
    if (s.phase !== 'day') return false;
    if (this.armed >= 0) return true;
    return c.p.fresh || s.cells[s.day]!.some((p) => p.id === c.id);
  }
  private isToday(c: Card): boolean { return this.state.cells[this.state.day]!.some((p) => p.id === c.id); }

  /** Приводит карточки к состоянию ядра. Анимация силы остается за ударами. */
  sync(instant = false): void {
    const s = this.state;
    const alive = new Set<number>();
    if (s.phase === 'day' || s.phase === 'morning') s.cells.forEach((cell, day) => {
      const cards = cell.map((p) => {
        alive.add(p.id);
        const c = this.cards.get(p.id) ?? this.addCard(p);
        const redress = c.p.iced !== p.iced || c.p.code !== p.code || c.p.sticker !== p.sticker || c.p.parts.length !== p.parts.length;
        c.p = p;
        if (redress) c.dress(s);
        if (c.shown !== p.power && this.tapped === 0) { c.shown = p.power; c.dress(s); }
        else c.refresh(s);
        c.showName(day === s.day);
        return c;
      });
      this.layoutCell(day, cards, instant);
    });
    for (const c of [...this.cards.values()]) if (!alive.has(c.id) && !c.gone) this.removeCard(c);
    this.hud.set(s);
    this.hud.canSleep = !this.playing && !refuse(s, { t: 'endDay' });
    this.drawBossTape();
    this.drawTomorrow();
  }

  layoutCell(day: number, cards: Card[], instant = false): void {
    const s = this.state;
    // Пока дело лопается, соседи стоят: следующий быстрый щелчок не должен попасть в подъехавшего.
    if (day === s.day && this.dying > 0) return;
    const col = this.cal.cols[day]!;
    const bodies = cards.map((c) => c.body);
    const slots = day === s.day ? todaySlots(col, bodies) : futureSlots(col, bodies, day === SUNDAY, day === SUNDAY && s.phase === 'day', day === s.day + 1 && s.habits.includes('list'));
    cards.forEach((c, i) => {
      c.place(slots[i]!, instant);
      c.vinyl = day === s.day || c.held;
      if (!c.held) { this.cardLayer.addChild(c.root); this.topLayer.addChild(c.top); }
    });
    if (this.held) this.raise(this.held);
  }

  /** Дело в руке – поверх всех, вместе с цифрой. */
  private raise(c: Card): void { this.topLayer.addChild(c.root, c.top); }

  private bossTape: Sprite | null = null;
  private drawBossTape(): void {
    const s = this.state;
    const sum = s.cells[SUNDAY]!.reduce((n, p) => n + p.power, 0);
    const hidden = s.cells[SUNDAY]!.some((p) => p.sticker === 'envelope');
    const show = s.phase === 'day' && sum > 0 && !this.isNight;
    if (!this.bossTape) { this.bossTape = new Sprite(Texture.EMPTY); this.bossTape.rotation = -0.05; this.root.addChildAt(this.bossTape, this.root.getChildIndex(this.hints)); }
    this.bossTape.visible = show;
    if (show) {
      const text = T.bossSum(sum) + (hidden ? '+?' : '');
      setLabel(this.bossTape, cached(`bt|${text}`, () => paint(230, 70, 115, 32, (g) => {
        g.shadowColor = 'rgba(18,35,63,.35)'; g.shadowBlur = 12; g.shadowOffsetX = 4; g.shadowOffsetY = 8;
        g.fillStyle = '#2B6CF6'; g.beginPath(); g.roundRect(-99, -21, 198, 42, 5); g.fill(); g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(127,176,255,.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-95, -15); g.lineTo(95, -15); g.stroke();
        g.font = '900 27px Nunito'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, 0, 9);
      })));
      const r = this.cal.cols[SUNDAY]!;
      this.bossTape.position.set(r.x + r.w / 2, 673);
    }
  }

  /** «Список дел»: листок с завтрашними гостями. */
  private drawTomorrow(): void {
    const s = this.state;
    const show = s.habits.includes('list') && s.phase === 'day' && s.day < 5 && !this.isNight;
    this.tomorrow.visible = show;
    if (!show) { this.tomorrowKey = ''; return; }
    const list = arrivalsFor(s, s.day + 1);
    const key = `${s.week}.${s.day}.${T.title}`;
    const r = this.cal.cols[s.day + 1]!;
    this.tomorrow.position.set(r.x + r.w / 2, 288);
    if (key === this.tomorrowKey) return;
    this.tomorrowKey = key;
    this.tomorrow.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.tomorrow.addChild(sprite(cached('slip', () => paint(200, 90, 100, 42, (g) => {
      g.shadowColor = 'rgba(18,35,63,.3)'; g.shadowBlur = 10; g.shadowOffsetX = 4; g.shadowOffsetY = 7;
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-86, -32, 172, 66, 6); g.fill();
    }))));
    const head = sprite(textTexture(list.length ? T.tomorrowList : `${T.tomorrowList}: ${T.nobody}`, { size: 14, color: '#5b4a86', weight: 800, wrap: 160, fit: 30 }));
    head.y = list.length ? -21 : 0;
    this.tomorrow.addChild(head);
    list.forEach((a, i) => {
      const hidden = a.sticker === 'envelope';
      const mini = this.miniature(a.code, a.power, hidden);
      mini.position.set((i - (list.length - 1) / 2) * 42, 12);
      this.tomorrow.addChild(mini);
    });
  }
  /** Маленький неподвижный портрет. */
  miniature(code: Problem['code'], power: number, hidden = false, height = 40): Container {
    const c = new Container();
    if (hidden) { const e = ui('envelope'); e.scale.set(e.scale.x * 0.24); c.addChild(e); return c; }
    const a = new Card({ id: 0, code, power, age: 0, sticker: null, parts: [code], fresh: false, iced: false }, this.state, c, c, c);
    const actor = a.actor!;
    c.removeChildren();
    a.bodyLayer.removeChild(actor);
    a.root.destroy({ children: true }); a.top.destroy({ children: true }); a.shadow.destroy();
    const b = actor.box, k = height / b[3];
    actor.scale.set(k); actor.position.set(0, -(b[1] + b[3] / 2) * k);
    actor.update(0);
    c.addChild(actor);
    return c;
  }

  // ---------- удар ----------

  private tapCard(c: Card): void {
    if (this.armed >= 0) return this.useFood(this.armed, c);
    if (!this.isToday(c)) { c.actor?.squish(0.9); sfx.play('refuse'); return; }
    this.hit(c);
  }

  hit(c: Card): void {
    const before = this.hud.spoonCount;
    const r = this.game.do({ t: 'hit', id: c.id });
    if (r.refused) {
      sfx.play('refuse');
      if (r.refused === 'noSpoons') this.say('noSpoons');
      c.actor?.squish(0.93);
      return;
    }
    const e = r.events.find((x) => x.t === 'hit')!;
    if (e.from - e.to > 1) this.hud.bump('ladle');
    const done = r.events.some((x) => x.t === 'done');
    const extra = r.events.filter((x) => x.t === 'arrive');
    if (this.state.spoons === 0) this.say('noSpoons');
    else if (done) this.say('done');
    this.hud.set(this.state);
    this.hud.canSleep = !refuse(this.state, { t: 'endDay' });
    void this.strike(c, before - 1, e.to, done, extra);
  }

  private async strike(c: Card, slot: number, to: number, done: boolean, extra: GameEvent[]): Promise<void> {
    this.tapped++;
    if (done) { c.gone = true; this.dying++; }
    const from = this.hud.spoonSpot(slot);
    const spoon = ui('bigSpoon');
    const size = spoon.scale.x * 1.7;
    this.over.addChild(spoon);
    const at = c.center;
    const side = Math.random() < 0.5 ? -1 : 1;
    const target = { x: at.x + side * 46 + rand(-14, 14), y: at.y - 58 + rand(-14, 14) };
    await tween(120, (k) => {
      spoon.position.set(from.x + (target.x - from.x) * k, from.y + (target.y - from.y) * k - Math.sin(k * Math.PI) * 60);
      spoon.rotation = side * (0.4 + 2.2 * k);
      spoon.scale.set(size * (0.6 + 0.4 * k));
    }, ease.in);
    this.impact(c, to, target);
    if (done) void this.pop(c).then(async () => {
      if (extra.length) await this.arrive(extra);
      this.sync();
    });
    // Ложка падает обратно на рейлинг уже гнутой.
    const back = { x: spoon.x, y: spoon.y, r: spoon.rotation };
    await tween(260, (k) => {
      spoon.position.set(back.x + (from.x - back.x) * k, back.y + (from.y - back.y) * k - Math.sin(k * Math.PI) * 90);
      spoon.rotation = back.r + side * 5 * k; spoon.scale.set(size * (1 - 0.45 * k)); spoon.alpha = k > 0.8 ? (1 - k) * 5 : 1;
    }, ease.out);
    spoon.destroy();
    this.tapped--;
    if (this.tapped === 0 && !this.playing) this.sync();
  }

  /** Момент удара: стоп-кадр, сжатие, осколки, цифра. */
  impact(c: Card, to: number, at: Point): void {
    sfx.play('hit', to);
    freeze(60);
    this.fx.burst('shard', 10, at.x, at.y, themeColors(c.p.code), 430);
    if (c.gone && to > 0) return;
    if (c.hidden && c.p.sticker === 'envelope') {
      const now = this.state.cells.flat().find((p) => p.id === c.id);
      if (now) { c.p = now; c.shown = to; c.dress(this.state); }
    }
    if (to > 0 && to < c.shown) c.setPower(to, this.state, this.fx);
    c.actor?.squish(0.7);
  }

  /** Дело лопается: конфетти, глаза падают последними. */
  async pop(c: Card): Promise<void> {
    sfx.play('done');
    const at = c.center;
    this.fx.burst('flake', 34, at.x, at.y, themeColors(c.p.code), 720, 50);
    if (c.actor) for (const n of c.actor.nodes) for (const e of n.eyes) {
      const k = c.k.x;
      const eye = new Container();
      eye.addChild(new Graphics().circle(0, 0, e.info.r + 2.5).fill(e.info.line).circle(0, 0, e.info.r).fill(0xffffff).circle(e.info.r * 0.2, e.info.r * 0.15, e.info.r * 0.55).fill(0x1d1030).circle(-e.info.r * 0.05, -e.info.r * 0.15, e.info.r * 0.18).fill(0xffffff));
      eye.position.set(c.x.x + e.info.x * k, c.y.x + e.info.y * k); eye.scale.set(k);
      this.over.addChild(eye);
      const vx = rand(-90, 90), start = { x: eye.x, y: eye.y }, floor = 690 - e.info.r * k;
      void tween(950, (p) => {
        const t = p * 0.95;
        const fall = start.y - 260 * t + 1100 * t * t;
        eye.position.set(start.x + vx * t, fall < floor ? fall : floor - Math.abs(Math.sin((t - 0.55) * 9)) * 26 * (1 - p));
        eye.rotation = vx * 0.05 * t; eye.alpha = p > 0.8 ? (1 - p) * 5 : 1;
      }, ease.linear).then(() => eye.destroy({ children: true }));
    }
    c.gone = true;
    this.removeCard(c);
    await wait(320);
    this.dying = Math.max(0, this.dying - 1);
  }

  // ---------- перенос ----------

  private offset: Point = { x: 0, y: 0 };
  private grab(c: Card, at: Point): void {
    if (this.armed >= 0) this.disarm();
    this.held = c;
    c.held = true;
    c.vinyl = true;
    this.offset = { x: c.x.x - at.x, y: c.y.x - at.y };
    c.x.hz = c.y.hz = 9; c.x.damp = c.y.damp = 0.8;
    c.lift.to = 1;
    this.raise(c);
    this.hideBubble();
    sfx.play('pick', c.shown);
    this.showHints(c);
  }

  private carry(c: Card, at: Point): void {
    const b = c.box;
    // Рука держит дело за макушку: чем дальше от сегодня, тем мельче.
    const today = this.cal.cols[this.state.day]!;
    const away = at.x > today.x + today.w || at.x < today.x;
    c.k.to = away ? Math.max(c.slot.k * (c.p.fresh ? 1.1 : 0), Math.min(0.88, 270 / b[2])) : Math.max(c.slot.k, Math.min(0.88, 270 / b[2]));
    const y = Math.min(at.y + this.offset.y, at.y - (b[1] + b[3] * 0.2) * c.k.to);
    c.x.to = at.x + this.offset.x * (away ? 0.3 : 1); c.y.to = away ? at.y - (b[1] + b[3] * 0.35) * c.k.to : y;
    this.heat(this.dayAt(at));
  }

  dayAt(p: Point): number {
    if (p.y < 186 || p.y > 735) return -1;
    return this.cal.cols.findIndex((r) => p.x >= r.x && p.x < r.x + r.w);
  }

  private release(c: Card, at: Point): void {
    const day = this.dayAt(at);
    const from = this.state.cells.findIndex((cell) => cell.some((p) => p.id === c.id));
    if (day < 0 || day === from) return this.putBack(c);
    const r = this.game.do({ t: 'move', id: c.id, day });
    if (r.refused) {
      sfx.play('refuse');
      if (day >= 0) this.cal.nod(day);
      return this.putBack(c);
    }
    this.letGo(c);
    if (day === SUNDAY) this.say('sunday'); else if (day === this.state.day + 1) this.say('tomorrow');
    this.sync();
    void wait(150).then(() => {
      if (c.gone) return;
      sfx.play('magnet', c.shown);
      c.actor?.squish(0.85);
      // Соседи подвинулись и посмотрели.
      for (const o of this.cards.values()) if (o !== c && Math.abs(o.slot.x - c.slot.x) < 120) { o.actor?.squish(0.95); this.glance = { at: c, until: clock.now + 0.9 }; }
    });
  }
  private glance: { at: Card; until: number } | null = null;

  private letGo(c: Card): void {
    this.held = null;
    c.held = false;
    if (this.pinned === c && this.state.tutor !== 1) this.pinned = null;
    c.x.hz = c.y.hz = 3.6; c.x.damp = c.y.damp = 0.62;
    c.lift.to = 0;
    this.hideHints();
  }
  /** Перенос не состоялся: дело возвращается на место. */
  private putBack(c: Card): void {
    if (this.held !== c) return;
    this.letGo(c);
    c.place(c.slot);
  }

  private chips: { day: number; root: Container; hot: Sprite; cold: Sprite; n: Sprite; allowed: boolean }[] = [];
  private showHints(c: Card): void {
    this.hints.removeChildren().forEach((x) => x.destroy({ children: true }));
    this.chips = [];
    this.tomorrow.visible = false;
    for (const f of forecast(this.state, c.id)) {
      const only = this.state.tutor < 3 && refuse(this.state, { t: 'move', id: c.id, day: f.day }) === 'tutor';
      const r = this.cal.cols[f.day]!;
      const root = new Container();
      root.position.set(r.x + r.w / 2, 290);
      const text = f.power === null ? '?' : f.power === 0 ? T.gone : String(f.power);
      const word = f.power === 0;
      const w = Math.max(76, widthOf(text, `900 ${word ? 26 : 44}px ${word ? 'Nunito' : 'Rubik'}`) + 30 + (f.pair && f.power !== null ? 38 : 0));
      const hot = sprite(chip(true, Math.ceil(w))), cold = sprite(chip(false, Math.ceil(w)));
      const n = sprite(textTexture(text, { size: word ? 26 : 44, color: '#ffffff', font: word ? 'Nunito' : 'Rubik' }));
      root.addChild(cold, hot, n);
      if (f.pair && f.power !== null) {
        n.x = -18;
        const mark = f.pair === 'unknown' ? sprite(textTexture('?', { size: 40, color: '#FFE45C', font: 'Rubik', outline: '#6b35c9' })) : ui(ICONS[f.pair]);
        mark.x = w / 2 - 27;
        if (f.pair !== 'unknown') mark.scale.set(mark.scale.x * 0.95);
        root.addChild(mark);
      }
      const allowed = f.allowed;
      root.alpha = 0;
      if (!allowed) root.visible = false;
      void tween(140, (k) => { if (!root.destroyed) { root.alpha = only ? 0.55 * k : k; root.scale.set(0.7 + 0.3 * k); } }, ease.back);
      this.hints.addChild(root);
      this.chips.push({ day: f.day, root, hot, cold, n, allowed });
    }
    this.hot = -2;
    this.heat(-1);
  }
  /** Прогноз без переноса: обучение показывает, во что вырастет Стоматолог. */
  showForecast(c: Card | null): void { if (this.held) return; if (c) { this.showHints(c); this.pinned = c; } else if (this.pinned) { this.pinned = null; this.hideHints(); } }
  private pinned: Card | null = null;
  private heat(day: number): void {
    if (day === this.hot) return;
    this.hot = day;
    const target = this.chips.find((x) => x.day === day && x.allowed);
    for (const c of this.chips) { c.hot.visible = c === target; c.cold.visible = c !== target; c.n.tint = c === target ? 0xffffff : 0x9b5cf6; }
    this.highlight(target ? day : -1);
  }
  private highlight(day: number): void {
    const g = this.cal.glow;
    g.visible = day >= 0;
    if (day < 0) return;
    const r = this.cal.cols[day]!;
    setLabel(g, dashed(Math.round(r.w - 10), 434));
    g.position.set(r.x + r.w / 2, 471);
  }
  private hideHints(): void {
    this.hints.removeChildren().forEach((x) => x.destroy({ children: true }));
    this.chips = [];
    this.hot = -1;
    this.highlight(-1);
    this.drawTomorrow();
    if (this.pinned && !this.pinned.gone && this.state.tutor === 1 && !this.held) this.showHints(this.pinned);
  }

  // ---------- еда ----------

  armFood(slot: number): void {
    const food = this.state.foods[slot];
    if (!food || this.playing) return;
    if (this.armed === slot) return this.disarm();
    if (NEEDS_TARGET.has(food) && this.state.phase === 'day') {
      this.armed = slot;
      this.hud.note(T.target[food as 'pelmeni' | 'ice' | 'kompot']);
      sfx.play('pick');
      return;
    }
    this.useFood(slot, null);
  }
  disarm(): void { this.armed = -1; }
  get armedSlot(): number { return this.armed; }

  useFood(slot: number, c: Card | null): void {
    const food = this.state.foods[slot] as Food;
    const r = this.game.do(c ? { t: 'food', slot, id: c.id } : { t: 'food', slot });
    this.armed = -1;
    if (r.refused) { sfx.play('refuse'); if (c) c.actor?.squish(0.93); return; }
    sfx.play(food === 'pelmeni' ? 'hit' : 'gulp');
    const spot = this.hud.foodAt(slot);
    this.fx.burst('dot', 10, spot.x, spot.y, ['#FFF8E7', '#FFC22E', '#FF8A3D'], 300);
    if (c) {
      const at = c.center;
      const hitEvent = r.events.find((e) => e.t === 'hit');
      if (food === 'kompot') { this.fx.burst('dot', 24, at.x, at.y, ['#FF4B6E', '#C01548', '#FFB3C7'], 460, 30); }
      if (food === 'ice') { this.fx.burst('shard', 18, at.x, at.y, ['#D9F5FF', '#8FD3E8', '#FFFFFF'], 420, 30); }
      if (hitEvent && r.events.some((e) => e.t === 'done')) { c.gone = true; this.dying++; this.impact(c, 0, at); void this.pop(c).then(() => this.sync()); this.hud.set(this.state); return; }
      if (hitEvent) this.impact(c, hitEvent.to, at);
    }
    this.sync();
    if (c && food !== 'pelmeni') c.actor?.squish(0.7);
  }

  // ---------- утро ----------

  /** Дела падают сверху с перерывом 120 мс и говорят реплику. */
  async arrive(events: GameEvent[]): Promise<void> {
    const s = this.state;
    const list = events.filter((e) => e.t === 'arrive');
    const cards: Card[] = [];
    for (const e of list) {
      const p = s.cells.flat().find((x) => x.id === e.id)
        ?? { id: e.id, code: e.code, power: e.power, age: 0, sticker: e.sticker, parts: [e.code], fresh: false, iced: false };
      const c = this.cards.get(e.id) ?? this.addCard({ ...p, power: e.power });
      c.shown = e.power;
      c.root.visible = c.shadow.visible = false;
      cards.push(c);
    }
    const all = s.cells[s.day]!.map((p) => this.cards.get(p.id)).filter((c): c is Card => !!c);
    for (const c of cards) if (!all.includes(c)) all.push(c);
    for (const c of all) c.showName(true);
    this.layoutCell(s.day, all);
    await Promise.all(cards.map(async (c, i) => {
      await wait(i * 120);
      if (c.gone) return;
      c.place(c.slot, true);
      c.root.visible = c.shadow.visible = true;
      const y = c.y.x;
      await tween(260, (k) => { if (!c.held && !c.gone) { c.y.x = y - 620 * (1 - k); c.y.v = 0; } }, ease.in);
      if (c.gone) return;
      sfx.play('magnet', c.shown);
      if (KINDS[c.p.code].nature === 'bomb3' && !c.hidden) sfx.play('fuse');
      c.actor?.squish(0.72);
      this.fx.burst('dot', 5, c.slot.x, c.slot.feet, ['#ffffff'], 160, 30);
    }));
    const first = cards.find((c) => !c.gone);
    if (first) this.speak(first, 2600);
  }

  // ---------- реплики и записки ----------

  speak(c: Card, ms: number): void {
    if (c.hidden || c.gone || this.isNight) return;
    const line = T.lines[c.p.code];
    const font = '700 30px Caveat';
    // Длинную реплику рвем по предложению, а не посреди фразы.
    const text = widthOf(line, font) > 210 ? line.replace(/([.!?]) (?=[^.!?]+[.!?]*$)/, '$1\n') : line;
    this.bubbleOf = c;
    this.bubble.removeChildren().forEach((x) => x.destroy());
    const parts = text.split('\n');
    const lines = widthOf(line, font) > 210 ? 2 : 1;
    const w = clamp((parts.length > 1 ? Math.max(...parts.map((x) => widthOf(x, font))) : widthOf(text, font) / lines + 24) + 46, 130, 380), h = lines === 1 ? 58 : 88;
    const bg = sprite(cached(`bubble|${Math.round(w)}|${h}`, () => paint(w + 30, h + 60, w / 2 + 15, h / 2 + 12, (g) => {
      g.shadowColor = 'rgba(18,35,63,.35)'; g.shadowBlur = 12; g.shadowOffsetX = 4; g.shadowOffsetY = 8;
      g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 22); g.moveTo(-w * 0.18, h / 2 - 4); g.lineTo(-w * 0.3, h / 2 + 26); g.lineTo(-w * 0.02, h / 2 - 4); g.fillStyle = '#fff'; g.fill();
    })));
    this.bubble.addChild(bg, sprite(textTexture(text, { size: 30, color: '#3a2b52', font: 'Caveat', wrap: w - 34, fit: h - 8, line: 1.02 })));
    const top = c.slot.feet - c.box[3] * c.slot.k;
    this.bubble.position.set(clamp(c.slot.x + w * 0.22, w / 2 + 8, 1592 - w / 2), Math.max(228, top - h / 2 - 22));
    this.bubble.visible = true;
    this.bubbleUntil = clock.now + ms / 1000;
    void tween(200, (k) => { this.bubble.scale.set(0.6 + 0.4 * k); this.bubble.alpha = Math.min(1, k * 2); }, ease.back);
    sfx.talk(c.shown);
    c.actor?.squish(1.06);
  }
  hideBubble(): void { this.bubbleOf = null; this.bubbleUntil = 0; this.bubble.visible = false; }

  /** Записка по случаю: не чаще раза в день. */
  say(key: NoteKey, force = false): void {
    const s = this.state;
    const day = s.week * 10 + s.day;
    // В первую неделю говорит обучение, остальные записки ждут.
    if (s.scripted && s.week === 1 && s.phase === 'day') return;
    if (!force && this.noteDay === day) return;
    if (!force) this.noteDay = day;
    const list = T.notes[key];
    this.hud.note(list[Math.floor(Math.random() * list.length)]!);
  }

  /** Сменился язык: все надписи заново. */
  onRelabel: () => void = () => {};
  relabel(): void {
    this.onRelabel();
    this.hud.set(this.state);
    this.cal.redraw();
    this.tomorrowKey = '';
    if (this.state.phase === 'day') { this.sync(); this.say('morning', true); }
    this.hideBubble();
  }

  // ---------- сон ----------

  sleep(): void {
    if (this.playing) return;
    if (this.state.phase === 'day' && !refuse(this.state, { t: 'endDay' })) { sfx.play('switch'); this.onSleep(); return; }
    sfx.play('refuse');
    for (const p of this.state.cells[this.state.day]!) this.cards.get(p.id)?.actor?.squish(0.86);
  }

  setNight(on: boolean): void {
    if (on === this.isNight) return;
    this.isNight = on;
    this.bgNight.visible = this.vignette.visible = on; this.bgDay.visible = !on;
    this.menu.tint = on ? 0x4a4f9a : 0xffffff;
    this.cal.setNight(on);
    this.hud.night(on);
    this.hud.retitle(this.cal.today);
    this.drawSeam();
    this.drawBossTape();
    this.drawTomorrow();
    for (const c of this.cards.values()) c.setNight(on, this.state);
    if (on) this.hideBubble();
  }

  // ---------- кадр ----------

  private lastPointer = { x: 0, y: 0, t: -9 };
  update(dt: number): void {
    const p = this.input.pointer;
    if (Math.hypot(p.x - this.lastPointer.x, p.y - this.lastPointer.y) > 2) this.lastPointer = { x: p.x, y: p.y, t: clock.now };
    const alert = clock.now - this.lastPointer.t < 2.5;
    if (this.glance && clock.now > this.glance.until) this.glance = null;
    for (const c of this.cards.values()) {
      const a = c.actor;
      if (a) {
        let look: Point | null = null;
        if (this.held && this.held !== c) look = this.held.center;
        else if (this.glance && this.glance.at !== c && !this.glance.at.gone) look = this.glance.at.center;
        else if (alert && !this.isNight) look = p;
        else {
          // В покое косится на соседа по клетке.
          let best = 260;
          for (const o of this.cards.values()) {
            if (o === c) continue;
            const d = Math.hypot(o.slot.x - c.slot.x, o.slot.feet - c.slot.feet);
            if (d < best) { best = d; look = o.center; }
          }
        }
        a.gaze = look ? { x: (look.x - c.x.x) / c.k.x, y: (look.y - c.y.x) / c.k.x } : null;
        a.lean.to = c.held && !a.vinyl ? clamp(-c.x.v * 0.00042, -0.21, 0.21) : 0;
        if (a.vinyl) this.shine(c);
      }
      c.update(dt);
      const hint = c === this.hintCard && !this.held;
      if (hint) c.root.scale.set(c.k.x * (1 + 0.035 * Math.sin(clock.now * 7)));
    }
    if (this.hintDay >= 0 && !this.held && !this.playing) { this.highlight(this.hintDay); this.cal.glow.alpha = 0.55 + 0.45 * Math.sin(clock.now * 5); } else if (this.cal.glow.alpha !== 1) { this.cal.glow.alpha = 1; if (!this.held) this.highlight(-1); }
    if (this.bubble.visible && clock.now > this.bubbleUntil) this.bubble.visible = false;
    this.hud.update(dt);
    this.fx.update(dt);
  }

  /** Лампа морозилки ночью: где висит и насколько горит. null – горит день. */
  lamp: { x: number; y: number; power: number } | null = null;
  /** Свет персонажа: днем сверху слева и чуть за курсором, ночью – лампа. */
  shine(c: Card): void {
    const a = c.actor!, b = a.box, k = c.k.x;
    const h = b[3];
    if (this.isNight) {
      const l = this.lamp ?? { x: c.x.x, y: 0, power: 0 };
      const lx = (l.x - c.x.x) / k, ly = (l.y - c.y.x) / k;
      // Лампа далеко, но светить должна сбоку-сверху: приближаем ее к персонажу по той же линии.
      const d = Math.hypot(lx, ly) || 1, r = Math.min(d, h * 1.1);
      a.light = { x: (lx / d) * r, y: (ly / d) * r, z: h * 0.65, night: 1, lamp: l.power };
      c.fall = [clamp(-lx * 0.05, -26, 26), 14];
    } else {
      const p = this.input.pointer;
      const dx = clamp((p.x - c.x.x) / k, -400, 400) * 0.14, dy = clamp((p.y - c.y.x) / k, -300, 300) * 0.08;
      a.light = { x: b[0] + b[2] * 0.22 + dx, y: b[1] + h * 0.02 + dy, z: h * 0.66, night: 0, lamp: 0 };
      c.fall = [5 - dx * 0.08, 12];
    }
  }

  destroy(): void {
    for (const off of this.offs) off();
    for (const z of this.zones) this.input.remove(z);
    for (const z of this.zoneOf.values()) this.input.remove(z);
    this.root.destroy({ children: true });
  }
}
