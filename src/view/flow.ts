// Ход игры на экране: утро, день, ночь, воскресенье, магазин. Состояние меняется сразу, сцены его догоняют.
import { Container } from 'pixi.js';
import type { GameEvent } from '../core/types.ts';
import { T } from '../i18n/index.ts';
import { atlasesFor, bakeNight, keepOnly, loadAtlas, loadRelief } from './assets.ts';
import { sfx } from './audio.ts';
import { BossScene } from './boss.ts';
import type { Door } from './door.ts';
import { Night } from './night.ts';
import { Shop } from './shop.ts';
import { Tutor } from './tutor.ts';
import { magnetText, plate, sprite, textTexture } from './text.ts';
import { EndScene } from './end.ts';
import { clock, ease, forget, tween, wait } from './juice.ts';
import type { Scene } from './scene.ts';

export class Flow {
  readonly door: Door;
  private readonly scenes = new Set<Scene>();
  private readonly night: Night;
  private readonly tutor: Tutor;
  constructor(door: Door) {
    this.door = door;
    this.night = new Night(door);
    this.tutor = new Tutor(door);
    // Пробел или щелчок ускоряет сцену в 4 раза.
    door.input.intercept = () => { if (!door.playing) return false; clock.boost = 4; return true; };
    window.addEventListener('keydown', this.onKey);
    door.onSleep = () => { void this.sleep(); };
  }

  private readonly onKey = (e: KeyboardEvent): void => { if (e.code === 'Space' && this.door.playing) { clock.boost = 4; e.preventDefault(); } };
  private open<S extends Scene>(s: S): S { this.scenes.add(s); return s; }
  private shut(s: Scene | undefined): void { if (s && this.scenes.delete(s)) s.destroy(); }

  /** Уйти на главную посреди чего угодно. */
  stop(): void {
    forget();
    window.removeEventListener('keydown', this.onKey);
    this.door.input.intercept = null;
    for (const s of this.scenes) s.destroy();
    this.scenes.clear();
    this.night.stop();
    this.tutor.stop();
    this.door.destroy();
  }

  /** Войти в заход с того места, где он сохранен. */
  async enter(): Promise<void> {
    const { door } = this;
    const s = door.state;
    void door.cal.go(s.day, true);
    door.sync(true);
    if (s.phase === 'morning') await this.morning(door.game.do({ t: 'startDay' }).events);
    else if (s.phase === 'boss') await this.sunday([]);
    else if (s.phase === 'shop') await this.shop();
    else if (s.phase === 'day') { door.sync(true); door.say('morning', true); }
    else await this.end();
  }

  private async morning(events: GameEvent[]): Promise<void> {
    const { door } = this;
    door.playing = true;
    door.mark = 'day';
    sfx.setMood('day');
    door.setNight(false);
    door.hud.set(door.state);
    if (door.state.phase === 'boss') return this.sunday(events);
    // Картинки сегодняшних дел обязаны быть на месте: в первую неделю приходят и чужие темы.
    await Promise.all(atlasesFor(door.state).map(loadAtlas));
    // Дела, дожившие до сегодня, выходят вперед вместе с колонкой.
    await door.cal.go(door.state.day, door.cal.today === door.state.day);
    const early = events.filter((e) => e.t === 'done');
    if (!early.length) door.playing = false;
    door.say('morning', true);
    await door.arrive(events);
    if (early.length) {
      door.hud.bump('twomin');
      for (const e of early) { const c = door.cards.get(e.id); if (c) void door.pop(c); }
      await wait(260);
    }
    door.playing = false;
    door.sync();
  }

  private async sunday(events: GameEvent[]): Promise<void> {
    const { door } = this;
    door.playing = true;
    door.hud.canSleep = false;
    sfx.setMood('sunday');
    if (door.cal.today !== 6) await door.cal.go(6);
    door.hud.set(door.state);
    const boss = this.open(new BossScene(door, this.night));
    await boss.play(events);
    if (door.state.phase === 'lost' || door.state.phase === 'won') { await this.end(boss); return; }
    await this.shop(boss);
  }

  private async shop(before?: BossScene): Promise<void> {
    const { door } = this;
    door.playing = true;
    clock.boost = 1;
    door.hud.set(door.state);
    sfx.setMood('day');
    const shop = this.open(new Shop(door));
    const open = shop.play();
    // Под распахнутой дверцей уже новая неделя.
    void wait(520).then(() => { this.shut(before); door.sync(true); });
    await open;
    const events = door.game.do({ t: 'leaveShop' }).events;
    this.shut(shop);
    door.hud.faces('egg');
    void door.cal.go(0, true);
    door.sync(true);
    const month = events.find((e) => e.t === 'month');
    if (month?.t === 'month') await this.month(month.month);
    await this.prepare();
    await this.morning(door.game.do({ t: 'startDay' }).events);
  }

  /** Темы месяца на месте, лишние освобождают память. */
  private async prepare(): Promise<void> {
    const themes = atlasesFor(this.door.state);
    keepOnly(themes);
    await Promise.all(themes.map(loadAtlas));
    void loadRelief(themes).then(() => bakeNight(themes));
  }

  /** Новый месяц: крупная бумажка с тем, что изменилось. */
  private async month(m: number): Promise<void> {
    const { door } = this;
    door.playing = true;
    const c = new Container(); c.position.set(800, 450);
    c.addChild(sprite(plate(860, 260, 20, '#FFFBF0', { shadow: 4 })));
    const [name, ...rest] = T.newMonth[m]!.split('. ');
    const a = sprite(magnetText(name!.toUpperCase(), 84, ['#2EC4E6', '#35C46B', '#FF4B4B'][m]!)); a.y = -34;
    const b = sprite(textTexture(rest.join('. '), { size: 40, color: '#3a2b52', font: 'Caveat', wrap: 780, fit: 90 })); b.y = 62;
    c.addChild(a, b);
    if (door.game.unlocked) { const u = sprite(textTexture(T.unlocked(T.fridges[door.game.unlocked].name), { size: 24, color: '#9B5CF6' })); u.y = 106; c.addChild(u); door.game.unlocked = null; }
    door.over.addChild(c);
    sfx.play('magnet', 12);
    await tween(320, (k) => { c.scale.set(k); c.rotation = -0.2 * (1 - k) - 0.02; }, ease.back);
    await wait(2300);
    await tween(220, (k) => { c.alpha = 1 - k; c.y = 450 - 60 * k; });
    c.destroy({ children: true });
    clock.boost = 1;
  }

  /** Конец захода; дальше – новый заход или месяц заново. */
  private async end(before?: BossScene): Promise<void> {
    const { door } = this;
    door.playing = true;
    sfx.setMood('day');
    const scene = this.open(new EndScene(door));
    const choice = await scene.play();
    if (choice === 'retry') door.game.retry(); else door.game.start();
    await Promise.all(atlasesFor(door.state).map(loadAtlas));
    this.shut(before);
    this.shut(scene);
    void this.prepare();
    door.hud.faces('egg');
    door.setNight(false);
    void door.cal.go(0, true);
    door.sync(true);
    await this.morning(door.game.do({ t: 'startDay' }).events);
  }

  private async sleep(): Promise<void> {
    const { door } = this;
    door.playing = true;
    const night = door.game.do({ t: 'endDay' }).events;
    const next = door.game.do({ t: 'startDay' }).events;
    sfx.setMood('night');
    await this.night.play(night);
    clock.boost = 1;
    await this.morning(next);
  }
}
