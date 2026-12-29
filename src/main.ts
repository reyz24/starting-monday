import { Container } from 'pixi.js';
import type { Lang } from './core/types.ts';
import { T, setLang, systemLang } from './i18n/index.ts';
import { createStage } from './view/app.ts';
import { atlasesFor, loadAtlas, loadIndex, loadRest, useRenderer } from './view/assets.ts';
import { debugOn, installDebug } from './view/debug.ts';
import { Door } from './view/door.ts';
import { Flow } from './view/flow.ts';
import { loadFonts } from './view/fonts.ts';
import { Game } from './view/game.ts';
import { Input } from './view/input.ts';
import { applyShake, clock, tick } from './view/juice.ts';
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

const host: Host = {
  stage, input, game, layer,
  changed: applySettings,
  changeLang(l) {
    applyLang(l);
    if (title) showTitle();
    else door?.relabel();
  },
  toTitle: showTitle,
  restart: () => { void play(true); },
};

function leave(): void {
  flow?.stop();
  flow = null;
  door = null;
}

function showTitle(): void {
  title?.destroy();
  leave();
  title = new Title(host, (fresh) => { void play(fresh); });
  // Темы марта грузятся, пока игрок смотрит на дверцу.
  void loadRest(['home', 'health', 'family', 'goods', 'bg-night']);
}

async function play(fresh: boolean): Promise<void> {
  if (fresh || !game.hasRun) game.start();
  await Promise.all(['goods', 'bg-night', ...atlasesFor(game.state)].map(loadAtlas));
  title?.destroy();
  title = null;
  leave();
  door = new Door(stage, game, input);
  world.addChild(door.root);
  const d = door;
  d.onMenu = () => { if (!d.playing) menuSheet(host); };
  flow = new Flow(door);
  void flow.enter();
  void loadRest(atlasesFor(game.state).map((n) => `${n}-n`));
}

stage.app.ticker.add((t) => {
  tick(t.elapsedMS);
  applyShake(stage.root, -stage.view.x * stage.view.scale, -stage.view.y * stage.view.scale);
});
installDebug(stage, game, () => door, input);
if (debugOn && game.hasRun && new URLSearchParams(location.search).has('go')) void play(false);
else showTitle();
