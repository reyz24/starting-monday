// Крупные карточки обучения: цель до первого дела и памятка перед второй неделей. Памятку показывает и лист «Как играть».
import { Container, Graphics } from 'pixi.js';
import type { KindCode } from '../core/types.ts';
import { L, fill } from '../i18n/index.ts';
import { WEEKS } from '../core/content.ts';
import { Actor } from './actor.ts';
import { loadAtlas, ui } from './assets.ts';
import { sfx } from './audio.ts';
import type { Door } from './door.ts';
import { AMBIENT, clock, ease, onFrame, tween } from './juice.ts';
import { friendMark } from './links.ts';
import { Dim, rich } from './marks.ts';
import { GREEN, RED, Scene } from './scene.ts';
import { label, sprite, textTexture } from './text.ts';

/** Живой персонаж: дышит и моргает, пока слой жив. */
export function alive(parent: Container, code: KindCode, form: number, x: number, y: number, w: number, h: number): void {
  const a = new Actor(code, form, x);
  const b = a.box, k = Math.min(w / b[2], h / b[3]);
  a.scale.set(k); a.position.set(x - (b[0] + b[2] / 2) * k, y - (b[1] + b[3] / 2) * k);
  parent.addChild(a);
  const off = onFrame((dt) => { if (a.destroyed) off(); else a.update(dt); });
  a.update(0);
}
/** Без этих тем памятку не нарисовать. */
export const MEMO_THEMES = ['health', 'work', 'home'];

const BLOCKS = [
  { color: 0xffe1de, cast: [['dentist', 2]], tags: ['plus1', 'plus2', 'double'] },
  { color: 0xdcf6e4, cast: [['urgent', 2]], tags: ['minus1', 'gone2'] },
  { color: 0xffefc2, cast: [['gym', 1]], tags: ['flat'] },
  { color: 0xe9defd, cast: [['leak', 1], ['plumber', 1]], tags: [] },
] as const;

/** Четыре цветных блока: растет, уходит само, ждет, знакомы. Ноль – середина верхнего края. */
export function rules(parent: Container, top: number): void {
  const W = 561, H = 197;
  BLOCKS.forEach((b, i) => {
    const c = new Container();
    c.position.set(i % 2 ? 292 : -292, top + H / 2 + (i > 1 ? H + 22 : 0));
    c.addChild(new Graphics().roundRect(-W / 2, -H / 2, W, H, 18).fill(b.color));
    const row = L.card.rows[i]!;
    const head = label(row.head, { size: 32, color: '#1E1B2E', align: 'left' }); head.position.set(-100, -54);
    const lines = sprite(textTexture(row.text, { size: 24, color: '#5a5676', weight: 800, align: 'left', wrap: 330, fit: 60, line: 1.16 })); lines.position.set(-100, 2);
    c.addChild(head, lines);
    let x = -100;
    if (!b.tags.length) {
      const mark = sprite(friendMark(false)); mark.position.set(-83, 60); mark.scale.set(0.64);
      const like = label(L.card.like, { size: 23, color: '#7a4fc0', align: 'left', wrap: 320, fit: 30 }); like.position.set(-62, 60);
      c.addChild(mark, like);
    }
    for (const text of b.tags.map((t) => L.natures[t][0]!)) {
      const t = rich(`[${text}]`, { font: '900 28px Nunito', size: 28, color: '#5b4a86', step: 1.3 }, 300);
      const w = t.texture.width - 16;
      t.position.set(x + w / 2 - 3, 60); x += w + 12;
      c.addChild(t);
    }
    if (b.cast.length > 1) b.cast.forEach(([code, form], n) => alive(c, code, form, n ? -153 : -240, 28, 78, 92));
    else alive(c, b.cast[0][0], b.cast[0][1], -190, 22, 130, 116);
    parent.addChild(c);
  });
}

/** Карточка поверх затемненной дверцы. Сцена под ней стоит. */
class Modal extends Scene {
  readonly page = new Container();
  private readonly dim: Dim;
  private readonly key: (e: KeyboardEvent) => void;
  readonly done: Promise<string>;
  finish: (how: string) => void = () => {};
  constructor(door: Door, w: number, h: number, y: number) {
    super(door.input);
    this.dim = new Dim(door.stage, []);
    this.page.position.set(800, y);
    this.page.addChild(new Graphics().roundRect(-w / 2 + 8, -h / 2 + 16, w, h, 26).fill({ color: 0x0c1c36, alpha: 0.3 }).roundRect(-w / 2, -h / 2, w, h, 26).fill(0xfffbf0));
    this.root.addChild(this.dim, this.page);
    door.signs.addChild(this.root);
    this.zone({ z: 100, hit: () => true, cursor: 'default' });
    const since = clock.now;
    this.done = new Promise((resolve) => { this.finish = (how) => { if (clock.now - since >= 0.35) resolve(how); }; });
    this.key = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); this.finish('ok'); } };
    window.addEventListener('keydown', this.key);
    sfx.play('magnet', 4);
    void tween(300, (k) => { if (!this.dead) { this.page.scale.set(0.75 + 0.25 * k); this.page.alpha = Math.min(1, k * 2); } }, ease.back, AMBIENT);
  }
  title(text: string, y: number): void { const t = label(text, { size: 56, color: '#3a2b52', font: 'Caveat' }); t.position.set(0, y); this.page.addChild(t); }
  voice(text: string, y: number): void { const t = rich(text, { font: '700 36px Caveat', size: 36, color: '#7a4fc0', step: 1.1 }, 1100); t.position.set(0, y); this.page.addChild(t); }
  /** Кнопка едет вместе с листом. */
  push(text: string, y: number): void { const b = this.button(text, 800, y, 300, 78, RED, 110, () => this.finish('ok'), 32); b.root.position.set(0, y - this.page.y); this.page.addChild(b.root); }
  /** Тень уходит раньше листа: виден магнит, под который он летит. */
  async undim(): Promise<void> { await tween(200, (k) => { if (!this.dead) this.dim.alpha = 1 - k; }); }
  override destroy(): void { window.removeEventListener('keydown', this.key); super.destroy(); }
}

let open: { key: string; words: string; since: number } | null = null;
/** Какая карточка на экране: для тестов. */
export const openCard = (): typeof open => open;

/** Цель и проигрыш. Возвращает skip, если обучение пропустили. */
export async function goalCard(door: Door): Promise<'ok' | 'skip'> {
  const { goal } = L.lessons;
  const m = new Modal(door, 940, 560, 440);
  const texts = { win: fill(goal.win, { weeks: WEEKS }), lose: fill(goal.lose, { nerves: door.state.nerves }) };
  open = { key: 'goal', words: [goal.title, goal.winHead, texts.win, goal.loseHead, texts.lose, goal.voice].join(' '), since: clock.now };
  m.title(goal.title, -218);
  const half = (x: number, color: string, head: string, text: string): Container => {
    const c = new Container(); c.position.set(x, -5);
    c.addChild(new Graphics().roundRect(-205, -159, 410, 318, 22).fill(color).roundRect(-187, -70, 374, 217, 18).fill(0xfffbf0));
    const h = label(head, { size: 37, color: '#ffffff', outline: 'rgba(15,8,74,.28)' }); h.y = -117;
    const t = sprite(textTexture(text, { size: 25, color: '#2f2147', wrap: 356, fit: 64, line: 1.14 })); t.y = 111;
    c.addChild(h, t); m.page.addChild(c);
    return c;
  };
  const win = half(-224, GREEN, goal.winHead, texts.win), lose = half(224, RED, goal.loseHead, texts.lose);
  const post = ui('card'); post.position.set(0, 14); post.rotation = -0.05; post.scale.set(post.scale.x * 1.06); win.addChild(post);
  (['egg', 'egg', 'eggFear', 'shell', 'shell'] as const).forEach((k, i) => { const e = ui(k); e.position.set((i - 2) * 58, 16 + (i % 2) * 4); e.scale.set(e.scale.x * 1.24); lose.addChild(e); });
  m.voice(goal.voice, 192);
  m.push(L.lessons.goal.button, 722);
  const skip = label(goal.skip, { size: 23, color: '#ffffff' }); skip.position.set(800, 806); m.root.addChild(skip);
  m.zone({ z: 110, cursor: 'pointer', hit: (x, y) => Math.abs(x - 800) < 170 && y > 776 && y < 846, tap: () => m.finish('skip') });
  const how = await m.done as 'ok' | 'skip';
  open = null;
  await tween(180, (k) => { if (!m.dead) m.root.alpha = 1 - k; });
  if (!m.dead) m.destroy();
  return how;
}

/** Памятка: по кнопке улетает под синий магнит «?», и тот подпрыгивает. */
export async function memoCard(door: Door, title: string): Promise<void> {
  await Promise.all(MEMO_THEMES.map(loadAtlas));
  const m = new Modal(door, 1180, 660, 430);
  const voice = fill(L.card.voice, { n: door.state.spoons });
  open = { key: 'card', words: [title, ...L.card.rows.flatMap((r) => [r.head, r.text]), voice].join(' '), since: clock.now };
  m.title(title, -272);
  rules(m.page, -218);
  m.voice(voice, 262);
  m.push(L.card.button, 784);
  await m.done;
  open = null;
  void m.undim();
  sfx.play('door');
  const from = { x: 800, y: 430 };
  await tween(420, (k) => { if (!m.dead) { m.page.position.set(from.x + (1566 - from.x) * k, from.y + (52 - from.y) * k - Math.sin(k * Math.PI) * 60); m.page.scale.set(1 - 0.96 * k); m.page.rotation = 0.5 * k; } }, ease.in);
  if (!m.dead) m.destroy();
  sfx.play('magnet', 3);
  await tween(320, (k) => { if (!door.help.destroyed) door.help.scale.set(1 + 0.45 * Math.sin(k * Math.PI) * (1 - k * 0.4)); }, ease.linear);
}
