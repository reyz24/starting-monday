// Воскресенье: дела склеиваются в босса, бой ложками, укус или победа, фото.
import { Container, Graphics, RenderTexture, Sprite, TilingSprite, type Texture } from 'pixi.js';
import { formOf } from '../core/content.ts';
import { biteOf, hitsLeft } from '../core/items.ts';
import { bossName } from '../core/names.ts';
import { refuse } from '../core/rules.ts';
import type { BossPart, GameEvent } from '../core/types.ts';
import { L, T, fill, lang } from '../i18n/index.ts';
import { Actor } from './actor.ts';
import { forgetNight, keepOnly, loadAtlas, piece, put, themesFor, ui } from './assets.ts';
import { sfx } from './audio.ts';
import { themeColors } from './card.ts';
import type { Door } from './door.ts';
import type { Point } from './input.ts';
import { Spring, clamp, clock, ease, freeze, onFrame, rand, shake, slow, tween, wait } from './juice.ts';
import { pill } from './marks.ts';
import { Night, letters } from './night.ts';
import { photoCard, takePhoto } from './photo.ts';
import { RED, Scene } from './scene.ts';
import { button, cached, label, magnetText, paint, ribbon, setLabel, sprite, tape } from './text.ts';

const PANEL = { x: 66, y: 200, w: 1484, h: 516 };
const SKIP = new Set(['legs', 'back', 'back2', 'armB', 'cord', 'fog', 'tent']);

interface Part { actor: Actor; root: Container; x: number; y: number; r: number; k: number }

/** Босс из тех же слоев: первое внизу в центре, второе за ним выше, третье слева, остальные выглядывают. */
export class BossBody extends Container {
  readonly parts: Part[] = [];
  readonly sway = new Spring(0, 2.4, 0.2);
  readonly squash = new Spring(1, 4.2, 0.2);
  readonly bands: Sprite[] = [];
  readonly inner = new Container();

  constructor(from: readonly BossPart[], power: number, vinyl = true) {
    super();
    const shown = [...new Map(from.map((p) => [p.code, p])).values()].slice(0, 5);
    const make = (i: number, k: number): Part | null => {
      const p = shown[i];
      if (!p) return null;
      const actor = new Actor(p.code, formOf(p.code, power), p.id, (id) => SKIP.has(id));
      if (vinyl) actor.setVinyl(true);
      const root = new Container();
      root.addChild(actor);
      const part = { actor, root, x: 0, y: 0, r: 0, k };
      this.parts.push(part);
      return part;
    };
    const eyes = (a: Actor): { top: number; bottom: number } => {
      const list = a.nodes.flatMap((n) => n.eyes.map((e) => e.info));
      return { top: Math.min(...list.map((e) => e.y - e.r), a.feet - 60), bottom: Math.max(...list.map((e) => e.y + e.r), a.box[1] + 40) };
    };
    const floor = 742;
    const first = make(0, 1)!;
    const alone = shown.length === 1;
    first.k = Math.min(alone ? 1.75 : 1.3, (alone ? 640 : 520) / first.actor.box[2], (alone ? 470 : 360) / first.actor.box[3]);
    first.x = 0; first.y = floor + (alone ? 0 : 34) - first.actor.feet * first.k;
    /** Нижняя изолента закрывает стыки, но не глаза. */
    const lift = (p: Part): void => { const low = p.y + eyes(p.actor).bottom * p.k; if (low > 640) p.y -= low - 640; };
    if (!alone) lift(first);
    const e1 = first.y + eyes(first.actor).top * first.k;
    // Стык – у макушки первого: трубка, шляпа или козырек не должны закрыть глаза второго.
    const crown = Math.min(...first.actor.nodes.filter((n) => n.info.move !== 'swing' && n.info.move !== 'fx' && !n.eyes.length && n.parts.length).map((n) => piece(first.actor.atlas, n.parts[0]!.key).y));
    const joint = Math.max(first.y + first.actor.box[1] * first.k + 16, Math.min(e1 - 24, first.y + crown * first.k + 34));
    const second = make(1, 1.25), third = make(2, 1.2), fourth = make(3, 0.95), fifth = make(4, 0.85);
    if (second) {
      const e = eyes(second.actor), top = second.actor.box[1];
      // Глаза второго должны остаться выше стыка, макушка – внутри поля.
      second.k = clamp((joint - 26 - 232) / (e.bottom - top), 0.7, Math.min(1.3, 520 / second.actor.box[2]));
      second.y = joint - 26 - e.bottom * second.k; second.x = -4; second.r = 0.02;
    }
    if (third) { third.k = Math.min(1.2, 400 / third.actor.box[2], 330 / third.actor.box[3]); third.x = -264; third.y = floor + 6 - third.actor.feet * third.k; third.r = -0.15; }
    if (fourth) { fourth.k = Math.min(1.05, 340 / fourth.actor.box[2], 300 / fourth.actor.box[3]); fourth.x = 246; fourth.y = floor - fourth.actor.feet * fourth.k; fourth.r = 0.15; }
    if (fifth) { fifth.k = Math.min(0.9, 280 / fifth.actor.box[2], 250 / fifth.actor.box[3]); fifth.x = 396; fifth.y = floor + 20 - fifth.actor.feet * fifth.k; fifth.r = 0.26; }
    for (const p of [third, fourth, fifth]) if (p) lift(p);
    for (const p of [fifth, fourth, second, third, first]) {
      if (!p) continue;
      p.root.position.set(p.x, p.y); p.root.rotation = p.r; p.root.scale.set(p.k);
      this.inner.addChild(p.root);
    }
    if (third) this.inner.addChild(third.root);
    if (second) this.band(-10, joint - 4, 310, 44, -0.045);
    if (third || fourth) this.band(third && fourth ? 0 : third ? -120 : 110, 676, third && fourth ? 720 : 560, 38, 0.03);
    this.addChild(this.inner);
    this.inner.pivot.set(0, 716); this.inner.position.set(0, 716);
  }
  private band(x: number, y: number, w: number, h: number, r: number): void {
    const s = sprite(tape(w, h));
    s.position.set(x, y); s.rotation = r;
    this.inner.addChild(s);
    this.bands.push(s);
  }
  /** Удар: босс наклоняется прочь и сжимается. */
  recoil(side: number, force = 1): void {
    this.sway.v += side * 0.9 * force;
    this.squash.x = 1 - 0.07 * force; this.squash.v = 0;
    for (const p of this.parts) p.actor.bend.v += side * 2.4 * force;
  }
  update(dt: number, look: { x: number; y: number } | null): void {
    const q = this.squash.step(dt);
    this.inner.rotation = clamp(this.sway.step(dt), -0.16, 0.16);
    this.inner.scale.set(1 / Math.sqrt(q), q);
    for (const p of this.parts) {
      const a = p.actor, b = a.box;
      a.light = { x: b[0] + b[2] * 0.2, y: b[1], z: b[3] * 0.66, night: 0, lamp: 0 };
      a.gaze = look ? { x: (look.x - this.x - p.x) / p.k, y: (look.y - this.y - p.y) / p.k } : null;
      a.update(dt);
    }
  }
}

/** Снимок года запекается с запасом на тень. */
const SNAP = { w: 470, h: 496 };
/**
 * Снимки троих боссов года и темы для боя. Вместе с делами воскресенья это бывают все восемь тем сразу, поэтому снимки
 * запекаются по одному, а темы, нужные только им, тут же отпускаются. Ночные копии в последнее воскресенье уже ни к чему.
 */
export async function bakeYear(door: Door, events: readonly GameEvent[]): Promise<Texture[]> {
  const year = events.find((e) => e.t === 'year'), cards = themesFor([...door.cards.values()].flatMap((c) => [c.p.code, ...c.p.parts])), out: Texture[] = [];
  forgetNight([]);
  for (const b of year?.bosses ?? []) {
    const themes = themesFor(b.codes);
    keepOnly([...cards, ...themes]);
    await Promise.all(themes.map(loadAtlas));
    const root = new Container(), c = photoCard({ from: b.codes.map((code, id) => ({ id, code, power: b.power, parts: [code] })), power: b.power, week: b.week });
    c.position.set(SNAP.w / 2, SNAP.h / 2);
    root.addChild(c);
    const t = RenderTexture.create({ width: SNAP.w, height: SNAP.h, resolution: 1.6, antialias: true, scaleMode: 'linear' });
    door.stage.app.renderer.render({ container: root, target: t, clear: true });
    root.destroy({ children: true });
    out.push(t);
  }
  const heap = themesFor((door.state.boss?.from ?? []).map((p) => p.code));
  keepOnly([...cards, ...heap]);
  await Promise.all(heap.map(loadAtlas));
  return out;
}

export class BossScene extends Scene {
  private readonly door: Door;
  private readonly rays = new Graphics();
  private body: BossBody | null = null;
  private readonly number = sprite(magnetText('0', 170, '#FF4B3E'));
  private readonly pop = new Spring(1, 5, 0.28);
  private readonly fxLayer = new Container();
  private readonly nameLayer = new Container();
  private readonly offs: (() => void)[] = [];
  private shown = 0;
  private hits = 0;
  private flying = 0;
  private fighting = false;
  private readonly helper: Night;
  private finish: () => void = () => {};

  constructor(door: Door, helper: Night) {
    super(door.input);
    this.door = door;
    this.helper = helper;
  }

  /** Весь воскресный день; завершается, когда пора в магазин или в конец. */
  async play(events: GameEvent[], snaps: Texture[] = []): Promise<void> {
    const { door } = this;
    door.scene.addChild(this.root);
    this.offs.push(onFrame((dt) => this.update(dt)));
    if (!door.state.boss) { await this.restDay(events); return; }
    const boss = door.state.boss;
    this.panel(false);
    door.hud.faces('eggFear');
    door.say('boss', true);
    this.root.addChild(this.nameLayer, this.fxLayer);

    const build = (): BossBody => {
      const b = this.body = new BossBody(boss.from, boss.max), clip = new Graphics().rect(0, 0, 1600, 716).fill(0xffffff);
      b.position.set(836, 0);
      this.root.addChildAt(clip, this.root.getChildIndex(this.nameLayer));
      this.root.addChildAt(b, this.root.getChildIndex(this.nameLayer));
      b.mask = clip;
      return b;
    };
    const year = events.find((e) => e.t === 'year');
    // Со снимками босс собирается, только когда они улетели: маска, не показанная до масок снимков, потом не рисуется вовсе.
    let body = year ? null : build();
    this.number.position.set(1348, 520); this.number.rotation = 0.12;
    const under = label(T.bossPower, { size: 26, color: '#ffffff' });
    under.position.set(1352, 588);
    this.root.addChild(this.number, under);
    this.under = under;
    this.shown = boss.max;

    // Дела съезжаются за 0,6 с.
    const rush = !events.some((e) => e.t === 'boss');
    if (rush) { this.setNumber(boss.power); }
    else {
      this.setNumber(0);
      under.visible = false;
      if (body) body.visible = false;
      // Итоги года: сначала падают снимки троих, потом они летят в ту же кучу. Числа под ними еще нет.
      this.number.visible = !year;
      const cards = [...door.cards.values()];
      cards.forEach((c) => { c.top.visible = false; c.top.alpha = 0; door.front.addChild(c.root); });
      const photos = year ? await this.yearPhotos(snaps) : [];
      sfx.play('boss');
      const from = cards.map((c) => ({ x: c.x.x, y: c.y.x, k: c.k.x })), was = photos.map((p) => ({ x: p.x, y: p.y, k: p.scale.x, r: p.rotation }));
      const fly = (k: number): void => photos.forEach((p, i) => {
        const f = was[i]!;
        p.position.set(f.x + (836 - f.x) * k, f.y + (520 - f.y) * k - Math.sin(k * Math.PI) * 70); p.scale.set(f.k * (1 - 0.85 * k)); p.rotation = f.r + k * 2.4 * (i - 1);
      });
      await tween(600, (k) => { fly(k); cards.forEach((c, i) => {
        const f = from[i]!;
        c.x.x = c.x.to = f.x + (836 - f.x) * k; c.y.x = c.y.to = f.y + (520 - f.y) * k - Math.sin(k * Math.PI) * 90;
        c.k.x = c.k.to = f.k + (0.9 - f.k) * k; c.root.rotation = Math.sin(k * 9 + i) * 0.3;
      }); }, ease.in);
      for (const p of photos) p.destroy({ texture: true, textureSource: true });
      for (const c of cards) door.removeCard(c);
      shake(12); sfx.play('magnet', boss.max);
      door.fx.burst('flake', 36, 836, 520, boss.from.flatMap((p) => themeColors(p.code)), 820, 60);
      body ??= build();
      body.visible = under.visible = this.number.visible = true;
      body.squash.x = 0.55;
      body.bands.forEach((b, i) => { b.scale.x = 0; void wait(160 + i * 170).then(() => { sfx.play('tape'); return tween(240, (k) => { if (!b.destroyed) b.scale.x = k; }); }); });
      void tween(700, (k) => this.setNumber(Math.max(1, Math.round(boss.max * k))), ease.out);
    }
    const name = bossName(boss.from, lang);
    void letters(name, this.nameLayer, 800, 230, 1420, 72, rush ? 0 : 40);
    await wait(rush ? 100 : 500);

    door.playing = false;
    door.mark = 'boss';
    // Без ложек бой не идет: кнопка «Сдаться» должна заметить, когда он пойдет снова.
    this.fighting = !refuse(door.state, { t: 'hitBoss' });
    const done = new Promise<void>((resolve) => { this.finish = resolve; });
    door.onLaunch = (list, at) => { void this.launch(list, at); };
    this.zone({ z: 20, cursor: 'pointer', hit: (x, y) => this.fighting && x > 66 && x < 1550 && y > 190 && y < 716, press: () => this.strike(), holdMs: 110 });
    if (!this.fighting) this.ended();
    await done;
  }

  /** Три снимка боссов этого захода падают сверху, под ними ярлык. */
  private async yearPhotos(snaps: Texture[]): Promise<Sprite[]> {
    const { door } = this;
    const list = snaps.map((t, i) => {
      const c = new Sprite(t);
      c.anchor.set(0.5);
      c.scale.set(0.715); c.position.set(800 + (i - (snaps.length - 1) / 2) * 398, -300); c.rotation = (i - (snaps.length - 1) / 2) * 0.1;
      door.over.addChild(c);
      return c;
    });
    await Promise.all(list.map(async (c, i) => {
      await wait(200 + i * 190);
      if (c.destroyed) return;
      await tween(300, (k) => { if (!c.destroyed) c.y = -300 + 750 * k; }, ease.in);
      sfx.play('magnet', 12); shake(8);
    }));
    const text = pill(L.fall.year, 'bad'); text.position.set(800, 742);
    door.signs.addChild(text);
    await tween(200, (k) => { if (!text.destroyed) text.scale.set(1.25 * k); }, ease.back);
    await wait(1500);
    void tween(300, (k) => { if (!text.destroyed) text.alpha = 1 - k; }).then(() => { if (!text.destroyed) text.destroy(); });
    return list;
  }

  // ---------- фон ----------

  private panel(calm: boolean): void {
    const g = new Graphics();
    const { x, y, w, h } = PANEL;
    g.roundRect(x, y, w, h, 10).fill(calm ? 0x8fe0ff : 0xff5a3c);
    const mask = new Graphics().roundRect(x, y, w, h, 10).fill(0xffffff);
    const inside = new Container();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, b = a + Math.PI / 24;
      this.rays.moveTo(0, 0).lineTo(Math.cos(a) * 1300, Math.sin(a) * 1300).lineTo(Math.cos(b) * 1300, Math.sin(b) * 1300).closePath().fill(calm ? 0xc4f0ff : 0xffb02e);
    }
    this.rays.position.set(calm ? 800 : 790, 480);
    inside.addChild(this.rays);
    if (calm) {
      const glow = ui('puff'); glow.position.set(800, 470); glow.scale.set(16); inside.addChild(glow);
    } else {
      const over = ui('radial'); inside.addChild(over);
      const dots = new TilingSprite({ texture: cached('dots', () => paint(22, 22, 0, 0, (c) => { c.fillStyle = 'rgba(181,18,46,.16)'; c.beginPath(); c.arc(11, 11, 3.4, 0, 7); c.fill(); })), width: w, height: h });
      dots.position.set(x, y); inside.addChild(dots);
    }
    inside.addChildAt(g, 0);
    inside.mask = mask;
    this.root.addChild(mask, inside);
    inside.alpha = 0;
    void tween(200, (k) => { if (!inside.destroyed) inside.alpha = k; });
    if (!calm) for (const [cx, cy, r, k, c] of [[424, 292, -18, 0.8, ''], [118, 318, 24, 0.7, 'B'], [1250, 322, -30, 0.72, 'G'], [516, 322, 34, 0.62, 'B'], [112, 500, 16, 0.8, ''], [250, 650, -22, 0.9, 'G'], [120, 610, 30, 0.7, 'B'], [1130, 330, -26, 0.8, ''], [1500, 330, -14, 0.75, 'B'], [1500, 620, -24, 0.8, ''], [1210, 650, 20, 0.95, 'G'], [1370, 670, -10, 0.75, '']] as const) {
      const s = ui(`coupon${c}`); s.position.set(cx, cy); s.rotation = (r * Math.PI) / 180; s.scale.set(s.scale.x * k); s.alpha = 0.9; inside.addChild(s);
    }
  }

  private setNumber(n: number): void {
    this.shown = n;
    setLabel(this.number, magnetText(String(n), 170, '#FF4B3E'));
    this.fit = Math.min(1, 330 / this.number.texture.width);
  }
  private fit = 1;
  private under: Sprite | null = null;

  // ---------- бой ----------

  private strike(): void {
    const { door } = this;
    if (!this.fighting) return;
    const before = hitsLeft(door.state);
    const r = door.game.do({ t: 'hitBoss' });
    if (r.refused) return;
    const e = r.events.find((x) => x.t === 'bossHit')!;
    const down = r.events.some((x) => x.t === 'bossDown');
    this.hits++;
    door.hud.set(door.state);
    door.hud.minus();
    if (refuse(door.state, { t: 'hitBoss' })) this.fighting = false;
    void this.swing(before - 1, e.to, e.with !== 'spoon', this.hits, down);
  }

  private async swing(slot: number, to: number, fork: boolean, n: number, down: boolean): Promise<void> {
    const { door } = this;
    this.flying++;
    const from = door.hud.spoonSpot(slot);
    const s = ui(fork ? 'bigFork' : 'bigSpoon');
    const k0 = s.scale.x * 2.3;
    door.over.addChild(s);
    const side = n % 2 ? -1 : 1;
    const at = { x: 836 + side * rand(90, 250), y: rand(380, 560) };
    const hold = { x: at.x + side * 130, y: at.y + 50 };
    await tween(120, (k) => {
      s.position.set(from.x + (hold.x - from.x) * k, from.y + (hold.y - from.y) * k - Math.sin(k * Math.PI) * 50);
      s.rotation = side * (0.3 + 1.9 * k); s.scale.set(k0 * (0.55 + 0.45 * k));
    }, ease.in);
    if (!this.dead) {
      sfx.play('hit', 1000 + n);
      freeze(clock.still ? 0 : 34);
      this.setNumber(Math.min(this.shown, to));
      this.pop.x = 1.3;
      this.body?.recoil(-side);
      door.fx.burst('shard', 7, at.x, at.y, ['#FFE45C', '#ffffff', '#FF8A3D'], 460);
      shake(3);
      void this.helper.coupons(at.x, at.y, 1);
      if (n % 3 === 1) this.ding(side);
    }
    const back = { x: s.x, y: s.y, r: s.rotation };
    await tween(240, (k) => { s.position.set(back.x + (from.x - back.x) * k, back.y + (from.y - back.y) * k - Math.sin(k * Math.PI) * 70); s.rotation = back.r + side * 4 * k; s.scale.set(k0 * (1 - 0.5 * k)); s.alpha = k > 0.75 ? (1 - k) * 4 : 1; });
    s.destroy();
    this.flying--;
    if (this.dead) return;
    if (down) await this.fall();
    else if (this.flying === 0 && !this.fighting) this.ended();
  }

  /** Фейерверк: полсекунды полета из морозилки, взрыв, минус десять. */
  private async launch(events: GameEvent[], from: Point): Promise<void> {
    const { door } = this, e = events.find((x) => x.t === 'firework');
    if (!e) return;
    const down = events.some((x) => x.t === 'bossDown');
    this.flying++;
    if (refuse(door.state, { t: 'hitBoss' })) this.fighting = false;
    const s = put('goods', 'firework'), k0 = s.scale.x, to = { x: 836, y: 440 }, via = { x: from.x + 260, y: 330 };
    door.over.addChild(s);
    sfx.play('fuse');
    await tween(500, (k) => {
      const u = 1 - k, x = u * u * from.x + 2 * u * k * via.x + k * k * to.x, y = u * u * from.y + 2 * u * k * via.y + k * k * to.y;
      const dx = 2 * u * (via.x - from.x) + 2 * k * (to.x - via.x), dy = 2 * u * (via.y - from.y) + 2 * k * (to.y - via.y);
      s.position.set(x, y); s.rotation = Math.atan2(dy, dx) + Math.PI / 2; s.scale.set(k0 * (0.5 + 0.7 * k));
      if (Math.random() < 0.6) door.fx.burst('dot', 2, x, y, ['#FFE45C', '#FF8A3D', '#ffffff'], 120);
    }, ease.in);
    s.destroy();
    this.flying--;
    if (this.dead) return;
    if (!this.fallen) {
      sfx.play('boom');
      shake(18); freeze(clock.still ? 0 : 60);
      for (const [x, y] of [[836, 430], [700, 520], [980, 380], [800, 330]] as const) door.fx.burst('flake', 26, x, y, ['#FF4B4B', '#FFC22E', '#35C46B', '#2F8BFF', '#FF6FB1', '#ffffff'], 760, 30);
      this.setNumber(Math.min(this.shown, e.to));
      this.pop.x = 1.5;
      this.body?.recoil(1, 1.8);
    }
    if (down) await this.fall();
    else if (this.flying === 0 && !this.fighting) this.ended();
  }

  private ding(side: number): void {
    const c = new Container();
    const star = ui('star');
    const text = label(T.ding, { size: 40, color: '#FF2E4D', font: 'Dela Gothic One', outline: '#ffffff' });
    c.addChild(star, text);
    c.position.set(side < 0 ? 270 : 1190, side < 0 ? rand(350, 400) : rand(330, 370)); c.rotation = -0.17;
    this.fxLayer.addChild(c);
    void tween(130, (k) => c.scale.set(0.3 + 0.7 * k), ease.back).then(() => wait(380)).then(() => tween(140, (k) => { if (!c.destroyed) { c.alpha = 1 - k; c.scale.set(1 + 0.2 * k); } })).then(() => { if (!c.destroyed) c.destroy({ children: true }); });
  }

  /** Удары кончились, а босс стоит: можно выпить кофе, запустить фейерверк или сдаться. */
  private ended(): void {
    const { door } = this;
    const s = door.state;
    if (s.boss && s.boss.power > 0 && s.foods.some((f) => f === 'coffee' || f === 'energy' || f === 'firework')) {
      if (this.giveUp) return;
      door.say('noSpoons', true);
      // Кнопка сразу говорит цену; чай ее меняет.
      const price = (): string => {
        const now = door.state, bite = biteOf(now, now.boss?.power ?? 0);
        return bite >= now.nerves ? L.sunday.giveUpLast : fill(L.sunday.giveUp, { bite });
      };
      const b = this.button(price(), 1340, 660, 350, 58, RED, 30, () => { b.root.visible = false; this.fighting = false; void this.bite(); });
      this.giveUp = b.root;
      door.mark = 'giveup';
      const off = onFrame(() => {
        if (this.dead) { off(); return; }
        // Босса добил фейерверк: сдаваться некому.
        if (!door.state.boss?.power) { b.root.visible = false; off(); return; }
        if (b.root.visible) setLabel(b.face, button(price(), 350, 58, RED));
        // Кофе выпит: бой продолжается.
        if (!refuse(door.state, { t: 'hitBoss' }) && !this.fighting) { this.fighting = true; b.root.visible = false; this.giveUp = null; door.mark = 'boss'; off(); }
      });
      return;
    }
    if (s.boss && s.boss.power > 0) void wait(350).then(() => this.bite());
  }
  private giveUp: Container | null = null;

  // ---------- босс упал ----------

  private fallen = false;
  private async fall(): Promise<void> {
    const { door } = this;
    if (this.fallen) return;
    this.fallen = true;
    this.fighting = false;
    door.playing = true;
    const boss = door.state.boss!;
    const from = boss.from, power = boss.max, week = door.state.week;
    slow(0.35, 500);
    sfx.play('bossDown');
    shake(20);
    door.hud.faces('egg');
    // Взрыв из всех отложенных дел.
    const body = this.body!;
    const minis = from.slice(0, 14).map((p) => {
      const a = new Actor(p.code, 1, p.id);
      a.scale.set(0.55); a.position.set(836, 470);
      door.over.addChild(a);
      return { a, vx: rand(-620, 620), vy: rand(-900, -420), r: rand(-7, 7) };
    });
    body.visible = false;
    for (let i = 0; i < 3; i++) door.fx.burst('flake', 40, 836 + rand(-120, 120), 470 + rand(-90, 90), from.flatMap((p) => themeColors(p.code)), 1050, 60);
    void tween(1500, (k) => {
      const t = k * 1.5;
      for (const m of minis) { m.a.position.set(836 + m.vx * t, 470 + m.vy * t + 1100 * t * t); m.a.rotation = m.r * t; m.a.update(clock.dt); }
    }, ease.linear).then(() => { for (const m of minis) m.a.destroy({ children: true }); });
    this.setNumber(0);
    const result = door.game.do({ t: 'endSunday' }).events;
    door.say('bossDown', true);
    await wait(420);
    await this.rain(result, power);
    this.number.visible = false;
    if (this.under) this.under.visible = false;
    await takePhoto(door, this, { from, power, week });
    this.finish();
  }

  /** Итог воскресенья бумажной лентой на месте ночной. */
  private async verdict(text: string, ms: number): Promise<void> {
    const s = sprite(ribbon(text, false));
    s.position.set(800, 742); s.rotation = -0.02;
    this.door.signs.addChild(s);
    await tween(220, (k) => { if (!s.destroyed) s.scale.set(0.2 + 0.8 * k, k); }, ease.back);
    await wait(ms);
    await tween(180, (k) => { if (!s.destroyed) { s.alpha = 1 - k; s.y = 742 + 20 * k; } });
    if (!s.destroyed) s.destroy({ texture: true, textureSource: true });
  }

  /** Дождь купонов. */
  private async rain(events: GameEvent[], hits: number): Promise<void> {
    const { door } = this;
    // Отпускные 12-й недели сюда не входят: о них скажет «Понедельник».
    const got = events.find((e) => e.t === 'coupons' && e.why === 'boss');
    const extra = got?.t === 'coupons' && got.to - got.from > hits;
    if (extra) door.hud.bump('perfect');
    for (let i = 0; i < Math.min(26, 8 + hits); i++) {
      const s = ui((['coupon', 'couponG', 'couponB'] as const)[i % 3]!);
      const k = s.scale.x * rand(0.6, 1), x = rand(120, 1500), r = rand(-1, 1), d = rand(0, 380);
      s.visible = false; door.over.addChild(s);
      void wait(d).then(() => { s.visible = true; return tween(rand(900, 1400), (t) => { s.position.set(x + Math.sin(t * 7 + r) * 40, -60 + 1040 * t); s.rotation = r * 3 * t; s.scale.set(k, k * Math.cos(t * 9)); }, ease.linear); }).then(() => s.destroy());
    }
    const said = this.verdict(fill(L.sunday.won, { n: got?.t === 'coupons' ? got.to - got.from : 0 }), 1300);
    if (got?.t === 'coupons') await wait(300).then(() => { door.hud.setCoupons(got.to); sfx.play('coupon'); });
    await said;
  }

  // ---------- босс кусает ----------

  private async bite(): Promise<void> {
    const { door } = this;
    this.fighting = false;
    door.playing = true;
    const nerves = door.state.nerves, max = door.state.maxNerves;
    const events = door.game.do({ t: 'endSunday' }).events;
    const e = events.find((x) => x.t === 'bite');
    const amount = e?.t === 'bite' ? e.amount : 0;
    const body = this.body!;
    await tween(200, (k) => { body.scale.set(1 + 0.16 * k); body.y = -60 * k; }, ease.back);
    if (amount === 0) door.hud.bump('thick');
    for (let i = 0; i < Math.min(amount, nerves); i++) {
      body.squash.x = 1.12; shake(9);
      sfx.play('egg');
      const spot = door.hud.eggSpot(nerves - 1 - i);
      door.hud.setEggs(nerves - 1 - i, max);
      door.fx.burst('shard', 9, spot.x, spot.y, ['#FFF9EE', '#F0D3AC', '#FFC22E'], 340);
      await wait(350);
    }
    const got = events.find((x) => x.t === 'coupons' && x.why === 'boss');
    if (got?.t === 'coupons') { door.hud.setCoupons(got.to); sfx.play('coupon'); }
    door.say('bossLeft', true);
    const n = e?.t === 'bite' ? e.left : 0;
    await this.verdict(amount ? fill(L.sunday.lost, { n, bite: Math.min(amount, nerves) }) : fill(L.sunday.safe, { n }), 1500);
    // Уходит за край и обещает вернуться.
    const x0 = body.x;
    await tween(800, (k) => { body.x = x0 + 1300 * k; body.y = -60 - Math.abs(Math.sin(k * 14)) * 30; }, ease.in);
    this.finish();
  }

  // ---------- выходной ----------

  private async restDay(events: GameEvent[]): Promise<void> {
    const { door } = this;
    this.panel(true);
    door.hud.faces('egg');
    door.say('rest', true);
    const word = new Container();
    this.root.addChild(word);
    sfx.play('open');
    const sun = ui('card');
    const k = sun.scale.x * 2.1;
    sun.position.set(800, 520); sun.rotation = -0.05;
    word.addChild(sun);
    void tween(400, (p) => { if (!sun.destroyed) sun.scale.set(k * p); }, ease.back);
    void letters(T.dayOff, word, 800, 300, 900, 96, 45);
    const up = events.find((e) => e.t === 'nerves');
    if (up?.t === 'nerves') {
      await wait(500);
      for (let i = up.from; i < up.to; i++) { const spot = door.hud.eggSpot(i); door.hud.setEggs(i + 1, door.state.maxNerves); door.fx.burst('dot', 10, spot.x, spot.y, ['#FF7AA8', '#ffffff'], 260); sfx.play('gift'); await wait(260); }
    }
    door.playing = false;
    door.mark = 'rest';
    await new Promise<void>((resolve) => { this.button(T.toShop, 1400, 650, 210, 60, RED, 30, resolve); });
    door.game.do({ t: 'endSunday' });
  }

  private update(dt: number): void {
    this.rays.rotation += dt * 0.05 * (clock.still ? 0 : 1);
    this.number.scale.set(this.pop.step(dt) * this.fit);
    this.body?.update(dt, this.door.input.pointer);
  }

  override destroy(): void {
    this.door.onLaunch = () => {};
    for (const off of this.offs) off();
    super.destroy();
  }
}
