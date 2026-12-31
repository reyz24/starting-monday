// ?debug=1: окно в игру для тестов. Без параметра ничего не появляется.
import { apply } from '../core/rules.ts';
import type { Action, State } from '../core/types.ts';
import type { Stage } from './app.ts';
import type { Door } from './door.ts';
import type { Flow } from './flow.ts';
import type { Game } from './game.ts';
import type { Input } from './input.ts';
import { loudness, sfx } from './audio.ts';
import { busy, clock, shaking } from './juice.ts';
import { Container, Graphics } from 'pixi.js';
import { KIND_LIST, THEME_LIST } from '../core/content.ts';
import { Actor } from './actor.ts';
import { loadAtlas } from './assets.ts';
import { openJournal } from './sheets.ts';
import { drawnTexts, label } from './text.ts';

export const debugOn = new URLSearchParams(location.search).get('debug') === '1';

export function installDebug(stage: Stage, game: Game, door: () => Door | null, input: Input, flow: () => Flow | null): void {
  if (!debugOn) return;
  const toPage = (x: number, y: number): { x: number; y: number } => ({ x: (x - stage.view.x) * stage.view.scale, y: (y - stage.view.y) * stage.view.scale });
  const sm = {
    get state(): State { return game.state; },
    get meta() { return game.meta; },
    get speed(): number { return clock.speed; },
    set speed(v: number) { clock.speed = v; },
    /** Сколько кадров нарисовано: на медленной машине сцены меряют ими, а не секундами. */
    get frames(): number { return clock.frames; },
    /** Чем рисует PixiJS: webgl, webgpu или canvas. */
    get renderer(): string { return stage.app.renderer.name; },
    get still(): boolean { return clock.still; },
    get busy(): number { return busy(); },
    get idle(): boolean { const d = door(); return !!d && !d.playing && busy() === 0; },
    /** Экран, который ждет игрока; busy – идет сцена. */
    get scene(): string { const d = door(); return !d ? 'title' : d.playing ? 'busy' : d.mark; },
    get playing(): boolean { return !!door()?.playing; },
    get dragging(): boolean { return input.dragging; },
    act: (a: Action) => apply(game.state, a).refused ?? null,
    load: (s: State): void => { game.load(s); location.reload(); },
    /** Точка на странице по координатам поля 1600×900. */
    at: toPage,
    /** Где на странице дело: середина карточки и ее края. */
    card(id: number) {
      const c = door()?.cards.get(id);
      if (!c) return null;
      const b = c.box, { slot } = c;
      const top = toPage(slot.x + b[0] * slot.k, slot.feet - b[3] * slot.k), end = toPage(slot.x + (b[0] + b[2]) * slot.k, slot.feet);
      return { ...toPage(slot.x, slot.feet - (b[3] * slot.k) / 2), left: top.x, top: top.y, right: end.x, bottom: end.y, form: c.form, shown: c.shown, held: c.held, home: Math.hypot(c.x.x - slot.x, c.y.x - (slot.feet - c.feet * slot.k)) < 3 };
    },
    day(d: number) { const r = door()!.cal.cols[d]!; return toPage(r.x + r.w / 2, 480); },
    get audio() { return { on: !!sfx.ctx, state: sfx.ctx?.state ?? 'none', ...sfx.log }; },
    /** Урок или подсказка на экране. */
    get lesson() { return flow()?.tutor.look() ?? null; },
    get meeting(): string { return door()?.meeting ?? ''; },
    get outlook() { return door()?.outlook ?? null; },
    /** Знаки знакомства и линии на дверце. */
    get links() { return door()?.links.look() ?? null; },
    /** Где висят пометки недели, в координатах поля. */
    get week() { const c = door()?.cal; return c ? { clock: c.markAt('clock'), sick: c.markAt('sick'), frost: c.markAt('frost') } : null; },
    /** Магазин: свои вещи, карточка по наведению, окно замены. */
    get shop() { return flow()?.tutor.shop?.look() ?? null; },
    /** Лист журнала на экране. */
    get journal() { return openJournal(); },
    /** Последний отказ с причиной. */
    get refusal(): string { return door()?.refusal ?? ''; },
    texts: drawnTexts, loudness, get shaking(): number { return shaking(); }, get rush(): boolean { return clock.rush; },
    /** Лист всех персонажей из атласов, в раскладке style/cast.png. */
    cast: () => showCast(stage),
    get cards(): number[] { return [...(door()?.cards.keys() ?? [])]; },
    door, clock,
  };
  Object.assign(window, { __sm: sm });
}

async function showCast(stage: Stage): Promise<void> {
  await Promise.all(THEME_LIST.map(loadAtlas));
  const root = new Container();
  stage.app.stage.addChild(root);
  root.addChild(new Graphics().rect(0, 0, 4000, 4000).fill(0x7fd9c8));
  KIND_LIST.forEach((k, i) => {
    const x = 15 + (i % 5) * 406.6, y = 14 + Math.floor(i / 5) * 162.8;
    root.addChild(new Graphics().rect(x, y, 392, 148).fill(0xfffbf0));
    const name = label(k.ru.name, { size: 15, color: '#1E1B2E', align: 'left' });
    name.position.set(x + 11, y + 16);
    root.addChild(name);
    for (let f = 1; f <= k.forms; f++) {
      const a = new Actor(k.code, f, 0);
      const s = 0.42;
      a.scale.set(s); a.position.set(x + (392 * (f - 0.5)) / k.forms, y + 138 - a.feet * s);
      a.update(0);
      root.addChild(a);
    }
  });
}
