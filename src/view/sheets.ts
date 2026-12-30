// Листы под магнитом поверх дверцы: меню, холодильники, журнал, галерея, настройки.
import { Container, Graphics } from 'pixi.js';
import { FRIDGES, MEETING_LIST, THEME_LIST } from '../core/content.ts';
import type { Photo } from '../core/save.ts';
import type { FridgeCode, KindCode, Lang } from '../core/types.ts';
import { L, T, lang } from '../i18n/index.ts';
import { Actor } from './actor.ts';
import { atlasOf, loadAtlas, ui } from './assets.ts';
import { sfx } from './audio.ts';
import type { Game } from './game.ts';
import { helpSheet } from './help.ts';
import { inRect, type Input, type Point } from './input.ts';
import { ease, tween } from './juice.ts';
import { photoCard, savePhoto } from './photo.ts';
import { BLUE, GREEN, GREY, RED, Scene } from './scene.ts';
import type { Stage } from './app.ts';
import { cached, label, paint, plate, setLabel, sprite, textTexture } from './text.ts';

export const ICON_OF = { C: 'door', G: 'gift', E: 'teeth', M: 'tapeRoll' } as const;

export interface Host {
  stage: Stage;
  input: Input;
  game: Game;
  /** Слой поверх всего. */
  layer: Container;
  changeLang(l: Lang): void;
  changed(): void;
  toTitle(): void;
  /** Темы, которые нужны экрану под листом. */
  themes(): readonly string[];
  /** Новый учебный заход с первого урока. */
  relearn(): void;
}

let depth = 0;
/** Открыт хоть один лист: уроки под ним ждут. */
export const sheetOpen = (): boolean => depth > 0;

/** Бумажный лист: приезжает снизу, держится на магните. */
export class Sheet extends Scene {
  readonly host: Host;
  readonly page = new Container();
  readonly z: number;
  onClose: () => void = () => {};

  constructor(host: Host, title: string, w = 1240, h = 760) {
    super(host.input);
    this.host = host;
    this.z = 200 + depth++ * 20;
    const v = host.stage.view;
    const veil = new Graphics().rect(v.x - 200, v.y - 200, v.w + 400, v.h + 400).fill(0x12233f); veil.alpha = 0;
    this.root.addChild(veil, this.page);
    this.page.addChild(sprite(plate(w, h, 18, '#FFFBF0', { shadow: 4 })));
    this.page.position.set(800, 460);
    const head = label(title, { size: 40, color: '#1E1B2E' }); head.y = -h / 2 + 48;
    // На узком листе название сдвигается влево: справа кнопка «Закрыть».
    head.x = Math.min(0, w / 2 - 192 - head.texture.width / 2);
    const magnet = sprite(cached('pin', () => paint(80, 80, 40, 36, (g) => {
      g.shadowColor = 'rgba(18,35,63,.34)'; g.shadowBlur = 14; g.shadowOffsetX = 5; g.shadowOffsetY = 12;
      g.fillStyle = '#a6324b'; g.beginPath(); g.arc(0, 4, 24, 0, 7); g.fill(); g.shadowColor = 'transparent';
      const f = g.createRadialGradient(-7, -10, 0, -7, -10, 38); f.addColorStop(0, '#ff9797'); f.addColorStop(0.42, '#FF4B4B'); f.addColorStop(1, '#cc3d4b');
      g.fillStyle = f; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill();
    })));
    magnet.y = -h / 2 + 2;
    this.page.addChild(head, magnet);
    host.layer.addChild(this.root);
    this.zone({ z: this.z, hit: () => true, cursor: 'default' });
    this.at(T.menu.close, w / 2 - 100, -h / 2 + 50, 150, 48, GREY, () => this.close(), 20);
    sfx.play('magnet', 2);
    void tween(260, (k) => { veil.alpha = 0.5 * k; this.page.y = 460 + 700 * (1 - k); this.page.rotation = 0.05 * (1 - k); }, ease.out);
  }
  /** Кнопка в координатах листа. */
  at(text: string, x: number, y: number, w: number, h: number, color: string, f: () => void, size = 24) {
    const b = this.button(text, 800 + x, 460 + y, w, h, color, this.z + 5, f, size);
    b.root.position.set(x, y);
    this.page.addChild(b.root);
    return b;
  }
  close(): void { if (this.dead) return; depth--; this.destroy(); this.onClose(); }
}

/** Спросить «Да / Нет». */
export function confirm(host: Host, text: string, yes: () => void): void {
  const s = new Sheet(host, '', 700, 300);
  const t = sprite(textTexture(text, { size: 32, color: '#1E1B2E', wrap: 560, fit: 100 })); t.y = -20;
  s.page.addChild(t);
  s.at(T.menu.yes, -120, 90, 190, 58, RED, () => { s.close(); yes(); });
  s.at(T.menu.no, 120, 90, 190, 58, GREY, () => s.close());
}

export function menuSheet(host: Host): void {
  const s = new Sheet(host, T.title, 620, 720);
  const go = (f: (h: Host) => void) => (): void => { s.close(); f(host); };
  s.at(L.help.title, 0, -200, 380, 68, '#2EC4E6', go(helpSheet), 28);
  s.at(T.menu.journal, 0, -110, 380, 68, GREEN, go(journalSheet), 28);
  s.at(T.menu.gallery, 0, -20, 380, 68, '#9B5CF6', go(gallerySheet), 28);
  s.at(T.menu.settings, 0, 70, 380, 68, BLUE, go(settingsSheet), 28);
  s.at(T.menu.quit, 0, 210, 380, 68, RED, () => { s.close(); host.toTitle(); }, 28);
}

// ---------- журнал ----------

export function journalSheet(host: Host): void {
  const s = new Sheet(host, T.journal.title, 1420, 830);
  const known = new Set(host.game.meta.journal);
  const count = label(T.journal.count(MEETING_LIST.filter((m) => known.has(m.key)).length), { size: 24, color: '#5b4a86', weight: 800, align: 'left' });
  count.position.set(-670, -365);
  s.page.addChild(count);
  const COLS = 10, CW = 134, CH = 78;
  const line = sprite(textTexture('', { size: 34, color: '#3a2b52', font: 'Caveat' })); line.position.set(0, 376);
  s.page.addChild(line);
  const cell = sprite(plate(CW - 8, CH - 6, 10, '#ffffff', { shadow: 0.5 })).texture, dim = sprite(plate(CW - 8, CH - 6, 10, '#F1E8D3', { shadow: 0 })).texture;
  const boxes = MEETING_LIST.map((m, i) => {
    const c = new Container();
    c.position.set((i % COLS - (COLS - 1) / 2) * CW, -278 + Math.floor(i / COLS) * CH);
    const has = known.has(m.key);
    const bg = sprite(cached(has ? 'jcell' : 'jdim', () => (has ? cell : dim)));
    bg.anchor.set(0.5);
    c.addChild(bg);
    if (!has) { const q = label('?', { size: 30, color: '#D3C6A8', font: 'Rubik' }); c.addChild(q); }
    s.page.addChild(c);
    const say = (): void => {
      setLabel(line, textTexture(has ? T.meetings[m.key]! : T.journal.unknown, { size: 34, color: has ? '#3a2b52' : '#b9af9c', font: 'Caveat', wrap: 1300, fit: 44 }));
      if (has) c.scale.set(1.08);
    };
    s.zone({ z: s.z + 2, hit: inRect(800 + c.x - CW / 2, 460 + c.y - CH / 2, CW, CH), cursor: has ? 'pointer' : 'default', hover: (on) => { if (on) say(); else if (!c.destroyed) c.scale.set(1); }, tap: say });
    return { c, m, has };
  });
  // Портреты появляются, когда загрузятся их темы.
  void (async () => {
    for (const t of THEME_LIST) {
      try { await loadAtlas(t); } catch { continue; }
      if (s.dead) return;
      for (const { c, m, has } of boxes) if (has) [m.first, m.second].forEach((code, k) => { if (atlasOf(`${code}-1`) === t) c.addChildAt(portrait(code, k ? 30 : -34, 0, 52, 50), 1); });
      for (const { c, m, has } of boxes) if (has && !c.children.some((x) => x.label === 'icon')) { const i = ui(ICON_OF[m.outcome]); i.scale.set(i.scale.x * 0.5); i.position.set(-2, 22); i.label = 'icon'; c.addChild(i); }
    }
  })();
}

/** Неподвижный портрет первой формы. */
export function portrait(code: KindCode, x: number, y: number, w: number, h: number): Container {
  const a = new Actor(code, 1, 0);
  const b = a.box, k = Math.min(w / b[2], h / b[3]);
  a.scale.set(k); a.position.set(x - (b[0] + b[2] / 2) * k, y - (b[1] + b[3] / 2) * k);
  a.update(0);
  return a;
}

// ---------- галерея ----------

export function gallerySheet(host: Host, page = 0): void {
  const s = new Sheet(host, T.gallery.title, 1420, 830);
  const all = host.game.meta.gallery;
  if (!all.length) { const t = label(T.gallery.empty, { size: 40, color: '#5b4a86', font: 'Caveat' }); s.page.addChild(t); return; }
  const PER = 8, pages = Math.ceil(all.length / PER);
  const list = all.slice(page * PER, page * PER + PER);
  void Promise.all([...new Set(list.flatMap((p) => p.from.slice(0, 5).map((x) => atlasOf(`${x.code}-1`))))].map(loadAtlas)).then(() => {
    if (s.dead) return;
    list.forEach((p, i) => {
      const x = (i % 4 - 1.5) * 328, y = i < 4 ? -150 : 190;
      const c = photoCard(p, 420);
      c.scale.set(0.7); c.position.set(x, y); c.rotation = ((i * 37) % 9 - 4) * 0.012;
      s.page.addChild(c);
      s.zone({ z: s.z + 2, hit: inRect(800 + x - 150, 460 + y - 158, 300, 316), cursor: 'pointer', hover: (on) => { if (!c.destroyed) c.scale.set(on ? 0.74 : 0.7); }, tap: () => bigPhoto(host, p) });
    });
  });
  const turn = (d: number) => (): void => { s.close(); gallerySheet(host, page + d); };
  if (page > 0) s.at('‹', -640, 370, 70, 54, BLUE, turn(-1), 34);
  if (page < pages - 1) s.at('›', 640, 370, 70, 54, BLUE, turn(1), 34);
}
function bigPhoto(host: Host, p: Photo): void {
  const s = new Sheet(host, '', 760, 800);
  const c = photoCard(p, 560); c.y = -40;
  s.page.addChild(c);
  s.at(T.photo.save, 0, 336, 300, 60, BLUE, () => { void savePhoto(host.stage, p); });
}

// ---------- холодильники ----------

function fridgePicture(f: FridgeCode, locked: boolean): Container {
  const c = new Container();
  const [body, side, w, h] = f === 'yours' ? [0x7fd9c8, 0x4db9a8, 190, 320] as const : f === 'student' ? [0xff8a6b, 0xd6553f, 170, 220] as const : [0xfff1cf, 0xdfc48d, 210, 330] as const;
  const g = new Graphics();
  g.roundRect(-w / 2 + 8, -h / 2 + 12, w, h, 26).fill({ color: 0x12233f, alpha: 0.18 });
  g.roundRect(-w / 2, -h / 2 + 7, w, h, 26).fill(side).roundRect(-w / 2, -h / 2, w, h, 26).fill(body);
  g.roundRect(-w / 2 + 14, -h / 2 + 10, w * 0.36, h - 24, 18).fill({ color: 0xffffff, alpha: 0.22 });
  g.rect(-w / 2, -h / 2 + h * 0.3, w, 6).fill(side);
  g.roundRect(-w / 2 + 14, -h / 2 + h * 0.36, 9, h * 0.3, 4).fill(0xf4fbff).roundRect(-w / 2 + 14, -h / 2 + 24, 9, h * 0.16, 4).fill(0xf4fbff);
  g.rect(-w / 2 + 20, h / 2 + 4, 24, 12).rect(w / 2 - 44, h / 2 + 4, 24, 12).fill(0x3b4a63);
  c.addChild(g);
  const add = (key: string, x: number, y: number, k: number, r = 0): void => { const s = ui(key); s.position.set(x, y); s.scale.set(s.scale.x * k); s.rotation = r; c.addChild(s); };
  if (f === 'yours') { add('note', 20, 30, 0.34, -0.1); add('heart', 34, -118, 0.6, 0.2); }
  if (f === 'student') { add('fork', -6, 30, 0.8, 0.3); add('fork', 34, 34, 0.8, -0.15); add('couponB', 20, -80, 0.6, -0.2); }
  if (f === 'granny') { add('heartP', -10, -122, 0.7, -0.15); add('heart', 40, -124, 0.55, 0.2); add('card', 24, 40, 0.56, 0.1); }
  if (locked) { c.alpha = 1; const veil = new Graphics().roundRect(-w / 2, -h / 2, w, h + 8, 26).fill({ color: 0x1c2456, alpha: 0.55 }); c.addChild(veil); add('lock', 0, 0, 1.7); }
  return c;
}

export function fridgeSheet(host: Host, start?: () => void): void {
  const { game } = host;
  const s = new Sheet(host, T.menu.fridges, 1240, 740);
  (Object.keys(FRIDGES) as FridgeCode[]).forEach((f, i) => {
    const x = (i - 1) * 390, open = game.meta.fridges.includes(f), mine = game.meta.fridge === f;
    const t = T.fridges[f];
    if (mine) { const r = sprite(plate(350, 560, 26, '#FFEFB0', { shadow: 0, stroke: '#FFC22E', line: 6 })); r.position.set(x, 40); s.page.addChild(r); }
    const pic = fridgePicture(f, !open); pic.position.set(x, -50);
    const name = label(t.name, { size: 32, color: '#1E1B2E' }); name.position.set(x, 158);
    const about = sprite(textTexture(open ? t.text : t.lock, { size: 20, color: open ? '#5a5676' : '#9B5CF6', weight: 800, wrap: 300, fit: 76 })); about.position.set(x, 214);
    s.page.addChild(pic, name, about);
    s.zone({
      z: s.z + 2, hit: inRect(800 + x - 175, 460 - 240, 350, 540), cursor: open ? 'pointer' : 'default',
      hover: (on) => { if (!pic.destroyed) pic.scale.set(on ? 1.05 : 1); },
      tap: () => {
        if (!open) { sfx.play('refuse'); return; }
        game.meta.fridge = f; game.saveMeta(); s.close();
        if (start) start(); else fridgeSheet(host);
      },
    });
  });
}

// ---------- настройки ----------

export function settingsSheet(host: Host): void {
  const { game } = host;
  const s = new Sheet(host, T.menu.settings, 980, 740);
  const st = game.meta.settings;
  const row = (y: number, text: string, sub = ''): void => {
    const l = sprite(textTexture(text, { size: 28, color: '#1E1B2E', align: 'left' })); l.position.set(-420, sub ? y - 12 : y); s.page.addChild(l);
    if (sub) { const u = sprite(textTexture(sub, { size: 17, color: '#5a5676', weight: 700, align: 'left', wrap: 440, fit: 40 })); u.position.set(-420, y + 18); s.page.addChild(u); }
  };
  const slider = (y: number, get: () => number, set: (v: number) => void): void => {
    const g = new Graphics(); s.page.addChild(g);
    const x0 = 60, w = 340;
    const draw = (): void => { const v = get(); g.clear().roundRect(x0, y - 7, w, 14, 7).fill(0xe3d8bf).roundRect(x0, y - 7, Math.max(14, w * v), 14, 7).fill(0x2f8bff).circle(x0 + w * v, y + 4, 21).fill(0x2d57b3).circle(x0 + w * v, y, 21).fill(0x5aa4ff).circle(x0 + w * v - 6, y - 7, 6).fill({ color: 0xffffff, alpha: 0.7 }); };
    const to = (p: Point): void => { set(Math.max(0, Math.min(1, (p.x - 800 - x0) / w))); draw(); host.changed(); };
    draw();
    s.zone({ z: s.z + 3, hit: inRect(800 + x0 - 30, 460 + y - 36, w + 60, 72), cursor: 'pointer', press: to, tap: () => { game.saveMeta(); sfx.play('hit', 2); }, drag: { start: to, move: to, drop: (p) => { to(p); game.saveMeta(); sfx.play('hit', 2); }, cancel: () => game.saveMeta() } });
  };
  const again = (): void => { game.saveMeta(); host.changed(); s.close(); settingsSheet(host); };
  row(-240, T.settings.sound); slider(-240, () => st.sound, (v) => { st.sound = v; });
  row(-165, T.settings.music); slider(-165, () => st.music, (v) => { st.music = v; });
  row(-85, T.settings.still);
  const still = st.still ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  s.at(still ? T.settings.on : T.settings.off, 320, -85, 150, 54, still ? GREEN : GREY, () => { st.still = !still; again(); });
  row(-5, T.settings.lang);
  (['ru', 'en'] as const).forEach((l, i) => s.at(l === 'ru' ? 'Русский' : 'English', 190 + i * 170, -5, 156, 54, lang === l ? GREEN : GREY, () => { if (l !== lang) { st.lang = l; game.saveMeta(); s.close(); host.changeLang(l); settingsSheet(host); } }, 22));
  row(80, T.settings.calm, T.settings.calmText);
  s.at(st.calm ? T.settings.on : T.settings.off, 320, 80, 150, 54, st.calm ? GREEN : GREY, () => { st.calm = !st.calm; again(); });
  s.at(T.settings.reset, 0, 270, 400, 58, RED, () => confirm(host, T.settings.resetAsk, () => { s.close(); game.reset(); host.changed(); host.toTitle(); }));
}

