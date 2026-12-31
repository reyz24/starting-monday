// Листы под магнитом поверх дверцы: меню, холодильники, журнал, галерея, настройки.
import { ColorMatrixFilter, Container, Graphics, RenderTexture, Sprite, type Texture } from 'pixi.js';
import { FRIDGES, KINDS, KINDS_BY_THEME, MEETING_LIST, THEMES, THEME_LIST } from '../core/content.ts';
import type { Photo } from '../core/save.ts';
import type { FridgeCode, KindCode, Lang, Theme } from '../core/types.ts';
import { L, T, fill, lang } from '../i18n/index.ts';
import { Actor } from './actor.ts';
import { atlasOf, isLoaded, keepOnly, loadAtlas, ui } from './assets.ts';
import { sfx } from './audio.ts';
import type { Game } from './game.ts';
import { helpSheet } from './help.ts';
import { inRect, type Input, type Point } from './input.ts';
import { ease, tween } from './juice.ts';
import { friendMark, outcomeIcon } from './links.ts';
import { photoCard, savePhoto } from './photo.ts';
import { BLUE, GREEN, GREY, RED, Scene } from './scene.ts';
import type { Stage } from './app.ts';
import { cached, label, mix, paint, plate, sprite, textTexture } from './text.ts';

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
    // Лист могут закрыть раньше, чем он доехал.
    void tween(260, (k) => { if (this.dead) return; veil.alpha = 0.5 * k; this.page.y = 460 + 700 * (1 - k); this.page.rotation = 0.05 * (1 - k); }, ease.out);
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
  const s = new Sheet(host, '', 620, 720);
  // Название – надпись, а не заголовок: те же буквы, что на начальном экране.
  const name = label(T.title, { size: 41, color: '#2F8377', font: 'Pacifico', align: 'left' }); name.position.set(-260, -312);
  s.page.addChild(name);
  const go = (f: (h: Host) => void) => (): void => { s.close(); f(host); };
  s.at(L.help.title, 0, -200, 380, 68, '#2EC4E6', go(helpSheet), 28);
  s.at(T.menu.journal, 0, -110, 380, 68, GREEN, go(journalSheet), 28);
  s.at(T.menu.gallery, 0, -20, 380, 68, '#9B5CF6', go(gallerySheet), 28);
  s.at(T.menu.settings, 0, 70, 380, 68, BLUE, go(settingsSheet), 28);
  s.at(T.menu.quit, 0, 210, 380, 68, RED, () => { s.close(); host.toTitle(); }, 28);
}

// ---------- журнал ----------

/** Чужие темы, которые лист догрузил, после закрытия освобождают память. Вызывать до загрузки. */
export function borrowThemes(host: Host): () => void {
  const had = THEME_LIST.filter(isLoaded);
  return () => {
    const now = host.themes(), extra = THEME_LIST.filter((t) => isLoaded(t) && !had.includes(t) && !now.includes(t));
    if (extra.length) keepOnly(THEME_LIST.filter((t) => !extra.includes(t)));
  };
}

/** Один цвет вместо рисунка: пара не найдена, видно только силуэт. */
function silhouette(c: Container, color: number): Container {
  const f = new ColorMatrixFilter();
  f.matrix = [0, 0, 0, 0, (color >> 16) / 255, 0, 0, 0, 0, ((color >> 8) & 255) / 255, 0, 0, 0, 0, (color & 255) / 255, 0, 0, 0, 1, 0];
  f.resolution = 'inherit';
  // Без WebGL фильтра нет, тогда рисунок хотя бы темнеет.
  c.tint = color; c.filters = [f]; c.alpha = 0.9;
  return c;
}

const VIOLET = '#7a4fc0';
/** Портрет одной маленькой картинкой: атлас темы после этого не нужен. */
const FACE = { w: 84, h: 108 };
function bakeFace(stage: Stage, code: KindCode): Texture {
  const a = new Actor(code, 1, 0), b = a.box, k = Math.min(FACE.w / b[2], FACE.h / b[3]);
  a.scale.set(k); a.position.set(-b[0] * k, -b[1] * k);
  a.update(0);
  const t = RenderTexture.create({ width: Math.ceil(b[2] * k), height: Math.ceil(b[3] * k), resolution: 2, antialias: true, autoGenerateMipmaps: true, scaleMode: 'linear' });
  stage.app.renderer.render({ container: a, target: t, clear: true });
  t.source.updateMipmaps();
  a.destroy({ children: true });
  return t;
}
function face(t: Texture, x: number, y: number, w: number, h: number): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5); s.scale.set(Math.min(w / t.width, h / t.height)); s.position.set(x, y);
  return s;
}
const friendsOf = (code: KindCode) => MEETING_LIST.filter((m) => m.first === code || m.second === code);
/** Что показывает журнал: для тестов. */
export interface JournalLook { cells: number; portraits: number; chosen: KindCode; rows: number; found: number }
let journal: JournalLook | null = null;
export const openJournal = (): JournalLook | null => journal;

/** Слева сорок дел по темам, справа знакомые выбранного: найденные с шуткой, остальные силуэтом. */
export function journalSheet(host: Host): void {
  const s = new Sheet(host, L.journal.title, 1420, 830);
  // Все сорок дел сразу – это восемь атласов. Держим их по одному: портреты запекаем, чужую тему тут же отпускаем.
  const faces = new Map<KindCode, Texture>(), wait = new Map<KindCode, (() => void)[]>();
  const withFace = (code: KindCode, f: (t: Texture) => void): void => {
    const t = faces.get(code);
    if (t) f(t); else wait.set(code, [...(wait.get(code) ?? []), () => { f(faces.get(code)!); }]);
  };
  const known = new Set(host.game.meta.journal);
  const last = host.game.meta.journal.at(-1)?.split('+')[0] as KindCode | undefined;
  const count = label(T.journal.count(MEETING_LIST.filter((m) => known.has(m.key)).length), { size: 24, color: '#5b4a86', weight: 800, align: 'left' });
  count.position.set(-670, -365);
  const frame = sprite(plate(98, 124, 14, '#FFEFB0', { shadow: 0, stroke: '#FFC22E', line: 5 }));
  s.page.addChild(count, frame);
  const look: JournalLook = journal = { cells: 0, portraits: 0, chosen: 'mom', rows: 0, found: 0 };
  s.onClose = () => { journal = null; for (const t of faces.values()) t.destroy(true); faces.clear(); };

  // Справа: кто это и с кем знаком.
  const PX = 452, PY = 24, PW = 464, PH = 710, STEP = 78;
  s.page.addChild(new Graphics().roundRect(PX - PW / 2, PY - PH / 2, PW, PH, 22).fill(0xf4edff));
  let side = new Container();
  s.page.addChild(side);
  const choose = (code: KindCode, x: number, y: number): void => {
    frame.position.set(x, y);
    if (side.children.length && look.chosen === code) return;
    side.destroy({ children: true });
    const page = side = new Container();
    s.page.addChild(page);
    const all = friendsOf(code), friends = [...all.filter((m) => known.has(m.key)), ...all.filter((m) => !known.has(m.key))];
    const found = all.filter((m) => known.has(m.key)).length;
    Object.assign(look, { chosen: code, rows: friends.length, found });
    const name = label(KINDS[code][lang].name, { size: 36, color: '#1E1B2E', align: 'left', wrap: 306, fit: 48 }); name.position.set(364, -268);
    const sub = label(fill(L.journal.sub, { m: all.length, n: found }), { size: 22, color: VIOLET, weight: 800, align: 'left' }); sub.position.set(364, -230);
    page.addChild(name, sub);
    const draw = (who: KindCode, f: (t: Texture) => void): void => withFace(who, (t) => { if (!page.destroyed) f(t); });
    draw(code, (t) => page.addChild(face(t, 295, -249, FACE.w, FACE.h)));
    friends.forEach((m, i) => {
      const y = -160 + i * STEP, other = m.first === code ? m.second : m.first, open = known.has(m.key);
      page.addChild(new Graphics().roundRect(PX - 218, y - 35, 436, 70, 14).fill(open ? 0xffffff : 0xe9defa));
      const mark = sprite(friendMark(open)); mark.position.set(324, y); mark.scale.set(0.82); page.addChild(mark);
      if (open) { const icon = outcomeIcon(m.outcome, 22); icon.position.set(324, y); page.addChild(icon); }
      const text = open
        ? sprite(textTexture(T.meetings[m.key]!, { size: 23, color: '#3a2b52', font: 'Caveat', align: 'left', wrap: 308, fit: 56, line: 0.98 }))
        : label(L.journal.unknown, { size: 22, color: '#9c86c8', align: 'left' });
      text.position.set(355, y); page.addChild(text);
      draw(other, (t) => { const p = face(t, 270, y, 58, 58); page.addChild(open ? p : silhouette(p, 0x6b4da8)); });
    });
    if (found < all.length) { const hint = label(L.journal.hint, { size: 28, color: VIOLET, font: 'Caveat', wrap: 430, fit: 34 }); hint.position.set(PX, 347); page.addChild(hint); }
  };

  // Слева: восемь тем столбцами.
  const first = last && last in KINDS ? last : 'mom';
  // Лист открылся под курсором: наведение считается, только когда мышь сдвинули.
  const from = { ...host.input.pointer }, moved = (): boolean => Math.hypot(host.input.pointer.x - from.x, host.input.pointer.y - from.y) > 8;
  THEME_LIST.forEach((t, i) => {
    const x = -620 + i * 100;
    const head = label(THEMES[t][lang], { size: 20, color: mix(THEMES[t].color, '#3a2b52', 0.38), wrap: 85, fit: 26 }); head.position.set(x, -314);
    s.page.addChild(head);
    KINDS_BY_THEME[t].forEach((code, n) => {
      const y = -228 + n * 128, all = friendsOf(code), got = all.filter((m) => known.has(m.key)).length;
      const sum = label(`${got}/${all.length}`, { size: 19, color: got === all.length ? '#1E9E52' : got ? '#5b4a86' : '#b9af9c' }); sum.position.set(x, y + 44);
      s.page.addChild(sum);
      look.cells++;
      const pick = (): void => choose(code, x, y);
      s.zone({ z: s.z + 2, hit: inRect(800 + x - 50, 460 + y - 64, 100, 128), cursor: 'pointer', hover: (on) => { if (on && moved()) pick(); }, tap: pick });
      if (code === first) pick();
      withFace(code, (t) => { s.page.addChild(face(t, x, y - 16, 82, 86)); look.portraits++; });
    });
  });

  const had = THEME_LIST.filter(isLoaded), order = (t: Theme): number => (t === KINDS[first].theme ? 0 : had.includes(t) ? 1 : 2);
  void (async () => {
    for (const t of THEME_LIST.slice().sort((a, b) => order(a) - order(b))) {
      try { await loadAtlas(t); } catch { continue; }
      if (!s.dead) for (const code of KINDS_BY_THEME[t]) {
        faces.set(code, bakeFace(host.stage, code));
        for (const f of wait.get(code) ?? []) f();
        wait.delete(code);
      }
      // Журнал закрыт, а поверх уже другой лист: тема может быть нужна ему, и отпустит ее он сам.
      if (s.dead && sheetOpen()) return;
      if (!had.includes(t) && !host.themes().includes(t)) keepOnly(THEME_LIST.filter((x) => x !== t));
      if (s.dead) return;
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

