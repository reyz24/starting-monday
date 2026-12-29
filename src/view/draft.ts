// Черновая дверца этапа 1: клетки, карточки, перенос с прогнозом, ночь текстом, босс.
import { Assets, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { KINDS } from '../core/content.ts';
import { bossName, problemName } from '../core/names.ts';
import { forecast, tagOf } from '../core/preview.ts';
import { arrivalsFor } from '../core/rules.ts';
import { NEEDS_TARGET } from '../core/items.ts';
import { T } from '../i18n/index.ts';
import { Game } from './game.ts';
import type { Action, GameEvent, Problem, State } from '../core/types.ts';
import type { Stage } from './app.ts';
import { Input, inRect } from './input.ts';

const art = import.meta.glob('../../style/cast/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const form = (p: { code: Problem['code']; power: number }): number => Math.min(KINDS[p.code].forms, p.power >= 8 ? 3 : p.power >= 4 ? 2 : 1);

export function runDraft(stage: Stage): void {
  const { root } = stage;
  const game = new Game();
  if (!game.hasRun) game.start();
  if (game.state.phase === 'morning') game.do({ t: 'startDay' });
  let s = game.state;
  let holding: number | null = null;
  let log: string[] = [];
  const layer = new Container();
  root.addChild(layer);

  const label = (text: string, x: number, y: number, size = 24, fill = 0x1e1b2e): Text => {
    const t = new Text({ text, style: { fontFamily: 'Nunito', fontWeight: '900', fontSize: size, fill, align: 'center' } });
    t.anchor.set(0.5); t.position.set(x, y);
    return t;
  };
  const say = (e: GameEvent): string | null => {
    const n = 'code' in e ? KINDS[e.code].ru.name : '';
    if (e.t === 'grow' || e.t === 'melt' || e.t === 'boom') return `${n}: ${e.from} → ${e.to}`;
    if (e.t === 'gone') return `${n}: само прошло`;
    if (e.t === 'meet') return `${KINDS[e.first.code].ru.name} + ${KINDS[e.second.code].ru.name}: ${e.outcome}`;
    return null;
  };
  const go = (...actions: Action[]): void => {
    for (const a of actions) {
      const r = game.do(a);
      s = game.state;
      const lines = r.events.map(say).filter((x) => x !== null);
      if (a.t === 'endDay') log = lines;
    }
    draw();
  };

  const widths = (): number[] => {
    const w: number[] = DAYS.map((_, d) => (d < s.day ? 64 : d === 6 ? 230 : 190));
    if (s.day < 6) w[s.day] = 1484 - w.reduce((sum, x, d) => sum + (d === s.day ? 0 : x), 0);
    else w[6] = 1100;
    return w;
  };
  const rects = (): { x: number; w: number }[] => { let x = 66; return widths().map((w) => { const r = { x, w }; x += w; return r; }); };

  function card(p: Problem, x: number, y: number, k: number): Container {
    const c = new Container();
    const url = art[`../../style/cast/${p.code}-${form(p)}.svg`]!;
    void Assets.load<Texture>({ src: url, data: { resolution: 2 } }).then((t) => {
      const sp = new Sprite(t); sp.anchor.set(0.5, 1); sp.y = 110; c.addChildAt(sp, 0);
    });
    const tag = tagOf(s, p);
    const tagText = tag.t === 'plus' ? `+${tag.n}` : tag.t === 'minus' ? `–${tag.n}` : tag.t === 'double' ? '×2' : tag.t === 'waits' ? 'ждет'
      : tag.t === 'leaves' ? `уйдет: ${tag.nights}` : tag.t === 'boom' ? `бах: ${tag.nights}` : tag.t === 'gift' ? `подарок: ${tag.nights}` : '?';
    c.addChild(label(String(p.power), 80, 80, 54, 0xe0263c), label(tagText, -60, 96, 22, 0x5b4a86), label(problemName(p, 'ru'), 0, 140, 26));
    c.position.set(x, y); c.scale.set(k);
    return c;
  }

  const zones: (() => void)[] = [];
  const input = new Input(stage);
  function grab(p: Problem, c: Container, d: number, x: number, y: number, k: number): void {
    const hints = new Container();
    let from = { x, y };
    zones.push(input.add({
      z: 1, hit: inRect(x - 90 * k, y - 130 * k, 180 * k, 290 * k),
      tap: () => { if (holding !== null) { const slot = holding; holding = null; go({ t: 'food', slot, id: p.id }); } else if (d === s.day) go({ t: 'hit', id: p.id }); },
      drag: {
        start(at) {
          from = at;
          layer.addChild(hints, c);
          const rs = rects();
          for (const f of forecast(s, p.id)) if (f.allowed) hints.addChild(label(`${f.power ?? '?'}${f.pair ? ' ?' : ''}`, rs[f.day]!.x + rs[f.day]!.w / 2, 285, 40, 0x9b5cf6));
        },
        move(at) { c.position.set(x + at.x - from.x, y + at.y - from.y); },
        drop(at) { go({ t: 'move', id: p.id, day: rects().findIndex((r) => at.x >= r.x && at.x < r.x + r.w) }); },
        cancel() { draw(); },
      },
    }));
  }

  function button(text: string, x: number, y: number, f: () => void): Container {
    const c = new Container();
    c.addChild(new Graphics().roundRect(-110, -34, 220, 68, 18).fill(0xff4b4b), label(text, 0, 0, 24, 0xffffff));
    c.position.set(x, y);
    zones.push(input.add({ z: 2, hit: inRect(x - 110, y - 34, 220, 68), tap: f }));
    return c;
  }

  function draw(): void {
    for (const off of zones.splice(0)) off();
    layer.removeChildren().forEach((c) => c.destroy({ children: true }));
    const g = new Graphics();
    layer.addChild(g);
    rects().forEach((r, d) => {
      g.rect(r.x, 200, r.w, 50).fill(d < s.day ? 0xb9af9c : d === s.day ? 0xffc22e : d === 6 ? 0xff4b4b : 0x2ec4e6);
      g.rect(r.x, 250, r.w - 2, 450).fill(d === s.day ? 0xffefb0 : d === 6 ? 0xffe3df : 0xfffbf0);
      layer.addChild(label(DAYS[d]!, r.x + r.w / 2, 225, 24, 0xffffff));
      const cell = s.cells[d]!;
      cell.forEach((p, i) => {
        const today = d === s.day;
        const [x, y, k] = [today ? r.x + (r.w * (i + 0.5)) / cell.length : r.x + r.w / 2, today ? 460 : 350 + i * 130, today ? 1.1 : 0.55];
        const c = card(p, x, y, k);
        if (today || p.fresh || holding !== null) grab(p, c, d, x, y, k);
        layer.addChild(c);
      });
    });
    layer.addChild(label(`Неделя ${s.week}   Ложки ${s.spoons}   Нервы ${s.nerves}   Купоны ${s.coupons}`, 800, 90, 36));
    layer.addChild(label(log.join('   ·   '), 800, 150, 20));
    if (s.phase === 'day') layer.addChild(button('Спать', 1450, 800, () => go({ t: 'endDay' }, { t: 'startDay' })));
    if (s.phase === 'boss') {
      const b = s.boss;
      if (b) {
        const c = card({ id: 0, code: b.from[0]!.code, power: Math.max(1, b.power), age: 0, sticker: null, parts: [b.from[0]!.code], fresh: false, iced: false }, 900, 460, 1.4);
        zones.push(input.add({ z: 1, hit: inRect(740, 300, 320, 340), press: () => go({ t: 'hitBoss' }), holdMs: 110 }));
        layer.addChild(c, label(`${bossName(b.from, 'ru')}: ${b.power}`, 900, 290, 48, 0xe0263c));
      } else layer.addChild(label('Выходной', 900, 460, 60));
      layer.addChild(button('Дальше', 1450, 800, () => go({ t: 'endSunday' })));
    }
    s.foods.forEach((f, slot) => layer.addChild(button(`${T.goods[f].name}${holding === slot ? ' …' : ''}`, 180 + slot * 240, 800, () => {
      if (NEEDS_TARGET.has(f)) { holding = holding === slot ? null : slot; draw(); } else go({ t: 'food', slot });
    })));
    layer.addChild(label(s.habits.map((h) => T.goods[h].name).join(', '), 800, 30, 22));
    if (s.habits.includes('list') && s.phase === 'day') layer.addChild(label('Завтра: ' + arrivalsFor(s, s.day + 1).map((a) => KINDS[a.code].ru.name).join(', '), 800, 180, 20));
    if (s.phase === 'shop') {
      [...s.shop!.habits, ...s.shop!.foods].forEach((x, i) => {
        if (!x) return;
        layer.addChild(button(T.goods[x].name, 300 + i * 320, 400, () => go({ t: 'buy', offer: i, replace: 0 })), label(T.goods[x].text, 300 + i * 320, 470, 16));
      });
      layer.addChild(button(T.shop.reroll, 1200, 800, () => go({ t: 'reroll' })), button(T.shop.leave, 1450, 800, () => go({ t: 'leaveShop' }, { t: 'startDay' })));
    }
    if (s.phase === 'won' || s.phase === 'lost') {
      layer.addChild(label(s.phase === 'won' ? 'Отпуск!' : 'Нервы кончились', 800, 450, 80));
      if (s.phase === 'lost') layer.addChild(button(T.end.retry(T.months[Math.floor((game.checkpoint.week - 1) / 4)]!), 500, 800, () => { game.retry(); s = game.state; go({ t: 'startDay' }); }));
      layer.addChild(button('Новый заход', 1100, 800, () => { game.start(); s = game.state; go({ t: 'startDay' }); }));
    }
  }
  draw();
  if (new URLSearchParams(location.search).get('debug') === '1') Object.assign(window, { __sm: { get state(): State { return s; } } });
}
