// Рисунки обучения: записка с бирками в тексте, затемнение, кольцо, стрелка, ярлык, рука, карточка по наведению.
import { Container, Graphics, type Sprite } from 'pixi.js';
import type { Stage } from './app.ts';
import { ui } from './assets.ts';
import { AMBIENT, clamp, clock, ease, lerp, tween } from './juice.ts';
import type { Rect } from './layout.ts';
import { RED } from './scene.ts';
import { button, cached, noShadow, once, paint, shadow, sprite, widthOf, type Ctx } from './text.ts';

export interface P { x: number; y: number }

// ---------- текст с бирками ----------

interface Bit { text: string; tag: boolean; w: number }
interface Atom { bits: Bit[]; w: number }
export interface Line { atoms: Atom[]; w: number }
export interface Ink { font: string; size: number; color: string; /** Шаг строк в долях размера. */ step: number }

const NUNITO = (size: number, color: string, weight = 900, step = 1.24): Ink => ({ font: `${weight} ${size}px Nunito`, size, color, step });
const CAVEAT = (size: number, color: string, step = 1.06): Ink => ({ font: `700 ${size}px Caveat`, size, color, step });
export const MAIN = NUNITO(27, '#2f2147'), VOICE = CAVEAT(31, '#7a4fc0');

const TAG = 0.78;
const tagFont = (size: number): string => `900 ${Math.round(size * TAG)}px Nunito`;

/** Слова строки: [бирка] или знак знакомства [?] – одно слово вместе с точкой после нее. Короткое слово держится за следующее, число и тире – за предыдущее. */
function atoms(text: string, ink: Ink): Atom[] {
  const out: Atom[] = [];
  const space = widthOf(' ', ink.font);
  let glue = false;
  for (const word of text.match(/(?:\[[^\]]+\]|[^\s[])+/g) ?? []) {
    const bits = (word.match(/\[[^\]]+\]|[^[]+/g) ?? []).map((x): Bit => (x.startsWith('[')
      ? { text: x.slice(1, -1), tag: true, w: x === '[?]' ? ink.size * 1.34 : widthOf(x.slice(1, -1), tagFont(ink.size)) + ink.size * 0.8 }
      : { text: x, tag: false, w: widthOf(x, ink.font) }));
    const w = bits.reduce((n, b) => n + b.w, 0);
    const back = /^(\d+[.,:!?]*|[–×+=])$/.test(word);
    const last = out.at(-1);
    if (last && (glue || back)) { last.bits.push({ text: ' ', tag: false, w: space }, ...bits); last.w += space + w; }
    else out.push({ bits, w });
    glue = /^[a-zа-яе]{1,2}$/i.test(word);
  }
  return out;
}

function pack(list: Atom[], space: number, wrap: number): Line[] {
  const lines: Line[] = [];
  for (const a of list) {
    const cur = lines.at(-1);
    if (cur && cur.w + space + a.w <= wrap) { cur.atoms.push(a); cur.w += space + a.w; } else lines.push({ atoms: [a], w: a.w });
  }
  return lines;
}

/** Строки уравнены: из всех разбиений с тем же числом строк – самое узкое. */
export function lay(text: string, ink: Ink, wrap: number): Line[] {
  const space = widthOf(' ', ink.font);
  return text.split('\n').flatMap((part) => {
    const list = atoms(part, ink);
    let best = pack(list, space, wrap);
    for (let lo = Math.max(0, ...list.map((a) => a.w)), hi = wrap; hi - lo > 1;) {
      const mid = (lo + hi) / 2, tried = pack(list, space, mid);
      if (tried.length <= best.length) { best = tried; hi = mid; } else lo = mid;
    }
    return best;
  });
}

export function drawTag(g: Ctx, text: string, x: number, mid: number, size: number): void {
  g.font = tagFont(size);
  const w = g.measureText(text).width + size * 0.55, h = size * 1.12;
  shadow(g, 1.5, 3, 2.5, 'rgba(18,35,63,.3)');
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, mid - h / 2, w, h, size * 0.32); g.fill(); noShadow(g);
  g.textAlign = 'left'; g.fillStyle = '#5b4a86'; g.fillText(text, x + size * 0.275, mid + size * 0.28);
}

/** Знак знакомства: белый круг, внутри лиловый с желтым «?» или бледный под значок исхода. */
export function drawFriend(g: Ctx, x: number, y: number, r: number, known = false): void {
  shadow(g, r * 0.09, r * 0.18, r * 0.14, 'rgba(18,35,63,.35)');
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); noShadow(g);
  const q = r * 18.5 / 22;
  g.fillStyle = known ? '#EADFFF' : '#8A4BEB'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill();
  if (known) return;
  g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(x - q * 0.36, y - q * 0.5, q * 0.48, q * 0.3, -0.6, 0, 7); g.fill();
  g.font = `900 ${r * 29 / 22}px Rubik`; g.textAlign = 'center';
  g.strokeStyle = '#6b35c9'; g.lineWidth = r * 0.14; g.strokeText('?', x, y + r * 0.46);
  g.fillStyle = '#FFE45C'; g.fillText('?', x, y + r * 0.46);
}

/** Рисует строки: x – левый край или середина, y – верх первой строки. */
export function write(g: Ctx, lines: Line[], ink: Ink, x: number, y: number, center = false): void {
  const space = widthOf(' ', ink.font);
  lines.forEach((l, i) => {
    let at = center ? x - l.w / 2 : x;
    const base = y + ink.size * ink.step * (i + 0.5) + ink.size * 0.34;
    for (const a of l.atoms) {
      for (const b of a.bits) {
        if (b.tag && b.text === '?') drawFriend(g, at + ink.size * 0.67, base - ink.size * 0.34, ink.size * 0.59);
        else if (b.tag) drawTag(g, b.text, at + ink.size * 0.12, base - ink.size * 0.34, ink.size);
        else { g.font = ink.font; g.textAlign = 'left'; g.fillStyle = ink.color; g.fillText(b.text, at, base); }
        at += b.w;
      }
      at += space;
    }
  });
}
export const tall = (lines: Line[], ink: Ink): number => lines.length * ink.size * ink.step;

/** Надпись с бирками внутри, середина – в нуле. */
export function rich(text: string, ink: Ink, wrap: number): Sprite {
  const lines = lay(text, ink, wrap);
  const w = Math.max(...lines.map((l) => l.w)) + 16, h = tall(lines, ink) + 16;
  return sprite(cached(`rich|${text}|${ink.font}|${ink.color}|${wrap}`, () => paint(w, h, w / 2, h / 2, (g) => write(g, lines, ink, 0, 8 - h / 2, true))));
}

// ---------- записка ----------

const PAD = 30, FOLD = 40, BUTTON = 46;

export class Note extends Container {
  readonly w: number;
  readonly h: number;
  readonly hasButton: boolean;
  private readonly paper: Sprite;
  private readonly tilt: number;
  constructor(main: string, voice: string, w: number, next = '') {
    super();
    const wrap = w - PAD * 2;
    const a = lay(main, MAIN, wrap), b = voice ? lay(voice, VOICE, wrap) : [];
    const gap = b.length ? 9 : 0;
    let h = PAD * 2 + tall(a, MAIN) + gap + tall(b, VOICE);
    const bw = next ? Math.round(widthOf(next, '900 22px Nunito')) + 56 : 0;
    // Кнопка встает в один ряд с короткой последней строкой, иначе ей нужен свой.
    const tail = b.at(-1)?.w ?? a.at(-1)!.w;
    if (next && tail + bw + 14 > wrap + 10) h += BUTTON + 2;
    this.w = w; this.h = Math.round(h); this.hasButton = !!next;
    const m = 60, x = -w / 2, y = -this.h / 2;
    this.paper = sprite(once(`note|${main}|${voice}`, () => paint(w + m * 2, this.h + m * 2, w / 2 + m, this.h / 2 + m, (g) => {
      const f = g.createLinearGradient(0, y, 0, -y);
      f.addColorStop(0, '#FFF19A'); f.addColorStop(1, '#FFDD52');
      g.beginPath(); g.moveTo(x, y); g.lineTo(-x, y); g.lineTo(-x, -y - FOLD); g.lineTo(-x - FOLD, -y); g.lineTo(x, -y); g.closePath();
      g.shadowColor = 'rgba(18,35,63,.42)'; g.shadowOffsetX = 12; g.shadowOffsetY = 24; g.shadowBlur = 36;
      g.fillStyle = f; g.fill(); noShadow(g);
      g.fillStyle = 'rgba(255,255,255,.34)'; g.fillRect(x, y, w, 17);
      g.beginPath(); g.moveTo(-x - FOLD, -y); g.lineTo(-x - FOLD + 5, -y - FOLD + 5); g.lineTo(-x, -y - FOLD); g.closePath(); g.fillStyle = '#DDB52F'; g.fill();
      write(g, a, MAIN, x + PAD, y + PAD);
      if (b.length) write(g, b, VOICE, x + PAD, y + PAD + tall(a, MAIN) + gap);
    })));
    const pin = sprite(cached('notepin', () => paint(56, 56, 28, 25, (g) => {
      g.shadowColor = 'rgba(18,35,63,.36)'; g.shadowBlur = 10; g.shadowOffsetX = 4; g.shadowOffsetY = 9;
      g.fillStyle = '#a6324b'; g.beginPath(); g.arc(0, 3, 17, 0, 7); g.fill(); noShadow(g);
      const f = g.createRadialGradient(-5, -7, 0, -5, -7, 27); f.addColorStop(0, '#ff9797'); f.addColorStop(0.42, RED); f.addColorStop(1, '#cc3d4b');
      g.fillStyle = f; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
    })));
    pin.position.set(0, y);
    this.addChild(this.paper, pin);
    if (next) { const s = sprite(button(next, bw, BUTTON, RED, 22)); s.position.set(-x - bw / 2 - 24, -y - BUTTON / 2 - 14); this.addChild(s); }
    this.tilt = -0.012;
    this.rotation = this.tilt;
    this.scale.set(0);
    void tween(300, (k) => { if (!this.destroyed) this.scale.set(k); }, ease.back, AMBIENT);
  }
  private shaken = -9;
  /** Действие мимо урока: записка вздрагивает. */
  shudder(): void { this.shaken = clock.now; }
  sway(): void {
    const t = clock.now - this.shaken;
    this.rotation = this.tilt + (clock.still ? 0 : Math.sin(clock.now * 1.7) * 0.007) + (t < 0.4 ? Math.sin(t * 42) * 0.035 * (1 - t / 0.4) : 0);
  }
  override destroy(): void { this.paper.texture.destroy(true); super.destroy({ children: true }); }
}

// ---------- затемнение ----------

/** Темный слой с окнами. Рисунок вдвое мельче поля: резкие только рамки, они нарисованы сверху. */
export class Dim extends Container {
  private pic: Sprite | null = null;
  private readonly frames = new Graphics();
  private readonly quit: () => void;
  constructor(stage: Stage, lights: Rect[]) {
    super();
    const draw = (): void => {
      const v = stage.view;
      this.pic?.texture.destroy(true); this.pic?.destroy();
      this.pic = sprite(paint(v.w + 8, v.h + 8, 4 - v.x, 4 - v.y, (g) => {
        g.fillStyle = 'rgba(12,28,54,.62)'; g.fillRect(v.x - 4, v.y - 4, v.w + 8, v.h + 8);
        g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
        for (const r of lights) { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 18); g.fill(); }
      }, 0.5));
      this.addChildAt(this.pic, 0);
    };
    this.addChild(this.frames);
    draw();
    for (const r of lights) this.frames.roundRect(r.x, r.y, r.w, r.h, 18).stroke({ color: 0xffffff, width: 5 });
    this.quit = stage.onResize(draw);
    this.alpha = 0;
    void tween(200, (k) => { if (!this.destroyed) this.alpha = k; }, ease.out, AMBIENT);
  }
  override destroy(): void { this.quit(); this.pic?.texture.destroy(true); super.destroy({ children: true }); }
}

// ---------- маркер ----------

const stroke = (g: Graphics, list: P[], close = false): void => {
  if (list.length < 2) return;
  const [a, ...rest] = list;
  for (const [width, color] of [[13, 0xffffff], [7, 0xff3b3b]] as const) {
    g.moveTo(a!.x, a!.y);
    for (const p of rest) g.lineTo(p.x, p.y);
    if (close) g.closePath();
    g.stroke({ width, color, cap: 'round', join: 'round' });
  }
};

export interface Oval { x: number; y: number; rx: number; ry: number }
/** Кольцо от руки: чуть неровное, концы заходят друг за друга. k – сколько уже нарисовано. */
export function drawRing(g: Graphics, o: Oval, k: number): void {
  g.clear();
  if (k <= 0) return;
  const n = 56, list: P[] = [];
  for (let i = 0; i <= n * k; i++) {
    const t = i / n, a = -2.3 + t * 6.9;
    const r = 0.975 + 0.05 * t + 0.018 * Math.sin(a * 2 + 0.6);
    list.push({ x: o.x + Math.cos(a) * o.rx * r, y: o.y + Math.sin(a) * o.ry * r });
  }
  stroke(g, list);
}

/** Дуга: via – точка, к которой она выгнута. */
export interface Bow { from: P; via: P; to: P }
export const onBow = (b: Bow, t: number): P => {
  const u = 1 - t, c = b.via;
  return { x: u * u * b.from.x + 2 * u * t * c.x + t * t * b.to.x, y: u * u * b.from.y + 2 * u * t * c.y + t * t * b.to.y };
};
export function drawArrow(g: Graphics, b: Bow, k: number): void {
  g.clear();
  if (k <= 0) return;
  const list: P[] = [];
  for (let i = 0; i <= 24; i++) list.push(onBow(b, (i / 24) * k));
  const tip = list.at(-1)!, before = onBow(b, Math.max(0, k - 0.14));
  const a = Math.atan2(tip.y - before.y, tip.x - before.x);
  const side = (d: number): P => ({ x: tip.x - Math.cos(a + d) * 26, y: tip.y - Math.sin(a + d) * 26 });
  // Белая подложка наконечника и дуги общая, поэтому рисуем в два прохода.
  for (const [width, color] of [[13, 0xffffff], [7, 0xff3b3b]] as const) {
    g.moveTo(list[0]!.x, list[0]!.y);
    for (const p of list) g.lineTo(p.x, p.y);
    if (k > 0.5) { const l = side(0.52), r = side(-0.52); g.moveTo(l.x, l.y).lineTo(tip.x, tip.y).lineTo(r.x, r.y); }
    g.stroke({ width, color, cap: 'round', join: 'round' });
  }
}

// ---------- ярлык ----------

export type Mood = 'good' | 'tight' | 'bad';
const MOODS: Record<Mood, string> = { good: '#1E9E52', tight: '#C77700', bad: '#E0263C' };
export function pill(text: string, mood: Mood): Sprite {
  return sprite(cached(`pill|${text}|${mood}`, () => {
    const font = '900 22px Nunito', w = widthOf(text, font) + 58, color = MOODS[mood];
    return paint(w + 24, 66, w / 2 + 10, 28, (g) => {
      shadow(g, 2, 4, 3, 'rgba(18,35,63,.32)');
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w / 2, -18, w, 36, 18); g.fill(); noShadow(g);
      g.strokeStyle = color; g.lineWidth = 3.5; g.beginPath(); g.roundRect(-w / 2 + 1.75, -16.25, w - 3.5, 32.5, 16.25); g.stroke();
      const x = -w / 2 + 23;
      g.fillStyle = color; g.beginPath(); g.arc(x, 0, 10.5, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
      if (mood === 'bad') { g.moveTo(x - 4, -4); g.lineTo(x + 4, 4); g.moveTo(x + 4, -4); g.lineTo(x - 4, 4); } else { g.moveTo(x - 5, 0.5); g.lineTo(x - 1.2, 4.2); g.lineTo(x + 5, -3.8); }
      g.stroke();
      g.font = font; g.textAlign = 'left'; g.fillStyle = color; g.fillText(text, x + 19, 7.6);
    });
  }));
}
/** Ярлык выскакивает, висит и гаснет. Стоит внутри поля. */
export function popPill(parent: Container, text: string, mood: Mood, x: number, y: number, ms: number): Sprite {
  const s = pill(text, mood), half = s.texture.width / 2;
  s.position.set(clamp(x, half + 6, 1594 - half), clamp(y, 30, 870));
  parent.addChild(s);
  void tween(140, (k) => { if (!s.destroyed) s.scale.set(k); }, ease.back, AMBIENT)
    .then(() => tween(ms, () => {}, ease.linear, AMBIENT))
    .then(() => tween(180, (k) => { if (!s.destroyed) s.alpha = 1 - k; }, ease.linear, AMBIENT))
    .then(() => { if (!s.destroyed) s.destroy(); });
  return s;
}

// ---------- рука ----------

export type Gesture = { t: 'press'; at: P } | { t: 'switch'; at: P } | { t: 'drag'; from: P; to: P };

/** Рука с кончиком пальца в нуле: нажимает справа, к выключателю приходит сверху, дело несет за макушку. */
export class Hand {
  readonly s = ui('hand');
  constructor(parent: Container) { this.s.anchor.set(0.385, 0.13); this.s.visible = false; parent.addChild(this.s); }
  hide(): void { this.s.visible = false; }
  /** t – секунды с появления. */
  show(g: Gesture, t: number): void {
    const { s } = this;
    s.visible = t >= 0;
    if (t < 0) return;
    if (clock.still) t = 0.5;
    const size = 0.54;
    if (g.t !== 'drag') {
      const p = (t % 1.3) / 1.3, near = Math.max(0, Math.sin(p * Math.PI * 2 - 0.6)), away = 30 * (1 - near);
      const down = g.t === 'switch';
      s.rotation = down ? -2.86 : -1.15;
      s.position.set(g.at.x + (down ? -4 : away), g.at.y - (down ? away : 4));
      s.scale.set(size * (1 - 0.07 * near)); s.alpha = Math.min(1, t * 5);
      return;
    }
    const k = (t % 2.6) / 2.6, m = clock.still ? 0 : ease.inOut(clamp((k - 0.17) / 0.55, 0, 1));
    const lift = 70 * Math.sin(m * Math.PI);
    s.rotation = -0.26 - 0.1 * Math.sin(m * Math.PI);
    s.position.set(lerp(g.from.x, g.to.x, m), lerp(g.from.y, g.to.y, m) - lift);
    s.scale.set(size * (k < 0.1 || k > 0.8 ? 1 : 0.92));
    s.alpha = clock.still ? 1 : k > 0.84 ? Math.max(0, (0.96 - k) / 0.12) : Math.min(1, k / 0.07);
  }
  /** Где рука на поле: для проверки, что она ничего не закрыла. */
  get rect(): Rect | null {
    if (!this.s.visible || this.s.alpha < 0.3) return null;
    const c = Math.cos(this.s.rotation), n = Math.sin(this.s.rotation), z = this.s.scale.x;
    // Видимая часть картинки: палец, кулак, запястье.
    const list = [[-24, 0], [24, 0], [-68, 104], [112, 80], [112, 208], [-10, 214]].map(([x, y]) => ({ x: this.s.x + (x! * c - y! * n) * z, y: this.s.y + (x! * n + y! * c) * z }));
    const x = Math.min(...list.map((p) => p.x)), y = Math.min(...list.map((p) => p.y));
    return { x, y, w: Math.max(...list.map((p) => p.x)) - x, h: Math.max(...list.map((p) => p.y)) - y };
  }
}

// ---------- карточка по наведению ----------

const HEAD = NUNITO(24, '#1E1B2E', 900, 1.2), BODY = NUNITO(20, '#5a5676', 700, 1.3);
/** Белая карточка: заголовок и текст. Ноль – середина. */
export class Info extends Container {
  static readonly W = 372;
  /** Высота карточки с таким текстом. */
  static tall(head: string, body: string): number { return Math.round(34 + tall(lay(head, HEAD, Info.W - 44), HEAD) + tall(lay(body, BODY, Info.W - 44), BODY)); }
  readonly h: number;
  private readonly pic: Sprite;
  constructor(head: string, body: string) {
    super();
    const w = Info.W, wrap = w - 44;
    const a = lay(head, HEAD, wrap), b = lay(body, BODY, wrap);
    const h = this.h = Info.tall(head, body), m = 30;
    this.pic = sprite(once(`info|${head}|${body}`, () => paint(w + m * 2, h + m * 2, w / 2 + m, h / 2 + m, (g) => {
      shadow(g, 4, 9, 7, 'rgba(18,35,63,.36)');
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 16); g.fill(); noShadow(g);
      write(g, a, HEAD, -w / 2 + 22, -h / 2 + 15); write(g, b, BODY, -w / 2 + 22, -h / 2 + 19 + tall(a, HEAD));
    })));
    this.addChild(this.pic);
  }
  override destroy(): void { this.pic.texture.destroy(true); super.destroy({ children: true }); }
}
