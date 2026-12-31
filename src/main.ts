import { Container } from 'pixi.js';
import { KINDS } from './core/content.ts';
import { FIRST_ARRIVALS } from './core/firstWeek.ts';
import type { Lang } from './core/types.ts';
import { T, setLang, systemLang } from './i18n/index.ts';
import { createStage } from './view/app.ts';
import { atlasesFor, bakeNight, loadAtlas, loadIndex, loadRelief, useRenderer, warmAll } from './view/assets.ts';
import { debugOn, installDebug } from './view/debug.ts';
import { Door } from './view/door.ts';
import { Flow } from './view/flow.ts';
import { loadFonts } from './view/fonts.ts';
import { Game } from './view/game.ts';
import { helpSheet } from './view/help.ts';
import { Input } from './view/input.ts';
import { sfx } from './view/audio.ts';
import { applyShake, clock, tick, tween } from './view/juice.ts';
import { label } from './view/text.ts';
import { makeShapes } from './view/particles.ts';
import { menuSheet, type Host } from './view/sheets.ts';
import { Title } from './view/title.ts';

const [stage] = await Promise.all([createStage(), loadFonts(), loadIndex()]);
useRenderer(stage.app.renderer);
makeShapes(stage.app.renderer);
await Promise.all(['ui', 'bg-day'].map(loadAtlas));

const game = new Game();
const input = new Input(stage);
const world = new Container(), layer = new Container();
stage.root.addChild(world, layer);
let door: Door | null = null;
let flow: Flow | null = null;
let title: Title | null = null;

const rotate = document.createElement('div');
rotate.id = 'rotate';
document.body.appendChild(rotate);

function applySettings(): void {
  sfx.volumes(game.meta.settings.sound, game.meta.settings.music);
  clock.still = game.meta.settings.still ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function applyLang(l: Lang): void {
  setLang(l);
  document.documentElement.lang = l;
  document.title = T.title;
  rotate.textContent = T.rotate;
}
applyLang(game.meta.settings.lang ?? systemLang());
applySettings();

/** Персонажи начального экрана и темы первого марта. */
const TITLE_THEMES = ['home', 'health', 'family'];
const host: Host = {
  stage, input, game, layer,
  changed: applySettings,
  changeLang(l) {
    applyLang(l);
    if (title) showTitle();
    else door?.relabel();
  },
  toTitle: home,
  themes: () => (title ? TITLE_THEMES : atlasesFor(game.state)),
  relearn: () => { if (game.demo) return home(); game.relearn(); void play(false); },
};

/** «На главную». Из показа мая – на обычный адрес: там настоящее сохранение. */
function home(): void {
  if (!game.demo) return showTitle();
  const url = new URL(location.href);
  url.searchParams.delete('from');
  location.assign(url);
}

function leave(): void {
  flow?.stop();
  flow = null;
  door = null;
}

function showTitle(): void {
  title?.destroy();
  leave();
  sfx.setMood('day');
  title = new Title(host, (fresh) => { void play(fresh); });
  // Темы марта грузятся, пока игрок смотрит на дверцу.
  void (async () => {
    for (const n of [...TITLE_THEMES, 'bg-night']) await loadAtlas(n).catch(() => {});
    await loadRelief([...TITLE_THEMES].reverse());
  })();
}

async function play(fresh: boolean): Promise<void> {
  if (fresh || !game.hasRun) game.start();
  // Вещи нужны, только когда они есть: в первую неделю полки пусты, и старт легче.
  const things = game.state.habits.length + game.state.foods.length > 0;
  await Promise.all(['bg-night', ...(things ? ['goods'] : []), ...atlasesFor(game.state)].map(loadAtlas));
  title?.destroy();
  title = null;
  leave();
  door = new Door(stage, game, input);
  world.addChild(door.root, door.signs);
  const d = door;
  d.onMenu = () => { if (!d.playing) menuSheet(host); };
  d.onHelp = () => helpSheet(host);
  d.onQuit = home;
  flow = new Flow(door);
  void flow.enter();
  // Рельеф первым, потом в фоне скачивается все остальное.
  // В сценарии первой недели есть дела чужих тем: догружаем их, пока игрок бьет посуду.
  const guests = game.state.scripted && game.state.week === 1 ? [...new Set(FIRST_ARRIVALS.flat().map((c) => KINDS[c].theme))] : [];
  void Promise.all(guests.map((t) => loadAtlas(t).catch(() => {}))).then(() => loadRelief(atlasesFor(game.state))).then(() => bakeNight(atlasesFor(game.state))).then(warmAll);
}

input.onFirst = () => sfx.unlock();
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || e.repeat) return;
  const s = label(sfx.toggle() ? T.menu.soundOff : T.menu.soundOn, { size: 34, color: '#ffffff', outline: '#12233f' });
  s.position.set(800, 860);
  layer.addChild(s);
  void tween(1300, (k) => { s.alpha = Math.min(1, (1 - k) * 3); }).then(() => s.destroy());
});

// Вкладку свернули: звук молчит, время стоит. Вернулись не сразу – сцена догоняет состояние одним махом.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  sfx.sleep(document.hidden);
  if (document.hidden) { hiddenAt = performance.now(); return; }
  if (performance.now() - hiddenAt > 3000 && door?.playing) clock.rush = true;
});

stage.app.ticker.add((t) => {
  tick(t.elapsedMS);
  if (clock.rush && !door?.playing) clock.rush = false;
  sfx.update();
  applyShake(stage.root, -stage.view.x * stage.view.scale, -stage.view.y * stage.view.scale);
});
installDebug(stage, game, () => door, input, () => flow);
if (game.demo || (debugOn && game.hasRun && new URLSearchParams(location.search).has('go'))) void play(false);
else showTitle();
