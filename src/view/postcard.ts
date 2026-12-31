// Открытки во весь экран: отпуск посередине захода и Новый год в конце. Общая основа двух сцен.
import { Container, Graphics } from 'pixi.js';
import { L, T } from '../i18n/index.ts';
import { Actor } from './actor.ts';
import { loadAtlas, ui } from './assets.ts';
import { sfx } from './audio.ts';
import type { Door } from './door.ts';
import { clock, ease, onFrame, rand, tween, wait } from './juice.ts';
import { Scene } from './scene.ts';
import { chromeText, label, sprite } from './text.ts';

const PARTY = ['#FF4B4B', '#FFC22E', '#35C46B', '#2F8BFF', '#9B5CF6', '#FF6FB1'];
/** Лампочки на елке: место и цвет. */
const BULBS: [number, number, number][] = [
  [294, 506, 0], [336, 544, 1], [280, 568, 2], [328, 620, 5], [248, 636, 3], [308, 686, 1], [230, 694, 4], [372, 688, 0], [270, 748, 0], [204, 766, 1], [408, 770, 5], [344, 764, 2], [396, 726, 4], [252, 596, 3],
];

export class CardScene extends Scene {
  protected readonly door: Door;
  protected readonly offs: (() => void)[] = [];
  constructor(door: Door) {
    super(door.input);
    this.door = door;
    this.zone({ z: 90, hit: () => true, cursor: 'default' });
  }

  /** Холодильник отключают от розетки, сверху опускается открытка с пальмой. covered – темнота закрыла экран. */
  protected async vacation(covered: () => void): Promise<Container> {
    const { door } = this;
    door.say('won', true);
    const socket = ui('socket'), plug = ui('plug');
    socket.position.set(800, 430); socket.scale.set(socket.scale.x * 2);
    plug.position.set(800, 500); plug.scale.set(plug.scale.x * 2);
    const veil = new Graphics().rect(-600, -300, 2800, 1500).fill(0x0e1338); veil.alpha = 0;
    this.root.addChild(veil, socket, plug);
    await tween(400, (k) => { veil.alpha = 0.45 * k; socket.alpha = plug.alpha = k; });
    await wait(500);
    await tween(160, (k) => { plug.y = 500 - 10 * Math.sin(k * 12); }, ease.linear);
    sfx.play('switch');
    await tween(420, (k) => { plug.y = 500 + 260 * k; plug.rotation = 0.5 * k; veil.alpha = 0.45 + 0.55 * k; }, ease.in);
    socket.visible = plug.visible = false;
    covered();
    await wait(350);

    const v = door.stage.view;
    const card = new Container();
    const sky = new Graphics().rect(v.x, v.y, v.w, v.h).fill(0x8fe3ff).rect(v.x, 520, v.w, v.h).fill(0x2ec4e6).rect(v.x, 620, v.w, v.h).fill(0x1aa0d0);
    const sun = new Graphics().circle(0, 0, 90).fill(0xffd23e); sun.position.set(1420, 150);
    const sand = this.ground(0xffe2a6);
    const waves = new Graphics();
    const palm = new Container();
    palm.addChild(new Graphics().moveTo(0, 0).quadraticCurveTo(-40, -210, 46, -400).stroke({ color: 0x8a5a2b, width: 34, cap: 'round' }));
    const leaves = new Container(); leaves.position.set(46, -400);
    for (const [ex, ey, cx, cy] of [[-210, 60, -150, -70], [-170, -60, -60, -130], [220, 20, 130, -110], [180, 120, 170, 0], [30, 160, 90, 60]] as const) leaves.addChild(new Graphics().moveTo(0, 0).quadraticCurveTo(cx, cy, ex, ey).stroke({ color: 0x2ea84f, width: 40, cap: 'round' }));
    palm.addChild(leaves); palm.position.set(250, 790);
    card.addChild(sky, sun, waves, sand, palm);
    const word = sprite(chromeText(T.end.card, 124)); word.position.set(520, 250); word.rotation = -0.05;
    const under = label(T.end.cardText, { size: 44, color: '#0d4a63', font: 'Caveat' }); under.position.set(690, 330);
    this.deadline(card, 620, 700);
    card.addChild(word, under);
    this.root.addChild(card);
    this.offs.push(onFrame(() => {
      if (card.destroyed) return;
      leaves.rotation = Math.sin(clock.now * 1.1) * 0.05;
      sun.scale.set(1 + Math.sin(clock.now * 1.4) * 0.03);
      waves.clear();
      for (let i = 0; i < 5; i++) { const y = 560 + i * 34, o = Math.sin(clock.now * 0.8 + i) * 40; waves.moveTo(v.x, y); for (let x = v.x; x < v.x + v.w; x += 90) waves.quadraticCurveTo(x + 22 + o * 0.2, y - 9, x + 45 + o * 0.2, y).quadraticCurveTo(x + 67 + o * 0.2, y + 9, x + 90, y); waves.stroke({ color: 0xffffff, width: 4, alpha: 0.28 }); }
    }));
    sfx.play('open');
    await tween(700, (k) => { card.y = -1000 * (1 - k); }, ease.out);
    for (let i = 0; i < 4; i++) { this.confetti(rand(200, 1400)); await wait(130); }
    return card;
  }

  /** Ночь, крыши, снег, елка с гирляндой и салют. covered – экран под открыткой больше не виден. */
  protected async newYear(covered: () => void): Promise<void> {
    const { door } = this, v = door.stage.view, right = v.x + v.w;
    door.hud.note(L.fall.won);
    const card = new Container();
    const sky = new Graphics().rect(v.x, v.y, v.w, v.h).fill(0x141b4f).rect(v.x, 330, v.w, v.h).fill(0x222a7c).rect(v.x, 520, v.w, v.h).fill(0x3d389a);
    const roofs = new Graphics(), windows = new Graphics();
    for (let i = Math.floor(v.x / 130); i * 130 < right; i++) {
      const h = (i * 7919 + 77) % 97, x = i * 130 + 6, w = 108 + (h % 32), top = 500 + (h % 5) * 28;
      roofs.rect(x, top, w, 320).fill(0x1c2160);
      for (let y = top + 22, row = 0; y < 700; y += 60, row++) for (let n = 0; n < 3 + (h % 2); n++) if ((h + row * 5 + n * 3) % 4) windows.rect(x + 14 + n * 28, y, 14, 18).fill(0xffd86a);
    }
    const tree = new Container();
    tree.addChild(new Graphics().rect(284, 780, 32, 38).fill(0x7a4a22));
    for (const [top, base, half] of [[620, 785, 170], [545, 675, 134], [481, 579, 96]] as const) {
      tree.addChild(new Graphics().poly([300, top, 300 - half, base, 300 + half, base]).fill(0x21a35a).poly([300, top, 300 + half, base, 300 + half * 0.36, base]).fill(0x17804a));
    }
    const bulbs = BULBS.map(([x, y, c]) => { const b = new Graphics().circle(0, 0, 11).fill(PARTY[c]!); b.position.set(x, y); tree.addChild(b); return b; });
    const star = ui('up'); const size = star.scale.x * 1.85; star.position.set(300, 455); tree.addChild(star);
    const flakes = Array.from({ length: clock.still ? 24 : 60 }, () => { const f = new Graphics().circle(0, 0, rand(2, 5.4)).fill(0xffffff); f.position.set(rand(v.x, right), rand(v.y, v.y + v.h)); f.alpha = 0.85; return { f, v: rand(26, 62), o: rand(0, 6) }; });
    card.addChild(sky, roofs, windows, this.ground(0xe9f3ff), tree, ...flakes.map((x) => x.f));
    this.deadline(card, 650, 715);
    const word = sprite(chromeText(L.fall.cardTitle, 118));
    const fit = Math.min(1, 780 / word.texture.width); word.scale.set(fit); word.position.set(566, 196); word.rotation = -0.05;
    const under = label(L.fall.cardText, { size: 46, color: '#FFE39A', font: 'Caveat' }); under.position.set(644, 282);
    card.addChild(word, under);
    this.root.addChild(card);
    let next = 0;
    this.offs.push(onFrame((dt) => {
      star.scale.set(size * (1 + (clock.still ? 0 : Math.sin(clock.now * 2.2) * 0.04)));
      bulbs.forEach((b, i) => { b.alpha = clock.still ? 1 : 0.6 + 0.4 * Math.sin(clock.now * 3 + i * 1.7); });
      for (const { f, v: speed, o } of flakes) { f.y += speed * dt; f.x += Math.sin(clock.now + o) * 9 * dt; if (f.y > v.y + v.h + 8) f.position.set(rand(v.x, right), v.y - 8); }
      // Салют: залп раз в полторы секунды.
      if (card.y === 0 && clock.now > next) { next = clock.now + (clock.still ? 5 : rand(1.1, 1.9)); this.confetti(rand(480, 1500), rand(120, 260), 24); }
    }));
    sfx.play('open');
    await tween(700, (k) => { card.y = -1000 * (1 - k); }, ease.out);
    card.y = 0;
    covered();
    for (let i = 0; i < 4; i++) { this.confetti(rand(300, 1400), rand(160, 300)); sfx.play('boom'); await wait(200); }
  }

  /** Песок или снег: один и тот же берег. */
  private ground(color: number): Graphics {
    const v = this.door.stage.view, right = v.x + v.w, low = v.y + v.h;
    return new Graphics().moveTo(v.x, 760).quadraticCurveTo(500, 660, 1100, 740).quadraticCurveTo(1500, 790, right, 730).lineTo(right, low).lineTo(v.x, low).closePath().fill(color);
  }
  /** Дедлайн уже в шезлонге: он никуда не спешит. */
  private deadline(card: Container, x: number, y: number): void {
    void loadAtlas('work').then(() => {
      if (this.dead || card.destroyed) return;
      const a = new Actor('deadline', 1, 3); a.scale.set(1.25); a.position.set(x, y);
      card.addChild(a);
      const off = onFrame((dt) => { if (a.destroyed) { off(); return; } a.gaze = { x: 300, y: -200 }; a.update(dt); });
      this.offs.push(off);
    });
  }
  protected confetti(x: number, y = 380, n = 40): void {
    const { fx } = this.door;
    this.root.addChild(fx);
    fx.burst('flake', n, x, y, PARTY, 900, 80);
  }

  override destroy(): void {
    for (const off of this.offs) off();
    this.door.root.addChild(this.door.fx);
    super.destroy();
  }
}
