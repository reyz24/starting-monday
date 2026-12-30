// Открытый холодильник: две полки, цены на билетиках, другие полки за купон.
import { Container, Sprite } from 'pixi.js';
import { PRICES } from '../core/content.ts';
import { refuse } from '../core/rules.ts';
import type { Food, Habit } from '../core/types.ts';
import { T } from '../i18n/index.ts';
import { loadAtlas, piece, put, ui } from './assets.ts';
import { sfx } from './audio.ts';
import type { Door } from './door.ts';
import { inRect } from './input.ts';
import { AMBIENT, Spring, clock, ease, onFrame, rand, tween, wait } from './juice.ts';
import { BLUE, GREY, RED, Scene, type Button } from './scene.ts';
import { label, magnetText, paint, cached, plate, setLabel, sprite, textTexture } from './text.ts';

const PLACES = [{ x: 520, y: 372, card: 454 }, { x: 1080, y: 372, card: 454 }, { x: 520, y: 732, card: 814 }, { x: 1080, y: 732, card: 814 }];

interface Offer { root: Container; toy: Container; item: Habit | Food; bounce: Spring; phase: number; price: Sprite }

export class Shop extends Scene {
  private readonly door: Door;
  private readonly offers: (Offer | null)[] = [null, null, null, null];
  private readonly shelf = new Container();
  private readonly coupons = sprite(magnetText('0', 66, '#FF6FB1'));
  private readonly pop = new Spring(1, 5, 0.3);
  private readonly owned = new Container();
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
    this.say(T.shop.note);
    for (const [text, y] of [[T.shop.habits, 382], [T.shop.foods, 742]] as const) {
      const t = label(text, { size: 23, color: '#ffffff' });
      const w = Math.max(84, t.texture.width + 14);
      const p = sprite(plate(Math.round(w), 40, 10, '#1d7f9a'));
      this.plates.push({ x: 118 + w / 2, y, w });
      p.position.set(118 + w / 2, y); t.position.copyFrom(p.position);
      this.root.addChild(p, t);
    }
    // Прозрачная зона под всем экраном: клики не проваливаются на дверцу.
    this.zone({ z: 49, hit: () => true, cursor: 'default' });
    this.reroll = this.button(T.shop.reroll, 1455, 589, 214, 58, BLUE, 60, () => this.newShelves());
    this.button(T.shop.leave, 1455, 679, 214, 58, RED, 60, () => this.leave());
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
    const p = PLACES[i]!;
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
    toy.position.set(p.x, p.y + 2);
    const text = T.goods[item];
    const card = sprite(plate(430, 104, 16, '#ffffff'));
    card.position.set(p.x, p.card);
    const name = sprite(textTexture(text.name, { size: 29, color: '#1E1B2E', align: 'left', wrap: 380, fit: 34 }));
    const about = sprite(textTexture(text.text, { size: 20, color: '#5a5676', weight: 700, align: 'left', wrap: 384, fit: 50, line: 1.14 }));
    name.position.set(p.x - 191, p.card - 22); about.position.set(p.x - 191, p.card + 22);
    const ticket = ui('coupon'); ticket.position.set(p.x + 207, p.card - 50); ticket.rotation = 0.16; ticket.scale.set(ticket.scale.x * 0.86);
    const price = sprite(magnetText(String(PRICES[item]), 48, '#FF6FB1')); price.position.set(p.x + 255, p.card - 24); price.rotation = 0.1;
    root.addChild(shade, toy, card, name, about, ticket, price);
    this.shelf.addChild(root);
    const o: Offer = { root, toy, item, bounce: new Spring(1, 4, 0.28), phase: i * 0.31, price };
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

  private refresh(): void {
    const s = this.door.state;
    setLabel(this.coupons, magnetText(String(s.coupons), 66, '#FF6FB1'));
    this.offers.forEach((o, i) => { if (o) { const poor = refuse(s, { t: 'buy', offer: i }) === 'noCoupons'; o.price.tint = poor ? 0xb9b2c6 : 0xffffff; o.toy.alpha = poor ? 0.62 : 1; } });
    const can = !refuse(s, { t: 'reroll' });
    this.reroll.root.alpha = can ? 1 : 0.5;
    // Что уже есть: снизу слева, рядом с полками.
    this.owned.removeChildren().forEach((c) => c.destroy({ children: true }));
    [...s.habits, ...s.foods].forEach((g, i) => {
      const isFood = i >= s.habits.length;
      const x = put('goods', g); x.scale.set(x.scale.x * 0.4);
      x.position.set(300 + i * 62 + (isFood ? 26 : 0), 92);
      this.owned.addChild(x);
    });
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
    const s = this.door.state;
    const habits = i < 2;
    const list = habits ? s.habits : s.foods;
    const q = new Scene(this.input);
    this.asking = q;
    this.root.addChild(q.root);
    q.root.addChild(sprite(cached('shade', () => paint(40, 40, 20, 20, (g) => { g.fillStyle = 'rgba(18,35,63,.55)'; g.fillRect(-20, -20, 40, 40); }, 1))));
    q.root.children[0]!.position.set(800, 450); q.root.children[0]!.scale.set(100);
    const board = sprite(plate(Math.max(620, list.length * 176 + 60), 390, 24, '#FFFBF0', { shadow: 3 })); board.position.set(800, 450);
    const title = label(habits ? T.shop.replaceHabit : T.shop.replaceFood, { size: 34, color: '#1E1B2E' }); title.position.set(800, 304);
    q.root.addChild(board, title);
    q.zone({ z: 80, hit: () => true, cursor: 'default' });
    const close = (): void => { q.destroy(); this.asking = null; };
    list.forEach((g, n) => {
      const x = 800 + (n - (list.length - 1) / 2) * 176;
      const root = new Container(); root.position.set(x, 430);
      const pic = put('goods', g); pic.scale.set(pic.scale.x * 0.95);
      const name = sprite(textTexture(T.goods[g].name, { size: 19, color: '#5a5676', wrap: 160, fit: 46 })); name.y = 96;
      root.addChild(pic, name); q.root.addChild(root);
      q.zone({ z: 85, cursor: 'pointer', hit: inRect(x - 84, 345, 168, 210), hover: (on) => { root.scale.set(on ? 1.08 : 1); }, tap: () => { close(); this.buy(i, n); } });
    });
    q.button(T.shop.cancel, 800, 596, 300, 54, GREY, 86, close, 22);
  }

  private update(dt: number): void {
    this.coupons.scale.set(this.pop.step(dt));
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
