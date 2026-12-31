// Лист «Как играть»: памятка, что где, бирки, босс и встречи.
import { Container, Graphics } from 'pixi.js';
import { HALF } from '../core/content.ts';
import { newRun } from '../core/rules.ts';
import type { KindCode, Problem, State } from '../core/types.ts';
import { L, fill } from '../i18n/index.ts';
import type { Stage } from './app.ts';
import { loadAtlas, ui } from './assets.ts';
import { MEMO_THEMES, rules } from './cards.ts';
import { Door } from './door.ts';
import type { Game } from './game.ts';
import type { Input } from './input.ts';
import { rich } from './marks.ts';
import { BLUE, GREEN, GREY, RED } from './scene.ts';
import { Sheet, borrowThemes, confirm, portrait, type Host } from './sheets.ts';
import { button, label, magnetText, setLabel, sprite, textTexture } from './text.ts';

const PURPLE = '#9B5CF6';
const left = (text: string, size: number, color: string, weight = 900, wrap = 0) => label(text, { size, color, weight, align: 'left', ...(wrap ? { wrap, fit: size * 1.25 } : {}) });

export function helpSheet(host: Host, tab = 0): void {
  const s = new Sheet(host, L.help.title, 1420, 830);
  goal = host.game.hasRun && host.game.state.week > HALF ? L.fall.win : L.help.win;
  // Темы, которых на дверце не было, после закрытия освобождают память.
  const giveBack = borrowThemes(host);
  let body = new Container(), stop: () => void = () => {};
  s.page.addChild(body);
  const tabs = L.help.tabs.map((t, i) => s.at(t, (i - 1.5) * 342, -299, 326, 58, GREY, () => show(i), 25));
  const show = (i: number): void => {
    tabs.forEach((b, n) => setLabel(b.face, button(L.help.tabs[n]!, 326, 58, n === i ? BLUE : GREY, 25)));
    stop(); stop = () => {};
    body.destroy({ children: true });
    const page = body = new Container();
    s.page.addChild(page);
    void PAGES[i]!(page, () => s.dead || page.destroyed).then((off) => { if (s.dead || page.destroyed) off(); else stop = off; });
  };
  s.at(L.help.again, 0, 366, 420, 60, PURPLE, () => {
    const go = (): void => { s.close(); host.relearn(); };
    if (host.game.hasRun) confirm(host, L.help.againAsk, go); else go();
  }, 25);
  s.onClose = () => { stop(); giveBack(); };
  show(tab);
}

type Page = (c: Container, gone: () => boolean) => Promise<() => void>;
const PAGES: Page[] = [memo, map, tags, boss];
/** Победа: до отпуска – отпуск, после – Новый год. */
let goal = '';

// ---------- памятка ----------

async function memo(c: Container, gone: () => boolean): Promise<() => void> {
  await Promise.all(MEMO_THEMES.map(loadAtlas));
  if (gone()) return () => {};
  for (const [x, color, text] of [[-292, GREEN, goal], [292, RED, L.help.lose]] as const) {
    const t = label(text, { size: 28, color: '#ffffff', wrap: 530, fit: 40 }); t.position.set(x, -223);
    c.addChild(new Graphics().roundRect(x - 280, -252, 561, 58, 16).fill(color), t);
  }
  rules(c, -172);
  return () => {};
}

// ---------- что где ----------

const prob = (id: number, code: KindCode, power: number, age = 0): Problem => ({ id, code, power, age, sticker: null, parts: [code], fresh: false, iced: false });
/** Пример: среда второй недели. */
const sample = (): State => ({
  ...newRun(1), week: 2, day: 2, phase: 'day', spoons: 14, coupons: 12, habits: ['ladle', 'quiet'], foods: ['coffee'], themes: ['home', 'health', 'family', 'money', 'work', 'neigh', 'phone'],
  cells: [[], [], [prob(1, 'dentist', 4)], [], [prob(2, 'urgent', 4)], [], [prob(3, 'gym', 3), prob(4, 'guests', 3)]],
});

/** Настоящая дверца с примером, а не картинка: сама становится английской и не устаревает. */
async function map(c: Container, gone: () => boolean): Promise<() => void> {
  await Promise.all(['home', 'health', 'work', 'goods'].map(loadAtlas));
  if (gone()) return () => {};
  const state = sample();
  const stage = { view: { x: 0, y: 0, w: 1600, h: 900, scale: 1 }, onResize: () => () => {} } as unknown as Stage;
  const input = { add: () => () => {}, remove: () => {}, pointer: { x: 800, y: 450 } } as unknown as Input;
  const game = { state, teaching: false, seen: () => true, do: () => ({ state, events: [], refused: 'phase' }) } as unknown as Game;
  const door = new Door(stage, game, input);
  const K = 0.56, X = -690, Y = -250;
  const frame = new Container(); frame.position.set(X, Y); frame.scale.set(K);
  const mask = new Graphics().roundRect(0, 0, 1600, 900, 26).fill(0xffffff);
  frame.addChild(door.root, mask); frame.mask = mask;
  c.addChild(frame);
  void door.cal.go(2, true);
  door.sync(true);
  door.root.eventMode = 'none';

  const spots = door.cards.get(1)!.spots;
  const at: [number, number][] = [[555, 758], [1040, 800], [968, 38], [430, 40], [762, 40], [1120, 34], [spots.number.x + 58, spots.number.y - 26], [spots.tag.x - 52, spots.tag.y], [1318, 676], [1462, 740]];
  at.forEach(([x, y], i) => { const n = badge(i + 1); n.position.set(X + x * K, Y + y * K); c.addChild(n); });
  L.help.map.forEach((text, i) => {
    const y = -222 + i * 50, n = badge(i + 1); n.position.set(248, y);
    const cut = text.indexOf(':'), a = left(text.slice(0, cut + 1), 24, '#1E1B2E');
    const x = 274 + a.texture.width - 6;
    const b = left(text.slice(cut + 1).trim(), 22, '#5a5676', 800, 690 - x);
    a.position.set(274, y); b.position.set(x, y);
    c.addChild(n, a, b);
  });
  return () => door.destroy();
}
function badge(n: number): Container {
  const c = new Container();
  c.addChild(new Graphics().circle(1, 3, 17).fill({ color: 0x12233f, alpha: 0.28 }).circle(0, 0, 17).fill(0xffffff).circle(0, 0, 14).fill(0xff4b4b), label(String(n), { size: n > 9 ? 17 : 19, color: '#ffffff' }));
  return c;
}

// ---------- бирки ----------

const ROWS: [keyof typeof L.natures, KindCode, string][] = [
  ['plus1', 'dishes', '#F0443E'], ['plus2', 'mom', '#F0443E'], ['double', 'dentist', '#F0443E'], ['bomb3', 'deadline', '#F0443E'],
  ['flat', 'gym', '#C77700'], ['minus1', 'router', '#1E9E52'], ['gone2', 'urgent', '#1E9E52'], ['gift', 'granny', '#1E9E52'],
];
async function tags(c: Container, gone: () => boolean): Promise<() => void> {
  await Promise.all(['home', 'health', 'work', 'family', 'phone'].map(loadAtlas));
  if (gone()) return () => {};
  const X = [-548, -376, 150];
  L.help.natureHeads.forEach((t, i) => { const h = left(t, 20, '#9a93b5', 800); h.position.set(X[i]! - (i ? 0 : 40), -247); c.addChild(h); });
  ROWS.forEach(([key, code, color], i) => {
    const y = -199 + i * 66, [tag, what, todo] = L.natures[key];
    if (i % 2 === 0) c.addChild(new Graphics().roundRect(-670, y - 32, 1340, 63, 14).fill(0xf3ecdc));
    const t = rich(`[${tag}]`, { font: '900 28px Nunito', size: 28, color: '#5b4a86', step: 1.3 }, 300);
    t.position.set(-575 + (t.texture.width - 16) / 2, y);
    const a = left(what!, 24, '#2f2147', 900, 516), b = left(todo!, 24, color, 900, 510);
    a.position.set(X[1]!, y); b.position.set(X[2]!, y);
    c.addChild(portrait(code, -626, y, 58, 56), t, a, b);
  });
  return () => {};
}

// ---------- босс и встречи ----------

async function boss(c: Container): Promise<() => void> {
  const head = (text: string, y: number): void => { const h = label(text, { size: 29, color: '#1E1B2E' }); h.y = y; c.addChild(h); };
  head(L.help.bossTitle, -224);
  const [a, b, d, m] = L.help.bossMath, y = -146;
  const cell = (x: number, value: string, color: string, text: string): void => {
    const n = sprite(magnetText(value, 82, color)); n.position.set(x, y + 28);
    const t = label(text, { size: 21, color: '#5a5676', weight: 800 }); t.position.set(x, -66);
    c.addChild(n, t);
  };
  cell(-450, '23', '#FF4B4B', a!); cell(-190, '20', '#FFC22E', b!); cell(70, '3', PURPLE, d!);
  const g = new Graphics();
  const line = (list: number[]): void => { g.moveTo(list[0]!, list[1]!); for (let i = 2; i < list.length; i += 2) g.lineTo(list[i]!, list[i + 1]!); g.stroke({ width: 7, color: 0xb9af9c, cap: 'round', join: 'round' }); };
  line([-334, y + 8, -306, y + 8]); line([-74, y, -46, y]); line([-74, y + 16, -46, y + 16]);
  line([188, y + 8, 224, y + 8]); line([212, y - 4, 224, y + 8, 212, y + 20]);
  c.addChild(g);
  for (let i = 0; i < 3; i++) { const e = ui('shell'); e.scale.set(e.scale.x * 1.35); e.position.set(334 + i * 62, y + 2); c.addChild(e); }
  const minus = label(fill(m!, { n: 3 }), { size: 21, color: '#5a5676', weight: 800 }); minus.position.set(396, -66);
  const rule = sprite(textTexture(L.help.bossRule, { size: 23, color: '#3a3357', weight: 800, wrap: 1300, fit: 34 })); rule.y = -28;
  c.addChild(minus, rule, new Graphics().moveTo(-620, 12).lineTo(620, 12).stroke({ width: 3, color: 0xe9ddc4 }));
  head(L.help.meetTitle, 42);
  const how = rich(L.help.meetHow, { font: '800 22px Nunito', size: 22, color: '#3a3357', step: 1.2 }, 1300); how.y = 88; c.addChild(how);
  L.help.meet.forEach(([icon, text], i) => {
    const x = (i - 1.5) * 332;
    c.addChild(new Graphics().roundRect(x - 156, 124, 312, 176, 18).fill([0xdcf6e4, 0xffefc2, 0xffe1de, 0xe9defd][i]!));
    const p = ui(icon as 'door'); p.scale.set(p.scale.x * 1.45); p.position.set(x, 186);
    const t = sprite(textTexture(text!, { size: 24, color: '#2f2147', wrap: 290, fit: 62 })); t.position.set(x, 264);
    c.addChild(p, t);
  });
  return () => {};
}
