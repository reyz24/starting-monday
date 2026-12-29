import { setLang, systemLang } from './i18n/index.ts';
import { createStage } from './view/app.ts';
import { atlasesFor, loadAtlas, loadIndex, loadRest, useRenderer } from './view/assets.ts';
import { installDebug } from './view/debug.ts';
import { Door } from './view/door.ts';
import { Flow } from './view/flow.ts';
import { loadFonts } from './view/fonts.ts';
import { Game } from './view/game.ts';
import { Input } from './view/input.ts';
import { applyShake, clock, tick } from './view/juice.ts';
import { makeShapes } from './view/particles.ts';

const [stage] = await Promise.all([createStage(), loadFonts(), loadIndex()]);
useRenderer(stage.app.renderer);
makeShapes(stage.app.renderer);
const game = new Game();
setLang(game.meta.settings.lang ?? systemLang());
clock.still = game.meta.settings.still ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!game.hasRun) game.start();
await Promise.all(['ui', 'goods', 'bg-day', 'bg-night', ...atlasesFor(game.state)].map(loadAtlas));

const input = new Input(stage);
const door = new Door(stage, game, input);
stage.root.addChild(door.root);
stage.app.ticker.add((t) => {
  tick(t.elapsedMS);
  applyShake(stage.root, -stage.view.x * stage.view.scale, -stage.view.y * stage.view.scale);
});
const flow = new Flow(door);
installDebug(stage, game, () => door, input);
void flow.enter();
void loadRest();
