// Дверца холодильника: день, ночь и босс происходят на одном экране.
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { HALF, KINDS, MAX_FOODS, MAX_HABITS, SUNDAY } from '../core/content.ts';
import { NEEDS_TARGET, biteOf, isUp, listDays, yearDue, yearPower } from '../core/items.ts';
import { hitCost, marksOf, type MarkKey } from '../core/marks.ts';
import { problemName } from '../core/names.ts';
import { forecast, sundayForecast, tagOf } from '../core/preview.ts';
import { arrivalsFor, refuse } from '../core/rules.ts';
import type { Food, GameEvent, Habit, Problem, Refusal, State } from '../core/types.ts';
import { L, T, fill, lang, type NoteKey } from '../i18n/index.ts';
import type { Vars } from '../i18n/lessons.ts';
import type { Stage } from './app.ts';
import { piece, ui } from './assets.ts';
import { sfx } from './audio.ts';
import { Calendar, dashed } from './calendar.ts';
import { Card, tagText, themeColors } from './card.ts';
import type { Game } from './game.ts';
import { Hud } from './hud.ts';
import { inRect, type Input, type Point, type Zone } from './input.ts';
import { clamp, clock, ease, freeze, onFrame, rand, tween, wait } from './juice.ts';
import { futureSlots, todaySlots } from './layout.ts';
import { Links } from './links.ts';
import { Info, pill, popPill, type Mood } from './marks.ts';
import { Particles } from './particles.ts';
import { cached, paint, plate, setLabel, sprite, textTexture, widthOf } from './text.ts';

type OutcomeIcon = 'door' | 'gift' | 'teeth' | 'tapeRoll';
export const ICONS: Record<'C' | 'G' | 'E' | 'M', OutcomeIcon> = { C: 'door', G: 'gift', E: 'teeth', M: 'tapeRoll' };

const chip = (hot: boolean, w: number) => cached(`chip|${hot}|${w}`, () => paint(w + 8, 68, w / 2 + 4, 34, (g) => {
  g.beginPath(); g.roundRect(-w / 2, hot ? -30 : -26, w, hot ? 60 : 52, hot ? 18 : 16); g.fillStyle = hot ? '#9B5CF6' : 'rgba(155,92,246,.18)'; g.fill();
}));

/** Имя и действие вещи; у усиленной привычки действие новое. */
export const goodsText = (s: State, item: Habit | Food, up = isUp(s, item as Habit)): { name: string; text: string } =>
  ({ name: T.goods[item].name, text: up ? L.fall.up[item as Habit] : T.goods[item].text });

export class Door {
  readonly root = new Container();
  readonly hud = new Hud();
  readonly cal = new Calendar();
  readonly cards = new Map<number, Card>();
  readonly shadows = new Container();
  readonly cardLayer = new Container();
  readonly topLayer = new Container();
  /** Знаки знакомства и линии: над карточками, под числами над днями. */
  readonly links = new Links(this);
  readonly fx = new Particles();
  readonly over = new Container();
  /** Поверх дверцы и ее сцен: уроки, ярлыки, карточки по наведению. Живет рядом с дверцей, а не внутри. */
  readonly signs = new Container();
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
  /** «Список дел»: листки с гостями на завтра и, с усилением, на послезавтра. */
  private readonly tomorrow = new Container();
  private readonly slips: { root: Container; key: string }[] = [];
  private zones: Zone[] = [];
  private readonly offs: (() => void)[] = [];
  /** Идет ночь, утро или сцена: щелчки ее ускоряют. */
  playing = false;
  /** Какой экран ждет игрока: для тестов и отладки. */
  mark: 'lesson' | 'day' | 'boss' | 'giveup' | 'photo' | 'rest' | 'back' | 'shop' | 'end' = 'day';
  isNight = false;
  held: Card | null = null;
  private hot = -1;
  private armed = -1;
  private dying = 0;
  private noteDay = -1;
  private tapped = 0;
  onSleep: () => void = () => {};
  onMenu: () => void = () => {};
  /** Фейерверк ушел в босса: дальше показывает сцена боя. */
  onLaunch: (events: GameEvent[], from: Point) => void = () => {};
  /** «На главную» с экрана победы или поражения. */
  onQuit: () => void = () => {};
  /** Дела молчат, пока говорит урок. */
  hush: () => boolean = () => false;
  /** Урок на экране (не подсказка по случаю): наведение на дело молчит. */
  taught: () => boolean = () => false;
  /** Урок затемнил дверцу: подсказки по наведению не выходят. */
  dimmed = false;
  /** Действие не прошло, потому что урок просит другое. */
  onStray: () => void = () => {};
  /** Открылась карточка по наведению. */
  onInfo: () => void = () => {};
  /** Урок о нервах пугает последние яйца, даже если все хорошо. */
  scare = 0;

  constructor(stage: Stage, game: Game, input: Input) {
    this.stage = stage;
    this.game = game;
    this.input = input;
    this.root.addChild(this.bgDay, this.bgNight, this.seam, this.cal, this.tomorrow, this.shadows, this.cardLayer, this.topLayer, this.links.root, this.hints, this.hud.root, this.vignette, this.scene, this.front, this.bubble, this.over, this.fx);
    this.bgNight.visible = this.vignette.visible = false;
    this.vignette.anchor.set(0);
    this.menuButton();
    this.helpButton();
    this.infoZones();
    for (const key of ['clock', 'sick', 'frost'] as const) this.markZone(key);
    this.hud.shows = () => { const t = game.teaching, late = this.state.phase === 'boss' || this.state.phase === 'shop'; return { goods: !t, coupons: !t || late, note: !t }; };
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

  /** Синий магнит «?»: лист «Как играть». */
  readonly help = new Container();
  onHelp: () => void = () => {};
  private get helpShown(): boolean { const { phase } = this.state; return !this.game.teaching || phase === 'boss' || phase === 'shop' || this.game.seen('nerves'); }
  private helpButton(): void {
    const c = this.help;
    c.addChild(sprite(cached('help', () => paint(84, 84, 42, 39, (g) => {
      g.shadowColor = 'rgba(18,35,63,.34)'; g.shadowBlur = 14; g.shadowOffsetX = 5; g.shadowOffsetY = 12;
      g.fillStyle = '#1b4f9c'; g.beginPath(); g.arc(0, 4, 26, 0, 7); g.fill(); g.shadowColor = 'transparent';
      const f = g.createRadialGradient(-7, -11, 0, -7, -11, 42); f.addColorStop(0, '#9cc9ff'); f.addColorStop(0.42, '#2F8BFF'); f.addColorStop(1, '#2468cc');
      g.fillStyle = f; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
      g.font = '900 34px Nunito'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('?', 0, 12);
    }))));
    c.position.set(1566, 52);
    this.hud.root.addChild(c);
    this.zone({ z: 8, hit: (x, y) => c.visible && Math.hypot(x - 1566, y - 52) < 40, cursor: 'pointer', tap: () => { if (!this.playing) this.onHelp(); } });
  }

  // ---------- ярлыки и карточки по наведению ----------

  private denied: Sprite | null = null;
  /** Отказ объясняет себя: звук, красный ярлык с причиной, один на экране. */
  deny(key: keyof typeof L.refuse, x: number, y: number, vars: Vars = {}): void {
    sfx.play('refuse');
    if (this.denied && !this.denied.destroyed) this.denied.destroy();
    this.denied = popPill(this.signs, fill(L.refuse[key], vars), 'bad', x, y, 1500);
    this.refusal = key;
    if (key === 'tutor') this.onStray();
  }
  /** Встреча, которая сейчас на экране: для тестов. */
  meeting = '';
  /** Что написано про воскресенье и сколько яиц боится: для тестов. */
  outlook = { tape: '', verdict: '', scared: 0 };
  /** Последний отказ: для тестов. */
  refusal = '';
  private denyMove(why: Refusal, at: Point, day: number): void {
    const vars = { n: this.state.cells[day]?.length ?? 0 };
    if (why === 'full' || why === 'urgent' || why === 'badDay' || why === 'notToday' || why === 'tutor') this.deny(why, at.x, at.y - 60, vars);
    else sfx.play('refuse');
  }

  private info: Info | null = null;
  private infoAt: { t: number; open: () => void } | null = null;
  private infoUntil = Infinity;
  /** Белая карточка: y – край, от которого она растет вверх или вниз. */
  private showInfo(head: string, body: string, x: number, y: number, grow: 'up' | 'down' | 'mid', ms = Infinity): void {
    this.hideInfo();
    const c = this.info = new Info(head, body);
    c.position.set(clamp(x, Info.W / 2 + 8, 1592 - Info.W / 2), clamp(grow === 'up' ? y - c.h / 2 : grow === 'down' ? y + c.h / 2 : y, c.h / 2 + 8, 892 - c.h / 2));
    this.signs.addChild(c);
    this.infoUntil = clock.now + ms / 1000;
    this.hideBubble();
    this.onInfo();
  }
  hideInfo(): void { this.infoAt = null; this.info?.destroy(); this.info = null; }
  get infoOpen(): boolean { return !!this.info; }

  /** Мышью – через 350 мс, пальцем – по нажатию. */
  private infoZones(): void {
    const s = (): State => this.state;
    const add = (key: 'spoons' | 'nerves' | 'coupons' | 'goal' | 'boss' | 'habitSlot' | 'foodSlot', hit: (x: number, y: number) => boolean, x: number, y: number, grow: 'up' | 'down'): void => {
      const open = (ms?: number): void => {
        // После отпуска цель другая, и в ней сразу видно, что вернется 31 декабря.
        const [head, body] = key === 'goal' && s().week > HALF ? L.fall.goal : L.hover[key];
        this.showInfo(head!, fill(body!, { n: yearPower(s()) }), x, y, grow, ms);
      };
      this.zone({
        z: 3, cursor: 'help', hit: (px, py) => !this.playing && this.armed < 0 && hit(px, py),
        hover: (on) => { this.hideInfo(); if (on) this.infoAt = { t: clock.now + 0.35, open }; },
        tap: () => open(3500),
      });
    };
    add('spoons', inRect(40, 742, 962, 130), 240, 700, 'up');
    add('nerves', inRect(1062, 756, 394, 98), 1259, 744, 'up');
    add('coupons', (x, y) => this.hud.shows().coupons && inRect(972, 36, 126, 116)(x, y), 1036, 176, 'down');
    add('goal', inRect(1126, 24, 160, 122), 1206, 176, 'down');
    add('boss', (x, y) => !!this.bossTape?.visible && inRect(1322, 648, 226, 88)(x, y), 1400, 640, 'up');
    add('habitSlot', (x, y) => this.hud.shows().goods && s().habits.length < MAX_HABITS && inRect(this.hud.habitAt(s().habits.length).x - 32, 50, (MAX_HABITS - s().habits.length) * 64, 98)(x, y), 606, 176, 'down');
    add('foodSlot', (x, y) => this.hud.shows().goods && s().foods.length < MAX_FOODS && inRect(this.hud.foodAt(s().foods.length).x - 32, 50, (MAX_FOODS - s().foods.length) * 68, 98)(x, y), 874, 176, 'down');
  }

  /** Магниты пометок недели объясняют себя, как все остальное. */
  private markZone(key: MarkKey): void {
    const open = (ms?: number): void => { const at = this.cal.markAt(key), [head, body] = L.fall.marks[key]; if (at) this.showInfo(head!, body!, at.x, 268, 'down', ms); };
    this.zone({
      z: 11, cursor: 'help', hit: (x, y) => { const at = this.playing || this.armed >= 0 || this.isNight || this.state.phase !== 'day' ? null : this.cal.markAt(key); return !!at && Math.hypot(x - at.x, y - at.y) < 34; },
      hover: (on) => { this.hideInfo(); if (on) this.infoAt = { t: clock.now + 0.35, open }; },
      tap: () => open(3500),
    });
  }

  /** Что значит бирка дела: общий текст характера, а если часть срока прошла – сколько осталось. */
  private meaning(p: Problem): string {
    const t = tagOf(this.state, p), now = L.hover.now, nature = KINDS[p.code].nature;
    const base = (k: keyof typeof L.natures): string => L.natures[k][1]!;
    switch (t.t) {
      case 'iced': return p.iced ? now.iced : L.fall.marks.frost[1]!;
      case 'waits': return base('flat');
      case 'leaves': return t.nights === 2 ? base('gone2') : fill(now.leaves, { n: t.nights });
      case 'boom': return t.nights === 3 ? base('bomb3') : fill(now.boom, { n: t.nights });
      case 'gift': return fill(now.gift, { n: t.nights });
      case 'minus': return t.n === 1 ? base('minus1') : fill(now.minus, { n: t.n });
      default: return nature === 'gift2' || nature === 'gift3' ? base('gift') : base(nature);
    }
  }
  /** Карточка дела: цена, бирка, с кем его можно свести сейчас и кого еще оно знает. Встает над головой, чтобы не закрыть соседей и их знаки. */
  private cardInfo(c: Card, ms?: number): void {
    if (c.gone || this.dimmed) return;
    const { p } = c;
    const show = (head: string, body: string): void => {
      const top = c.slot.feet - c.box[3] * c.slot.k - 27;
      if (top - Info.tall(head, body) >= 70) return this.showInfo(head, body, c.center.x, top, 'up', ms);
      const half = Math.max(60, (c.box[2] / 2) * c.k.x) + 14 + Info.W / 2;
      this.showInfo(head, body, c.center.x + half + Info.W / 2 > 1592 ? c.center.x - half : c.center.x + half, c.center.y, 'mid', ms);
    };
    if (c.hidden) return show(T.envelope, L.tips.envelope);
    const name = (code: Problem['code']): string => KINDS[code][lang].name;
    const near = [...new Set(this.links.of(c.id).map((l) => this.cards.get(l.a === c.id ? l.b : l.a)!.p.code))];
    const pals = this.state.journal.map((k) => k.split('+') as Problem['code'][]).filter((k) => k.includes(p.code)).map(([a, b]) => (a === p.code ? b! : a!)).filter((x) => !near.includes(x));
    show(problemName(p, lang), [
      fill(L.hover.card, { n: c.shown }), `[${tagText(tagOf(this.state, p))}] ${this.meaning(p)}`,
      ...(near.length ? [fill(L.hover.near, { who: near.map(name).join(', ') })] : []),
      ...(pals.length ? [fill(L.hover.friends, { who: pals.map(name).join(', ') })] : []),
    ].join('\n'));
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
    const t = goodsText(this.state, item);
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
      hover: (on) => {
        this.hideInfo();
        this.hovered = on ? c : null;
        if (!on || this.playing || this.held) return;
        this.speak(c, 2200);
        this.infoAt = { t: clock.now + 0.7, open: () => this.cardInfo(c) };
      },
      long: () => this.cardInfo(c, 4000),
      drag: {
        start: (at) => this.grab(c, at),
        move: (at) => this.carry(c, at),
        drop: (at) => this.release(c, at),
        cancel: () => this.putBack(c),
      },
    };
    // Дело чужого дня трогать нельзя, но на нажатие оно отвечает, почему.
    const no = (): void => { this.hideInfo(); c.actor?.squish(0.9); this.deny('notToday', c.center.x, c.slot.feet - c.box[3] * c.slot.k - 26); };
    const idle: Zone = {
      z: 9, cursor: 'help',
      hit: (x, y) => !this.playing && !c.gone && this.state.phase === 'day' && !this.canTouch(c) && c.hits(x, y),
      tap: no, hover: (on) => { this.hideInfo(); this.hovered = on ? c : null; if (on && !this.playing && !this.held) this.infoAt = { t: clock.now + 0.7, open: () => this.cardInfo(c) }; },
      long: () => this.cardInfo(c, 4000),
      drag: { start: no, move: () => {}, drop: () => {}, cancel: () => {} },
    };
    this.input.add(zone); this.input.add(idle);
    this.zoneOf.set(c, [zone, idle]);
    return c;
  }
  private readonly zoneOf = new Map<Card, Zone[]>();
  private hovered: Card | null = null;
  /** Дело под курсором или под пальцем, пока его держат. */
  get pointed(): Card | null {
    if (this.taught()) return null;
    const { pressed } = this.input;
    const c = this.hovered ?? (pressed ? [...this.zoneOf].find(([, list]) => list.includes(pressed))?.[0] : null) ?? null;
    return c && !c.gone ? c : null;
  }

  removeCard(c: Card): void {
    for (const z of this.zoneOf.get(c) ?? []) this.input.remove(z);
    this.zoneOf.delete(c);
    if (this.hovered === c) this.hovered = null;
    this.cards.delete(c.id);
    if (this.held === c) { this.held = null; this.hideHints(); }
    if (this.bubbleOf === c) this.hideBubble();
    c.destroy();
  }

  /** Можно ли взять или ударить: сегодняшнее, перенесенное сегодня, а с едой в руке – любое. */
  canTouch(c: Card): boolean {
    const s = this.state;
    if (s.phase !== 'day') return false;
    if (this.armed >= 0) return true;
    return c.p.fresh || s.cells[s.day]!.some((p) => p.id === c.id);
  }
  private isToday(c: Card): boolean { return this.state.cells[this.state.day]!.some((p) => p.id === c.id); }

  /** Приводит карточки к состоянию ядра. Анимация силы остается за ударами. */
  sync(instant = false): void {
    const s = this.state;
    this.cal.setMarks(marksOf(s));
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
    const slots = day === s.day ? todaySlots(col, bodies) : futureSlots(col, bodies, day === SUNDAY, day === SUNDAY && s.phase === 'day', (day > s.day && day <= Math.min(5, s.day + listDays(s))) || (day === SUNDAY && yearDue(s) > 0));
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
  private verdict: Sprite | null = null;
  private yearSum: Sprite | null = null;
  /** Лента с силой босса к утру воскресенья, под ней – хватит ли ложек; если нет, последние яйца боятся. */
  drawBossTape(): void {
    const s = this.state;
    const f = sundayForecast(s);
    const year = yearDue(s), show = s.phase === 'day' && (s.cells[SUNDAY]!.length > 0 || year > 0) && !this.isNight;
    const short = f.power - f.hits;
    if (!this.bossTape) { this.bossTape = new Sprite(Texture.EMPTY); this.bossTape.rotation = -0.05; this.root.addChildAt(this.bossTape, this.root.getChildIndex(this.hints)); }
    this.bossTape.visible = show;
    // В последнюю неделю на воскресенье уже записаны трое самых больших.
    if (!this.yearSum) { this.yearSum = new Sprite(Texture.EMPTY); this.root.addChildAt(this.yearSum, this.root.getChildIndex(this.hints)); }
    this.yearSum.visible = show && year > 0;
    if (this.yearSum.visible) {
      const r = this.cal.cols[SUNDAY]!;
      setLabel(this.yearSum, pill(fill(L.fall.yearSum, { n: year }), 'bad').texture);
      this.yearSum.position.set(r.x + r.w / 2, 273); this.yearSum.scale.set(Math.min(1, (r.w - 14) / (this.yearSum.texture.width - 24)));
    }
    if (!this.verdict) { this.verdict = new Sprite(Texture.EMPTY); this.root.addChildAt(this.verdict, this.root.getChildIndex(this.hints)); }
    // С конвертом про «хватит» никто не знает, а «не хватит» верно и без него.
    this.verdict.visible = show && (short > 0 || !f.envelope);
    const scared = this.scare || (show && short > 0 ? Math.min(s.nerves, biteOf(s, short)) : 0);
    this.hud.fear(scared);
    this.outlook = { tape: '', verdict: '', scared };
    if (show) {
      const mood: Mood = short > 0 ? 'bad' : short === 0 ? 'tight' : 'good';
      const verdict = short > 0 ? fill(L.forecast.short, { n: short }) : short === 0 ? L.forecast.exact : L.forecast.enough;
      setLabel(this.verdict, pill(verdict, mood).texture);
      this.verdict.position.set(1435, 717);
      const text = f.envelope && !f.power ? T.bossSum(0).replace('0', '?') : T.bossSum(f.power) + (f.envelope ? '+?' : f.friends ? '?' : '');
      this.outlook = { tape: text, verdict: this.verdict.visible ? verdict : '', scared };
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

  /** «Список дел»: листок с гостями на завтра, с усилением – и на послезавтра. */
  private drawTomorrow(): void {
    const s = this.state, days = s.phase === 'day' && !this.isNight ? listDays(s) : 0;
    this.tomorrow.visible = days > 0;
    for (let i = 0; i < 2; i++) {
      const slip = this.slips[i] ??= { root: this.tomorrow.addChild(new Container()), key: '' }, day = s.day + 1 + i;
      slip.root.visible = i < days && day < SUNDAY;
      if (!slip.root.visible) { slip.key = ''; continue; }
      const r = this.cal.cols[day]!, key = `${s.week}.${day}.${i}.${lang}`;
      slip.root.position.set(r.x + r.w / 2, 288);
      if (key === slip.key) continue;
      slip.key = key;
      this.fillSlip(slip.root, day, i ? T.days[day]! : T.tomorrowList);
    }
  }
  private fillSlip(root: Container, day: number, title: string): void {
    const list = arrivalsFor(this.state, day);
    root.removeChildren().forEach((c) => c.destroy({ children: true }));
    root.addChild(sprite(cached('slip', () => paint(200, 90, 100, 42, (g) => {
      g.shadowColor = 'rgba(18,35,63,.3)'; g.shadowBlur = 10; g.shadowOffsetX = 4; g.shadowOffsetY = 7;
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-86, -32, 172, 66, 6); g.fill();
    }))));
    const head = sprite(textTexture(list.length ? title : `${title}: ${T.nobody}`, { size: 14, color: '#5b4a86', weight: 800, wrap: 160, fit: 30 }));
    head.y = list.length ? -21 : 0;
    root.addChild(head);
    list.forEach((a, i) => {
      const mini = this.miniature(a.code, a.power, a.sticker === 'envelope');
      mini.position.set((i - (list.length - 1) / 2) * 42, 12);
      root.addChild(mini);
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
    this.hideInfo();
    if (!this.isToday(c)) { c.actor?.squish(0.9); this.deny('notToday', c.center.x, c.slot.feet - c.box[3] * c.slot.k - 26); return; }
    this.hit(c);
  }

  hit(c: Card): void {
    const before = this.hud.spoonCount, cost = hitCost(this.state);
    const r = this.game.do({ t: 'hit', id: c.id });
    if (r.refused) {
      const y = c.slot.feet - c.box[3] * c.slot.k - 26;
      if (r.refused === 'noSpoons') { this.say('noSpoons'); this.deny('noSpoons', c.center.x, y); }
      else if (r.refused === 'sick') this.deny('sick', c.center.x, y);
      else if (r.refused === 'tutor') this.deny('tutor', c.center.x, y);
      else sfx.play('refuse');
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
    this.hud.minus(cost);
    this.drawBossTape();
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
    this.hideInfo();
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
      this.denyMove(r.refused, at, day);
      this.cal.nod(day);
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
    if (r.refused) {
      if (r.refused === 'useless') this.deny(food === 'ice' ? 'iced' : 'nervesFull', this.hud.foodAt(slot).x, 190);
      else if (r.refused === 'tutor' || r.refused === 'sundayOnly' || r.refused === 'noBoss') this.deny(r.refused, this.hud.foodAt(slot).x, 190);
      else sfx.play('refuse');
      c?.actor?.squish(0.93);
      return;
    }
    const spot = this.hud.foodAt(slot);
    if (food === 'firework') { this.sync(); this.onLaunch(r.events, spot); return; }
    sfx.play(food === 'pelmeni' ? 'hit' : 'gulp');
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
    if (c.hidden || c.gone || this.isNight || this.hush()) return;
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
    if (this.game.teaching && s.phase === 'day') return;
    if (!force && this.noteDay === day) return;
    if (!force) this.noteDay = day;
    const list = T.notes[key];
    this.hud.note(list[Math.floor(Math.random() * list.length)]!);
  }

  /** Сменился язык: все надписи заново. */
  onRelabel: () => void = () => {};
  relabel(): void {
    this.hideInfo();
    this.hud.set(this.state);
    this.cal.redraw();
    for (const x of this.slips) x.key = '';
    if (this.state.phase === 'day') { this.sync(); this.say('morning', true); }
    this.hideBubble();
    this.onRelabel();
  }

  // ---------- сон ----------

  sleep(): void {
    if (this.playing) return;
    if (this.state.phase === 'day' && !refuse(this.state, { t: 'endDay' })) { sfx.play('switch'); this.onSleep(); return; }
    const why = this.state.phase === 'day' ? refuse(this.state, { t: 'endDay' }) : null;
    if (why === 'notEmpty') this.deny('notEmpty', 1184, 738); else if (why === 'tutor') this.deny('tutor', 1400, 700); else sfx.play('refuse');
    if (this.state.phase === 'day') for (const p of this.state.cells[this.state.day]!) this.cards.get(p.id)?.actor?.squish(0.86);
  }

  setNight(on: boolean): void {
    if (on === this.isNight) return;
    this.isNight = on;
    this.bgNight.visible = this.vignette.visible = on; this.bgDay.visible = !on;
    this.menu.tint = this.help.tint = on ? 0x4a4f9a : 0xffffff;
    this.cal.setNight(on);
    this.hud.night(on);
    this.hud.retitle(this.cal.today);
    this.drawSeam();
    this.drawBossTape();
    this.drawTomorrow();
    for (const c of this.cards.values()) c.setNight(on, this.state);
    if (on) { this.hideBubble(); this.hideInfo(); }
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
    }
    this.links.update(dt);
    this.help.visible = this.helpShown;
    if (this.infoAt && clock.now >= this.infoAt.t) { const { open } = this.infoAt; this.infoAt = null; if (!this.playing && !this.held && !this.dimmed) open(); }
    if (this.info && (clock.now > this.infoUntil || this.playing)) this.hideInfo();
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
    for (const list of this.zoneOf.values()) for (const z of list) this.input.remove(z);
    this.signs.destroy({ children: true });
    this.root.destroy({ children: true });
  }
}
