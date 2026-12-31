// Открытый холодильник: две полки, цены на билетиках, другие полки за купон.
import { Container, Sprite } from 'pixi.js';
import { HALF, MAX_FOODS, MAX_HABITS } from '../core/content.ts';
import { isUp, isUpgrade, priceOf } from '../core/items.ts';
import { refuse } from '../core/rules.ts';
import type { Food, Habit } from '../core/types.ts';
import { L, T } from '../i18n/index.ts';
import { loadAtlas, piece, put, ui } from './assets.ts';
import { sfx } from './audio.ts';
import { goodsText, type Door } from './door.ts';
import { upStar } from './hud.ts';
import { inRect } from './input.ts';
import { AMBIENT, Spring, clock, ease, onFrame, rand, tween, wait } from './juice.ts';
import { BLUE, GREY, RED, Scene, type Button } from './scene.ts';
import { label, magnetText, paint, cached, plate, setLabel, sprite, textTexture } from './text.ts';

const PLACES = [{ x: 520, y: 372, card: 454 }, { x: 1080, y: 372, card: 454 }, { x: 520, y: 732, card: 814 }, { x: 1080, y: 732, card: 814 }];

interface Own { root: Container; item: Habit | Food; x: number; y: number }
interface Offer { root: Container; toy: Container; item: Habit | Food; bounce: Spring; phase: number; price: Sprite; /** На полке усиление своей привычки. */ up: boolean }

export class Shop extends Scene {
  private readonly door: Door;
  private readonly offers: (Offer | null)[] = [null, null, null, null];
  private readonly shelf = new Container();
  private readonly coupons = sprite(magnetText('0', 66, '#FF6FB1'));
  private readonly pop = new Spring(1, 5, 0.3);
  private readonly owned = new Container();
  /** Свои вещи сверху, слева направо, как нарисованы. */
  private own: Own[] = [];
  /** Карточка своей вещи: какая вещь, до какого времени висит. */
  private readonly tip = new Container();
  private tipOf: Own | null = null;
  private tipUntil = Infinity;
  private choices: { item: Habit | Food; x: number; y: number }[] = [];
  private readonly offs: (() => void)[] = [];
  private asking: Scene | null = null;
  private reroll!: Button;
  private leave: () => void = () => {};
  /** Записка магазина: молчит, пока говорит урок. */
  readonly note = new Container();
  /** Таблички полок: на них показывает урок. */
  readonly plates: { x: number; y: number; w: number }[] = [];
  private readonly noteText = sprite(textTexture('', { size: 31, color: '#3a2b52', font: 'Caveat' }));

  constructor(door: Door) { super(door.input); this.door = door; }

  async play(): Promise<void> {
    const { door } = this;
    await Promise.all([loadAtlas('bg-shop'), loadAtlas('goods')]);
    const bg = new Sprite(piece('bg-shop', 'shop').texture);
    const v = door.stage.view;
    const fit = (): void => { const w = door.stage.view; bg.position.set(w.x, w.y); bg.setSize(w.w, w.h); };
    fit();
    this.offs.push(door.stage.onResize(fit));
    const mist = new Container();
    this.root.addChild(bg, mist, this.shelf, this.owned);
    // Купоны, записка, таблички полок.
    [[94, 92, -0.17], [102, 84, 0.05]].forEach(([x, y, r]) => { const c = ui('coupon'); c.position.set(x!, y!); c.rotation = r!; c.scale.set(c.scale.x * 1.15); this.root.addChild(c); });
    this.coupons.position.set(174, 120); this.coupons.rotation = 0.1;
    const { note } = this; note.position.set(1418, 128); note.rotation = -0.05;
    const paper = ui('note'); paper.scale.set(paper.scale.x, paper.scale.y * 0.84); note.addChild(paper, this.noteText);
    this.root.addChild(this.coupons, note);
    const first = door.state.shop!.habits[0];
    this.say(door.state.week === HALF && first && isUpgrade(door.state, first) ? L.fall.shopNote : T.shop.note);
    for (const [text, y] of [[T.shop.habits, 382], [T.shop.foods, 742]] as const) {
      const t = label(text, { size: 23, color: '#ffffff' });
      const w = Math.max(84, t.texture.width + 14);
      const p = sprite(plate(Math.round(w), 40, 10, '#1d7f9a'));
      this.plates.push({ x: 118 + w / 2, y, w });
      p.position.set(118 + w / 2, y); t.position.copyFrom(p.position);
      this.root.addChild(p, t);
    }
    // Прозрачная зона под всем экраном: клики не проваливаются на дверцу.
    this.zone({ z: 49, hit: () => true, cursor: 'default', tap: () => this.hideTip() });
    this.reroll = this.button(T.shop.reroll, 1455, 589, 214, 58, BLUE, 60, () => this.newShelves());
    this.button(T.shop.leave, 1455, 679, 214, 58, RED, 60, () => this.leave());
    for (let i = 0; i < MAX_HABITS + MAX_FOODS; i++) this.ownZone(i);
    this.root.addChild(this.tip);
    this.offs.push(onFrame((dt) => this.update(dt)));
    this.fill(true);

    // Дверца распахивается за полсекунды, мигает лампа, внизу холодный пар.
    door.root.parent!.addChild(this.root);
    sfx.play('open');
    this.offs.push(onFrame(() => {
      if (Math.random() < (clock.still ? 0.02 : 0.07)) {
        const p = ui('puff'); p.position.set(rand(0, 1600), rand(870, 930)); p.scale.set(rand(3, 6), rand(1.2, 2)); p.alpha = 0; mist.addChild(p);
        const dx = rand(-60, 60);
        void tween(3200, (k) => { if (!p.destroyed) { p.alpha = 0.55 * Math.sin(k * Math.PI); p.x += dx * 0.004; p.y -= 0.12; } }, ease.linear, AMBIENT).then(() => { if (!p.destroyed) p.destroy(); });
      }
    }));
    const left = v.x;
    await tween(500, (k) => {
      door.root.pivot.x = left; door.root.x = left; door.root.scale.x = 1 - 0.94 * k; door.root.skew.y = -0.35 * k;
      this.root.alpha = Math.min(1, k * 1.6);
    }, ease.inOut);
    door.root.visible = false;
    for (const a of [0.4, 1, 0.6, 1]) { bg.alpha = a; await wait(55); }
    door.playing = false;
    door.mark = 'shop';

    await new Promise<void>((resolve) => { this.leave = resolve; });
    door.playing = true;
    door.root.visible = true;
    sfx.play('close');
    await tween(380, (k) => { door.root.scale.x = 0.06 + 0.94 * k; door.root.skew.y = -0.35 * (1 - k); this.root.alpha = 1 - Math.max(0, k * 1.5 - 0.5); }, ease.in);
    door.root.pivot.x = 0; door.root.x = 0; door.root.scale.x = 1; door.root.skew.y = 0;
  }

  private say(text: string): void { setLabel(this.noteText, textTexture(text, { size: 31, color: '#3a2b52', font: 'Caveat', wrap: 204, fit: 88, line: 0.98 })); }

  /** Выставляет полки. */
  private fill(first = false): void {
    const s = this.door.state;
    const items = [...s.shop!.habits, ...s.shop!.foods];
    items.forEach((item, i) => {
      this.offers[i]?.root.destroy({ children: true });
      this.offers[i] = null;
      if (item) this.offers[i] = this.offer(item, i, first ? 350 + i * 90 : i * 70);
      else this.empty(i);
    });
    this.refresh();
  }
  private empty(i: number): void {
    const p = PLACES[i]!;
    const root = new Container();
    const t = label(T.shop.sold, { size: 30, color: '#7fb4c6', font: 'Caveat' });
    t.position.set(p.x, p.card);
    root.addChild(t);
    this.shelf.addChild(root);
    this.offers[i] = null;
  }

  private offer(item: Habit | Food, i: number, delay: number): Offer {
    const p = PLACES[i]!, s = this.door.state, up = isUpgrade(s, item);
    const root = new Container();
    const shade = ui('soft'); shade.tint = 0x2a7f98; shade.alpha = 0.3; shade.position.set(p.x, p.y - 16); shade.scale.set(5.2, 0.7);
    const toy = new Container();
    const pic = put('goods', item);
    const f = piece('goods', item);
    const w = f.texture.width / f.scale, h = f.texture.height / f.scale;
    const k = Math.min(1.72, 215 / h, 320 / w);
    pic.scale.set(k / f.scale);
    // Вещь стоит на стекле: низ рисунка – на полке.
    toy.addChild(pic); pic.position.set(-(f.x + w / 2) * k, -(f.y + h) * k);
    if (up) toy.addChild(upStar(Math.min(150, (w * k) / 2 + 8), Math.min(-120, 34 - h * k), 1.5));
    toy.position.set(p.x, p.y + 2);
    const ticket = ui('coupon'); ticket.position.set(p.x + 207, p.card - 50); ticket.rotation = 0.16; ticket.scale.set(ticket.scale.x * 0.86);
    const price = sprite(magnetText(String(priceOf(s, item)), 48, '#FF6FB1')); price.position.set(p.x + 255, p.card - 24); price.rotation = 0.1;
    root.addChild(shade, toy, ...this.about(item, p.x, p.card, up), ticket, price);
    this.shelf.addChild(root);
    const o: Offer = { root, toy, item, bounce: new Spring(1, 4, 0.28), phase: i * 0.31, price, up };
    root.alpha = 0;
    void wait(delay).then(() => tween(260, (t) => { if (!root.destroyed) { root.alpha = Math.min(1, t * 2); toy.y = p.y + 2 - 90 * (1 - t); } }, ease.in)).then(() => { if (!root.destroyed) { o.bounce.x = 0.72; sfx.play('magnet', 3); } });
    const zone = this.zone({
      z: 55, cursor: 'pointer',
      hit: (x, y) => this.offers[i] === o && !this.asking && inRect(p.x - 220, p.y - 220, 500, 340)(x, y),
      hover: (on) => { if (on) o.bounce.x = 1.08; },
      tap: () => this.buy(i),
    });
    root.on('destroyed', () => this.unzone(zone));
    return o;
  }

  /** Белая карточка вещи: имя и что она делает. Одна и та же на полке и у своих вещей, чтобы их сравнивать. */
  private about(item: Habit | Food, x: number, y: number, up?: boolean): Sprite[] {
    const text = goodsText(this.door.state, item, up);
    const card = sprite(plate(430, 104, 16, '#ffffff'));
    const name = sprite(textTexture(text.name, { size: 29, color: '#1E1B2E', align: 'left', wrap: 380, fit: 34 }));
    const about = sprite(textTexture(text.text, { size: 20, color: '#5a5676', weight: 700, align: 'left', wrap: 384, fit: 50, line: 1.14 }));
    card.position.set(x, y); name.position.set(x - 191, y - 22); about.position.set(x - 191, y + 22);
    return [card, name, about];
  }

  /** Своя вещь номер i: мышью объясняет себя, пока курсор на ней, пальцем – по нажатию. */
  private ownZone(i: number): void {
    let over = false;
    this.zone({
      z: 56, cursor: 'help',
      hit: (x, y) => { const o = this.own[i]; return !!o && !this.asking && Math.abs(x - o.x) <= 31 && Math.abs(y - o.y) <= 42; },
      hover: (on) => { over = on; if (on) this.showTip(this.own[i]!); else this.hideTip(); },
      tap: () => { if (!over) this.showTip(this.own[i]!, 5); },
    });
  }
  private showTip(o: Own, seconds = Infinity): void {
    this.hideTip();
    this.tipOf = o;
    this.tipUntil = clock.now + seconds;
    this.tip.addChild(...this.about(o.item, o.x, 200));
    o.root.scale.set(1.18);
  }
  private hideTip(): void {
    if (this.tipOf && !this.tipOf.root.destroyed) this.tipOf.root.scale.set(1);
    this.tipOf = null;
    this.tip.removeChildren().forEach((c) => c.destroy());
  }
  /** Что на экране: для тестов. */
  look() { return { offers: this.offers.map((o) => (o ? { item: o.item, up: o.up, price: priceOf(this.door.state, o.item) } : null)), owned: this.own.map(({ item, x, y }) => ({ item, x, y })), tip: this.tipOf?.item ?? null, choices: this.choices }; }

  private refresh(): void {
    const s = this.door.state;
    setLabel(this.coupons, magnetText(String(s.coupons), 66, '#FF6FB1'));
    // Привычку, чье усиление лежит на полке, только что убрали: теперь это обычная новая привычка.
    this.offers.forEach((o, i) => { if (o && o.up !== isUpgrade(s, o.item)) { o.root.destroy({ children: true }); this.offers[i] = this.offer(o.item, i, 0); } });
    this.offers.forEach((o, i) => { if (o) { const poor = refuse(s, { t: 'buy', offer: i }) === 'noCoupons'; o.price.tint = poor ? 0xb9b2c6 : 0xffffff; o.toy.alpha = poor ? 0.62 : 1; } });
    const can = !refuse(s, { t: 'reroll' });
    this.reroll.root.alpha = can ? 1 : 0.5;
    // Что уже есть: сверху, рядом с купонами. Ряд мог сдвинуться под курсором: карточка идет за вещью, на которую он теперь показывает.
    const tip = this.tipOf, until = this.tipUntil;
    this.hideTip();
    this.owned.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.own = [...s.habits, ...s.foods].map((item, i) => {
      const root = new Container(), pic = put('goods', item), x = 300 + i * 62 + (i >= s.habits.length ? 26 : 0), y = 92;
      pic.scale.set(pic.scale.x * 0.4);
      root.addChild(pic); root.position.set(x, y);
      if (isUp(s, item as Habit)) root.addChild(upStar(18, 19, 0.5));
      this.owned.addChild(root);
      return { root, item, x, y };
    });
    const { pointer } = this.input;
    const now = tip && this.own.find((o) => Math.abs(pointer.x - o.x) <= 31 && Math.abs(pointer.y - o.y) <= 42);
    if (now) this.showTip(now, until - clock.now);
  }

  private buy(i: number, replace?: number): void {
    const { door } = this;
    const o = this.offers[i];
    if (!o) return;
    const why = refuse(door.state, { t: 'buy', offer: i, ...(replace === undefined ? {} : { replace }) });
    if (why === 'needReplace') return this.ask(i);
    if (why) { sfx.play('refuse'); o.bounce.x = 0.9; if (why === 'noCoupons') this.say(T.shop.poor); return; }
    door.game.do({ t: 'buy', offer: i, ...(replace === undefined ? {} : { replace }) });
    sfx.play('buy');
    this.pop.x = 1.4;
    const { toy } = o;
    this.offers[i] = null;
    const slot = i < 2 ? door.state.habits.lastIndexOf(o.item as Habit) : door.state.habits.length + door.state.foods.lastIndexOf(o.item as Food);
    const to = { x: 300 + slot * 62 + (i < 2 ? 0 : 26), y: 110 }, from = { x: toy.x, y: toy.y };
    this.root.addChild(toy);
    o.root.destroy({ children: true });
    this.empty(i);
    void tween(460, (k) => { toy.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 140); toy.scale.set(1 - 0.74 * k); toy.rotation = Math.sin(k * Math.PI) * 0.4; }, ease.inOut).then(() => { toy.destroy({ children: true }); if (!this.dead) this.refresh(); });
    setLabel(this.coupons, magnetText(String(door.state.coupons), 66, '#FF6FB1'));
  }

  private newShelves(): void {
    const { door } = this;
    if (refuse(door.state, { t: 'reroll' })) { sfx.play('refuse'); this.say(T.shop.poor); return; }
    door.game.do({ t: 'reroll' });
    this.pop.x = 1.3;
    sfx.play('door');
    this.shelf.removeChildren().forEach((c) => { if (!this.offers.some((o) => o?.root === c)) c.destroy({ children: true }); });
    this.fill();
  }

  /** Места нет: какую вещь убрать. */
  private ask(i: number): void {
    this.hideTip();
    const s = this.door.state;
    const habits = i < 2;
    const list = habits ? s.habits : s.foods;
    const q = new Scene(this.input);
    this.asking = q;
    this.root.addChild(q.root);
    q.root.addChild(sprite(cached('shade', () => paint(40, 40, 20, 20, (g) => { g.fillStyle = 'rgba(18,35,63,.55)'; g.fillRect(-20, -20, 40, 40); }, 1))));
    q.root.children[0]!.position.set(800, 450); q.root.children[0]!.scale.set(100);
    const board = sprite(plate(Math.max(620, list.length * 240 + 60), 520, 24, '#FFFBF0', { shadow: 3 })); board.position.set(800, 450);
    const title = label(habits ? T.shop.replaceHabit : T.shop.replaceFood, { size: 34, color: '#1E1B2E' }); title.position.set(800, 238);
    q.root.addChild(board, title);
    q.zone({ z: 80, hit: () => true, cursor: 'default' });
    const close = (): void => { q.destroy(); this.asking = null; this.choices = []; };
    this.choices = list.map((item, n) => ({ item, x: 800 + (n - (list.length - 1) / 2) * 240, y: 366 }));
    list.forEach((g, n) => {
      const { x, y } = this.choices[n]!;
      const root = new Container(); root.position.set(x, y);
      const pic = put('goods', g); pic.scale.set(pic.scale.x * 0.95);
      const name = sprite(textTexture(T.goods[g].name, { size: 22, color: '#1E1B2E', wrap: 218, fit: 30 })); name.y = 96;
      const about = sprite(textTexture(goodsText(s, g).text, { size: 20, color: '#5a5676', weight: 700, wrap: 218, fit: 110, line: 1.14 })); about.y = 116 + about.height / 2;
      root.addChild(pic, name, about); q.root.addChild(root);
      if (isUp(s, g as Habit)) root.addChild(upStar(52, -44, 0.95));
      q.zone({ z: 85, cursor: 'pointer', hit: inRect(x - 114, y - 85, 228, 312), hover: (on) => { root.scale.set(on ? 1.08 : 1); }, tap: () => { close(); this.buy(i, n); } });
    });
    q.button(T.shop.cancel, 800, 662, 300, 54, GREY, 86, close, 22);
  }

  private update(dt: number): void {
    this.coupons.scale.set(this.pop.step(dt));
    if (clock.now > this.tipUntil) this.hideTip();
    for (const o of this.offers) {
      if (!o || o.toy.destroyed) continue;
      const q = o.bounce.step(dt), b = Math.sin((clock.now / 2.8 + o.phase) * Math.PI * 2);
      o.toy.scale.set((1 / Math.sqrt(q)) * (1 - 0.01 * b), q * (1 + 0.018 * b));
    }
  }

  override destroy(): void {
    this.asking?.destroy();
    for (const off of this.offs) off();
    super.destroy();
  }
}
