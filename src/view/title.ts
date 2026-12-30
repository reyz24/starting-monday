// Начало: закрытая дверца, хромированная надпись, красный магнит «Начать».
import { Container, Graphics, Sprite } from 'pixi.js';
import type { KindCode } from '../core/types.ts';
import { L, T, lang } from '../i18n/index.ts';
import { Actor, shadowOf } from './actor.ts';
import { atlasOf, isLoaded, piece, ui } from './assets.ts';
import { sfx } from './audio.ts';
import { clock, ease, onFrame, tween } from './juice.ts';
import { helpSheet } from './help.ts';
import { BLUE, GREEN, RED, Scene } from './scene.ts';
import { confirm, fridgeSheet, gallerySheet, journalSheet, settingsSheet, type Host } from './sheets.ts';
import { chromeText, label, sprite } from './text.ts';

/** Кто висит на закрытой дверце: код, форма, место, размер, поворот. */
const CAST: [KindCode, number, number, number, number, number][] = [
  ['mom', 1, 236, 400, 1, -0.06], ['dentist', 3, 236, 712, 0.82, 0.05], ['guests', 2, 1370, 430, 0.92, 0.06], ['dishes', 1, 1264, 770, 0.92, -0.08],
  ['granny', 1, 1470, 710, 0.95, 0.05], ['cake', 1, 392, 560, 0.6, -0.12], ['nephew', 1, 560, 822, 0.62, 0.1], ['gym', 1, 1010, 826, 0.58, -0.04],
];

export class Title extends Scene {
  private readonly host: Host;
  private readonly offs: (() => void)[] = [];
  private readonly people: { a: Actor; root: Container; s: Sprite; k: number }[] = [];
  private readonly wall = new Container();
  private readonly waiting = new Set(CAST);

  constructor(host: Host, play: (fresh: boolean) => void) {
    super(host.input);
    this.host = host;
    const { stage, game } = host;
    const bg = new Sprite(piece('bg-day', 'day').texture), seam = new Graphics();
    const fit = (): void => {
      const v = stage.view;
      bg.position.set(v.x, v.y); bg.setSize(v.w, v.h);
      seam.clear().rect(v.x, 158, v.w, 4).fill({ color: 0x2f8377, alpha: 0.35 }).rect(v.x, 162, v.w, 11).fill(0x2f8377).rect(v.x, 173, v.w, 3).fill({ color: 0xd8fff6, alpha: 0.9 });
    };
    fit();
    this.offs.push(stage.onResize(fit));
    this.root.addChild(bg, seam, ui('handleL'), ui('handleS'), this.wall);
    host.layer.addChildAt(this.root, 0);

    const word = sprite(chromeText(T.title, 150));
    word.position.set(800 - word.texture.width / 2 + 20, 330); word.rotation = -0.05;
    const fitTitle = Math.min(1, 1060 / word.texture.width); word.scale.set(fitTitle); word.x = 800 - (word.texture.width * fitTitle) / 2 + 30;
    this.root.addChild(word);

    const begin = (fresh: boolean) => (): void => { sfx.play('magnet', 10); play(fresh); };
    if (game.hasRun) {
      this.button(T.menu.resume, 800, 500, 440, 104, RED, 10, begin(false), 44);
      this.button(T.menu.start, 800, 610, 300, 66, BLUE, 10, () => confirm(host, T.menu.restartAsk, begin(true)), 28);
    } else this.button(T.menu.start, 800, 520, 440, 120, RED, 10, begin(true), 54);
    // О чем игра – сразу под названием; если сохранение испорчено, здесь про него.
    const lead = label(game.broken ? T.menu.broken : L.title.lead, { size: game.broken ? 26 : 36, color: '#0D4A43', font: 'Caveat' }); lead.position.set(800, 412); this.root.addChild(lead);

    const y = 702;
    const items: [string, string, () => void][] = [
      [L.help.title, '#2EC4E6', () => helpSheet(host)],
      [T.menu.journal, GREEN, () => journalSheet(host)], [T.menu.gallery, '#9B5CF6', () => gallerySheet(host)], [T.menu.settings, BLUE, () => settingsSheet(host)],
    ];
    // Выбор холодильника появляется, когда есть из чего выбирать.
    if (game.meta.fridges.length > 1 || game.meta.runs > 0) items.splice(1, 0, [T.menu.fridges, '#FF8A3D', () => fridgeSheet(host)]);
    // Пять кнопок стоят теснее, иначе крайняя наезжает на Стоматолога.
    const w = items.length > 4 ? 156 : 176, step = items.length > 4 ? 166 : 190;
    items.forEach(([t, c, f], i) => this.button(t, 800 + (i - (items.length - 1) / 2) * step, y, w, 58, c, 10, f, 22));
    this.button(lang === 'ru' ? 'EN' : 'RU', 1500, 80, 92, 58, BLUE, 10, () => { const l = lang === 'ru' ? 'en' : 'ru'; game.meta.settings.lang = l; game.saveMeta(); host.changeLang(l); }, 24);
    if (game.meta.wins) { const n = label(`★ ${game.meta.wins}`, { size: 30, color: '#ffffff' }); n.position.set(110, 84); this.root.addChild(n); }
    this.offs.push(onFrame((dt) => this.update(dt)));
  }

  /** Персонажи прилипают к дверце по мере загрузки; играть можно, не дожидаясь их. */
  private update(dt: number): void {
    for (const c of this.waiting) {
      const [code, form, x, y, k, r] = c;
      if (!isLoaded(atlasOf(`${code}-1`))) continue;
      this.waiting.delete(c);
      const root = new Container();
      const a = new Actor(code, form, x);
      const s = shadowOf(a.key);
      root.addChild(s, a); root.position.set(x, y); root.rotation = r; root.scale.set(0);
      s.position.set(5, 12); s.alpha = 0.32;
      this.wall.addChild(root);
      this.people.push({ a, root, s, k });
      void tween(260, (t) => { if (root.destroyed) return; root.scale.set(k * (1.5 - 0.5 * t)); root.alpha = Math.min(1, t * 2); }, ease.in).then(() => { if (!root.destroyed) { a.squish(0.7); sfx.play('magnet', form * 3); } });
      this.zone({
        z: 5, cursor: 'pointer',
        hit: (px, py) => Math.abs(px - x) < 90 * k && Math.abs(py - y) < 110 * k,
        press: () => { a.squish(0.68); a.setVinyl(true); a.bend.v += Math.random() < 0.5 ? -4 : 4; sfx.play('hit', form * 3); sfx.talk(form * 4); },
      });
    }
    const p = this.host.input.pointer;
    for (const { a, root, k } of this.people) {
      a.gaze = { x: (p.x - root.x) / k, y: (p.y - root.y) / k };
      if (!a.vinyl && clock.now > 1) a.setVinyl(true);
      const b = a.box;
      a.light = { x: b[0] + b[2] * 0.22 + (p.x - root.x) * 0.1, y: b[1], z: b[3] * 0.66, night: 0, lamp: 0 };
      a.update(dt);
    }
  }
  override destroy(): void { for (const off of this.offs) off(); super.destroy(); }
}
