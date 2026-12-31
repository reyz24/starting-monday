// Морозилка сверху и рейлинг снизу: все, что вокруг календаря.
import { Container, Graphics, Sprite } from 'pixi.js';
import { FRIDGES, HALF, MAX_FOODS, MAX_HABITS, WEEKS, monthOf } from '../core/content.ts';
import { hitsLeft, isUp } from '../core/items.ts';
import type { Food, Habit, State } from '../core/types.ts';
import { L, T, fill } from '../i18n/index.ts';
import { nightFilter, piece, put, ui } from './assets.ts';
import { AMBIENT, Spring, clamp, clock, tween } from './juice.ts';
import { chromeText, label, magnetText, paint, cached, setLabel, sprite, textTexture } from './text.ts';

const HABIT = { x: 478, y: 84, step: 64, k: 0.47 };
const FOOD = { x: 806, y: 84, step: 68, k: 0.47 };
const COUPON = { x: 1026, y: 80 };
const RAIL = { x: 172, y: 768, w: 830 };
const EGGS = { x: 1092, y: 792 };
export const NOTE = { x: 1420, y: 86 };

type EggFace = 'egg' | 'eggSleep' | 'eggFear';
interface Goods { root: Container; s: Sprite; item: Habit | Food; bounce: Spring; phase: number; home: { x: number; y: number }; held: boolean }

/** Звезда усиления у привычки: s – ее размер, x и y – место от середины вещи. */
export function upStar(x: number, y: number, s: number): Sprite {
  const star = ui('up');
  star.scale.set(star.scale.x * s); star.position.set(x, y);
  return star;
}

const slotTexture = (food: boolean) => cached(`slot${food}`, () => paint(80, 80, 40, 40, (g) => {
  g.beginPath();
  if (food) g.roundRect(-27, -27, 54, 54, 13); else g.arc(0, 0, 26, 0, 7);
  g.fillStyle = 'rgba(11,59,54,.12)'; g.fill();
  g.setLineDash([7, 8]); g.strokeStyle = 'rgba(255,255,255,.62)'; g.lineWidth = 3; g.stroke();
}));

export class Hud {
  readonly root = new Container();
  /** Темнеет ночью целиком. */
  private readonly dim = new Container();
  private readonly bright = new Container();
  private readonly title = sprite(chromeText('', 62));
  private readonly week = label('', { size: 20, color: '#0d4a43', weight: 800, align: 'left' });
  /** До отпуска – открытка с пальмой, после – с елкой. */
  private readonly cards = [ui('card'), ui('cardY')];
  private readonly cardText = label('', { size: 13, color: '#1E1B2E' });
  private readonly couponNumber = sprite(magnetText('0', 54, '#FF6FB1', false));
  private readonly spoonNumber = sprite(magnetText('0', 66, '#FFC22E', false));
  private readonly couponPop = new Spring(1, 5, 0.3);
  private readonly spoonPop = new Spring(1, 5, 0.3);
  private readonly noteRoot = new Container();
  private readonly notePaper = ui('note');
  private readonly notePaperNight = ui('noteN');
  private readonly noteText = sprite(textTexture('', { size: 30, color: '#3a2b52', font: 'Caveat' }));
  private noteString = '';
  private readonly spoonRow = new Container();
  private readonly eggRow = new Container();
  private readonly tray = ui('tray');
  private spoons: { s: Sprite; full: boolean; fork: boolean }[] = [];
  private eggs: { s: Sprite; ok: boolean; bob: number }[] = [];
  private face: EggFace = 'egg';
  readonly goods: Goods[] = [];
  private readonly goodsLayer = new Container();
  private readonly slots = new Container();
  readonly switchRoot = new Container();
  private readonly switchOn = ui('switchOn');
  private readonly switchOff = ui('switchOff');
  private readonly switchText = label('', { size: 19, color: '#51677a' });
  private readonly switchGlow = new Graphics().roundRect(1464, 732, 104, 138, 22).stroke({ color: 0xffe45c, width: 7 });
  private readonly captions = {
    energy: label('', { size: 21, color: '#0d4a43' }), nerves: label('', { size: 22, color: '#ffffff' }),
    coupons: label('', { size: 18, color: '#0d4a43' }), habits: label('', { size: 18, color: '#0d4a43' }), food: label('', { size: 18, color: '#0d4a43' }),
  };
  private readonly couponPile = new Container();
  /** Чего новичок пока не видит: места для вещей до магазина, купоны до боя, записку холодильника всю первую неделю. */
  shows: () => { goods: boolean; coupons: boolean; note: boolean } = () => ({ goods: true, coupons: true, note: true });
  private isNight = false;
  private ready = false;
  private shownCoupons = -1;
  private shownSpoons = -1;
  private keys = '';

  constructor() {
    const { dim } = this;
    this.root.addChild(dim, this.bright);
    dim.addChild(ui('handleL'), ui('handleS'));
    this.title.position.set(76, 96); this.title.rotation = -0.07;
    this.week.position.set(92, 140);
    for (let i = 0; i < MAX_HABITS + MAX_FOODS; i++) {
      const food = i >= MAX_HABITS;
      const s = sprite(slotTexture(food));
      const p = food ? this.foodAt(i - MAX_HABITS) : this.habitAt(i);
      s.position.set(p.x, p.y);
      this.slots.addChild(s);
    }
    dim.addChild(this.slots);
    [[-7, 4, -0.2], [-3, 2, -0.05], [0, 0, 0.1]].forEach(([dx, dy, r]) => {
      const c = ui('coupon'); c.position.set(COUPON.x + dx!, COUPON.y + dy!); c.rotation = r!; c.scale.set(c.scale.x * 0.86); this.couponPile.addChild(c);
    });
    this.couponNumber.position.set(COUPON.x + 58, COUPON.y + 34); this.couponNumber.rotation = 0.1;
    for (const card of this.cards) { card.position.set(1206, 84); card.rotation = 0.07; }
    this.cardText.position.set(1204, 122); this.cardText.rotation = 0.07;
    const { energy, nerves, coupons, habits, food } = this.captions;
    energy.position.set(100, 856); nerves.position.set(1259, 829); coupons.position.set(1036, 138); habits.position.set(606, 134); food.position.set(874, 134);
    this.couponPile.addChild(this.couponNumber, coupons);
    this.slots.addChild(habits, food);
    dim.addChild(this.couponPile, ...this.cards, this.cardText);
    dim.addChild(ui('rail'), this.spoonRow);
    this.spoonNumber.position.set(104, 800); this.spoonNumber.rotation = -0.1;
    dim.addChild(this.spoonNumber, this.eggRow, this.tray, energy, nerves);
    this.switchText.position.set(1516, 849);
    this.switchRoot.addChild(this.switchGlow, this.switchOn, this.switchOff, this.switchText);
    this.switchRoot.pivot.set(1516, 801); this.switchRoot.position.set(1516, 801);
    dim.addChild(this.switchRoot);
    this.noteRoot.position.set(NOTE.x, NOTE.y); this.noteRoot.rotation = -0.05;
    this.noteText.position.set(0, -4);
    this.noteRoot.addChild(this.notePaper, this.notePaperNight, this.noteText);
    this.bright.addChild(this.title, this.week, this.goodsLayer, this.noteRoot);
    this.notePaperNight.visible = false;
    this.night(false);
  }

  habitAt(i: number): { x: number; y: number } { return { x: HABIT.x + i * HABIT.step, y: HABIT.y }; }
  foodAt(i: number): { x: number; y: number } { return { x: FOOD.x + i * FOOD.step, y: FOOD.y }; }
  couponSpot(): { x: number; y: number } { return { x: COUPON.x, y: COUPON.y }; }
  spoonSpot(i: number): { x: number; y: number } { return { x: this.spoons[i]?.s.x ?? RAIL.x, y: RAIL.y + 40 }; }
  eggSpot(i: number): { x: number; y: number } { return { x: this.eggs[i]?.s.x ?? EGGS.x, y: EGGS.y }; }
  get spoonCount(): number { return this.spoons.filter((x) => x.full).length; }

  /** Приводит все к состоянию. На воскресенье считаются все удары, в будни только ложки. */
  set(s: State): void {
    const sunday = s.phase === 'boss';
    // До отпуска о второй половине молчим: это сюрприз.
    const fall = s.week > HALF, month = T.months[monthOf(s.week)]!;
    this.weekString = fall ? fill(L.fall.week, { month, n: s.week - HALF }) : T.week(month, s.week);
    this.setWeek();
    this.cards[0]!.visible = !fall; this.cards[1]!.visible = fall;
    setLabel(this.cardText, textTexture(fall ? fill(L.fall.newYear, { n: WEEKS - s.week + 1 }) : T.vacation(HALF - s.week + 1), { size: 13.2, color: '#1E1B2E', weight: 800, wrap: 150, fit: 18 }));
    this.setTitle(s.day);
    this.setCoupons(s.coupons);
    this.setSpoons(s, sunday);
    this.setEggs(s.nerves, s.maxNerves);
    this.setGoods(s);
    setLabel(this.switchText, textTexture(T.sleep, { size: 19, color: '#51677a' }));
    const { captions: c } = this;
    setLabel(c.energy, textTexture(L.captions.energy, { size: 21, color: '#0d4a43' }));
    for (const k of ['coupons', 'habits', 'food'] as const) setLabel(c[k], textTexture(L.captions[k], { size: 18, color: '#0d4a43' }));
    this.reveal();
  }
  private reveal(): void {
    const v = this.shows();
    this.slots.visible = v.goods; this.couponPile.visible = v.coupons; this.noteRoot.visible = v.note;
  }

  private weekString = '';
  private setWeek(): void { setLabel(this.week, textTexture(this.weekString, { size: 20, color: this.isNight ? '#8f9be0' : '#0d4a43', weight: 800, align: 'left' })); }
  private setTitle(day: number): void {
    setLabel(this.title, chromeText(T.days[day]!, 62, this.isNight));
    this.title.scale.set(Math.min(1, 362 / this.title.texture.width));
  }
  setCoupons(n: number): void {
    if (n === this.shownCoupons) return;
    if (this.shownCoupons >= 0) this.couponPop.x = 1.4;
    this.shownCoupons = n;
    setLabel(this.couponNumber, magnetText(String(n), n > 99 ? 42 : 54, '#FF6FB1', false));
  }

  addCoupon(n: number): void { this.setCoupons(this.shownCoupons + n); }
  /** Удар: у числа ложек всплывает «–1», в больной день «–2». */
  minus(cost = 1): void {
    const s = label(`–${cost}`, { size: 38, color: '#FF3B3B', outline: '#ffffff' });
    s.position.set(142, 762);
    this.bright.addChild(s);
    void tween(600, (k) => { if (!s.destroyed) { s.y = 762 - 34 * k; s.alpha = Math.min(1, (1 - k) * 2.5); s.scale.set(Math.min(1, 0.6 + k * 4)); } }, (k) => k, AMBIENT).then(() => { if (!s.destroyed) s.destroy(); });
  }
  /** Бабушкин холодильник вернул ложку. */
  addSpoon(): void { this.spoonPop.x = 1.5; }

  private setSpoons(s: State, sunday: boolean): void {
    const forks = s.forks + s.extraHits;
    const full = s.spoons + (sunday || FRIDGES[s.fridge].forks ? forks : 0);
    const total = Math.max(full, s.weekSpoons + (sunday || FRIDGES[s.fridge].forks ? Math.max(forks, FRIDGES[s.fridge].forks) : 0));
    if (this.spoons.length !== total) {
      this.spoonRow.removeChildren().forEach((c) => c.destroy());
      const step = Math.min(43, RAIL.w / Math.max(1, total - 1));
      this.spoons = Array.from({ length: total }, (_, i) => {
        const x = ui('spoon'); x.position.set(RAIL.x + i * step, RAIL.y); this.spoonRow.addChild(x);
        if (step < 36) x.scale.set(x.scale.x * Math.max(0.6, step / 36), x.scale.y);
        return { s: x, full: true, fork: false };
      });
    }
    this.spoons.forEach((x, i) => {
      const isFull = i < full, fork = isFull && i >= full - (full - s.spoons);
      x.full = isFull; x.fork = fork;
      x.s.texture = piece('ui', isFull ? (fork ? 'fork' : 'spoon') : 'bent').texture;
      const p = piece('ui', isFull ? (fork ? 'fork' : 'spoon') : 'bent');
      x.s.anchor.set((-p.x * p.scale) / p.texture.width, (-p.y * p.scale) / p.texture.height);
    });
    const n = sunday ? hitsLeft(s) : s.spoons;
    if (n !== this.shownSpoons) {
      if (this.shownSpoons >= 0) this.spoonPop.x = 1.35;
      this.shownSpoons = n;
      setLabel(this.spoonNumber, magnetText(String(n), 66, n === 0 ? '#B9AF9C' : '#FFC22E', false));
    }
  }

  setEggs(nerves: number, max: number): void {
    if (this.eggs.length !== max) {
      this.eggRow.removeChildren().forEach((c) => c.destroy());
      const step = 333 / (max - 1);
      this.eggs = Array.from({ length: max }, (_, i) => {
        const e = ui('egg'); e.position.set(EGGS.x + i * step, EGGS.y); e.scale.set(e.scale.x * Math.min(1, step / 34)); this.eggRow.addChild(e);
        return { s: e, ok: true, bob: 0 };
      });
    }
    this.alive = nerves;
    this.eggs.forEach((e, i) => { e.ok = i < nerves; this.drawEgg(e); });
    setLabel(this.captions.nerves, textTexture(fill(L.captions.nerves, { n: nerves }), { size: 22, color: '#ffffff' }));
  }
  private alive = 0;
  private scared = 0;
  /** Сколько последних яиц боится: столько нервов заберет босс. */
  fear(n: number): void { if (n !== this.scared) { this.scared = n; for (const e of this.eggs) this.drawEgg(e); } }
  private faceOf(i: number): EggFace { return this.face === 'egg' && i >= this.alive - this.scared && i < this.alive ? 'eggFear' : this.face; }
  /** Треснуло яйцо номер i. */
  crack(i: number): void { const e = this.eggs[i]; if (e) { e.ok = false; this.drawEgg(e); } }
  private drawEgg(e: { s: Sprite; ok: boolean }): void {
    const p = piece('ui', e.ok ? this.faceOf(this.eggs.indexOf(e as (typeof this.eggs)[number])) : 'shell');
    e.s.texture = p.texture;
    e.s.anchor.set((-p.x * p.scale) / p.texture.width, (-p.y * p.scale) / p.texture.height);
  }
  faces(f: EggFace): void { if (f !== this.face) { this.face = f; for (const e of this.eggs) this.drawEgg(e); } }

  private setGoods(s: State): void {
    const keys = `${s.habits.join()}|${s.foods.join()}|${s.up?.join() ?? ''}`;
    if (keys === this.keys) return;
    this.keys = keys;
    this.goodsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.goods.length = 0;
    const make = (item: Habit | Food, home: { x: number; y: number }, k: number): void => {
      const root = new Container();
      const x = put('goods', item);
      x.scale.set(x.scale.x * k);
      root.addChild(x); root.position.set(home.x, home.y);
      if (isUp(s, item as Habit)) root.addChild(upStar(20, 21, 0.56));
      this.goodsLayer.addChild(root);
      this.goods.push({ root, s: x, item, bounce: new Spring(1, 4, 0.25), phase: this.goods.length * 0.37, home, held: false });
    };
    s.habits.forEach((h, i) => make(h, this.habitAt(i), HABIT.k));
    s.foods.forEach((f, i) => make(f, this.foodAt(i), FOOD.k));
    this.goodsLayer.filters = this.isNight ? [nightFilter()] : [];
  }
  /** Привычка сработала: подпрыгнула. */
  bump(item: Habit): void { const g = this.goods.find((x) => x.item === item); if (g) g.bounce.x = 1.5; }

  note(text: string): void {
    if (text === this.noteString) return;
    this.noteString = text;
    // Каждая фраза холодильника – с новой строки.
    text = text.replace(/([.!?]) /g, '$1\n');
    const draw = (): void => setLabel(this.noteText, textTexture(text, { size: 36, color: this.isNight ? '#cfd8ff' : '#3a2b52', font: 'Caveat', wrap: 200, fit: 116, line: 0.96 }));
    void tween(110, (k) => { this.noteRoot.scale.x = 1 - k; }).then(() => { draw(); return tween(220, (k) => { this.noteRoot.scale.x = k; }, clock.still ? undefined : (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2); });
  }

  night(on: boolean): void {
    if (on === this.isNight && this.ready) return;
    this.ready = true;
    this.isNight = on;
    this.dim.filters = on ? [nightFilter()] : [];
    this.goodsLayer.filters = on ? [nightFilter()] : [];
    this.notePaper.visible = !on; this.notePaperNight.visible = on;
    if (this.noteString) setLabel(this.noteText, textTexture(this.noteString.replace(/([.!?]) /g, '$1\n'), { size: 36, color: on ? '#cfd8ff' : '#3a2b52', font: 'Caveat', wrap: 200, fit: 116, line: 0.96 }));
    this.setWeek();
    if (on) this.canSleep = false;
    this.faces(on ? 'eggSleep' : 'egg');
    this.switchOn.visible = !on; this.switchOff.visible = on;
  }
  retitle(day: number): void { this.setTitle(day); }

  /** Выключатель зовет, когда день можно закончить. */
  canSleep = false;
  update(dt: number): void {
    this.reveal();
    this.couponNumber.scale.set(this.couponPop.step(dt));
    this.spoonNumber.scale.set(this.spoonPop.step(dt));
    const pulse = 0.5 + 0.5 * Math.sin(clock.now * 4.5);
    this.switchGlow.alpha = this.canSleep ? 0.35 + 0.65 * pulse : 0;
    this.switchRoot.scale.set(this.canSleep ? 1 + 0.025 * pulse : 1);
    this.switchRoot.alpha = this.canSleep || this.isNight ? 1 : 0.72;
    this.eggs.forEach((e, i) => { e.s.y = EGGS.y + (e.ok ? Math.sin(clock.now * (this.faceOf(i) === 'eggFear' ? 17 : 1.6) + i * 0.7) * (this.faceOf(i) === 'eggFear' ? 1 : 0.8) : 0); });
    for (const g of this.goods) {
      const b = Math.sin((clock.now / 3 + g.phase) * Math.PI * 2);
      const q = g.bounce.step(dt);
      g.root.scale.set(q * (1 - 0.012 * b), q * (1 + 0.022 * b));
      if (!g.held) { g.root.x += (g.home.x - g.root.x) * clamp(dt * 14, 0, 1); g.root.y += (g.home.y - g.root.y) * clamp(dt * 14, 0, 1); }
    }
  }
}
