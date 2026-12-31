// Ход игры на экране: утро, день, ночь, воскресенье, магазин. Состояние меняется сразу, сцены его догоняют.
import { Container } from 'pixi.js';
import { HALF, WEEKS, themesOf } from '../core/content.ts';
import type { GameEvent } from '../core/types.ts';
import { L, T, fill } from '../i18n/index.ts';
import { atlasesFor, bakeNight, keepOnly, loadAtlas, loadRelief } from './assets.ts';
import { sfx } from './audio.ts';
import { BackScene } from './back.ts';
import { BossScene, bakeYear } from './boss.ts';
import type { Door } from './door.ts';
import { pill, popPill } from './marks.ts';
import { Night } from './night.ts';
import { Shop } from './shop.ts';
import { Tutor } from './tutor.ts';
import { goalCard, memoCard } from './cards.ts';
import { magnetText, plate, sprite, textTexture } from './text.ts';
import { EndScene } from './end.ts';
import { clock, ease, forget, tween, wait } from './juice.ts';
import type { Scene } from './scene.ts';

/** Буквы на бумажке месяца: март, апрель, май, сентябрь, октябрь, ноябрь, декабрь. */
const MONTH_COLORS = ['#2EC4E6', '#35C46B', '#FF4B4B', '#FF8A3D', '#9B5CF6', '#FF6B7D', '#2F8BFF'];

export class Flow {
  readonly door: Door;
  private readonly scenes = new Set<Scene>();
  private readonly night: Night;
  readonly tutor: Tutor;
  /** Месяц начат заново: утром ярлык говорит о прибавке вместо «новая неделя». */
  private wind = false;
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
    if (s.phase === 'morning') await this.dawn();
    else if (s.phase === 'boss') await this.sunday([]);
    else if (s.phase === 'shop') await this.shop();
    else if (s.phase === 'day') { door.sync(true); door.say('morning', true); }
    else await this.end();
  }

  /** Утро, до прихода дел: в первый понедельник – цель и ложки, во второй – памятка. */
  private async dawn(): Promise<void> {
    const { door } = this, { game } = door;
    const first = game.teaching && door.state.day === 0;
    // По ссылке ?from=may или ?from=december обучения не видели: памятка и там.
    const memo = (game.demo || (door.state.scripted && door.state.week === 2)) && door.state.day === 0 && !game.seen('card');
    if (first || memo) {
      door.setNight(false);
      door.hud.set(door.state);
      // Пока открыта карточка, сцена стоит, и нажатия идут в нее, а не в ускорение.
      door.playing = false;
      door.mark = 'lesson';
      if (memo) { await memoCard(door, game.demo === 'may' ? L.card.titleMay : L.card.title); game.see('card'); await this.prepare(); }
      if (first && !game.seen('goal')) { if (await goalCard(door) === 'skip') this.tutor.skip(); else game.see('goal'); }
      if (first && game.teaching) await this.tutor.passed('spoons');
    }
    await this.morning(game.do({ t: 'startDay' }).events);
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
    if (door.state.week === HALF + 1 && door.state.day === 0) door.hud.note(L.fall.note); else door.say('morning', true);
    if (this.wind) { this.wind = false; popPill(door.signs, fill(L.captions.wind, { n: door.state.boost ?? 0 }), 'good', 237, 712, 2500); }
    else if (door.state.day === 0 && door.state.week > 1) popPill(door.signs, fill(L.captions.monday, { n: door.state.spoons }), 'good', 237, 712, 2200);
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
    // Боссы года бывают из тем, которых в декабре на дверце нет.
    const photos = door.state.week === WEEKS ? await bakeYear(door, events) : [];
    const boss = this.open(new BossScene(door, this.night));
    await boss.play(events, photos);
    if (door.state.phase === 'lost' || door.state.phase === 'won') { await this.end(boss); return; }
    if (door.state.week === HALF) {
      // Май отпускаем под открыткой, сентябрь грузим после нее: вместе они не помещаются в предел памяти.
      // Дела сентября висят на дверце раньше, чем придет утро: их картинки нужны сразу после магазина.
      const september = themesOf(door.state.themes, HALF + 1), back = this.open(new BackScene(door));
      await back.play(
        () => { this.shut(boss); keepOnly(['work']); },
        () => { keepOnly(september); for (const t of september) void loadAtlas(t).catch(() => {}); },
      );
      void back.leave().then(() => this.shut(back));
    }
    await this.shop(boss);
  }

  private async shop(before?: BossScene): Promise<void> {
    const { door } = this;
    door.playing = true;
    clock.boost = 1;
    door.hud.set(door.state);
    sfx.setMood('day');
    const shop = this.open(new Shop(door));
    this.tutor.shop = shop;
    const open = shop.play();
    // Под распахнутой дверцей уже новая неделя.
    void wait(520).then(() => { this.shut(before); door.sync(true); });
    await open;
    const events = door.game.do({ t: 'leaveShop' }).events;
    this.tutor.shop = null;
    this.shut(shop);
    door.hud.faces('egg');
    await Promise.all(atlasesFor(door.state).map(loadAtlas));
    void door.cal.go(0, true);
    door.sync(true);
    // Записка про отпуск свое отвисела: холодильник встречает раньше, чем придут дела.
    if (door.state.week === HALF + 1) door.hud.note(L.fall.note);
    const month = events.find((e) => e.t === 'month');
    const more = events.find((e) => e.t === 'nerves' && e.why === 'month');
    if (month?.t === 'month') await this.month(month.month, more?.t === 'nerves' ? more.to - more.from : 0);
    await this.prepare();
    await this.dawn();
  }

  /** Темы месяца на месте, лишние освобождают память. */
  private async prepare(): Promise<void> {
    const themes = atlasesFor(this.door.state);
    keepOnly(themes);
    await Promise.all(themes.map(loadAtlas));
    void loadRelief(themes).then(() => bakeNight(themes));
  }

  /** Новый месяц: крупная бумажка с тем, что изменилось, под ней – сколько нервов прибавилось. */
  private async month(m: number, nerves: number): Promise<void> {
    const { door } = this;
    door.playing = true;
    const c = new Container(); c.position.set(800, 450);
    c.addChild(sprite(plate(860, 260, 20, '#FFFBF0', { shadow: 4 })));
    const [name, ...rest] = T.newMonth[m]!.split('. ');
    const a = sprite(magnetText(name!.toUpperCase(), 84, MONTH_COLORS[m]!)); a.y = -34;
    const b = sprite(textTexture(rest.join('. '), { size: 40, color: '#3a2b52', font: 'Caveat', wrap: 780, fit: 90 })); b.y = 62;
    c.addChild(a, b);
    if (door.game.unlocked) { const u = sprite(textTexture(T.unlocked(T.fridges[door.game.unlocked].name), { size: 24, color: '#9B5CF6' })); u.y = 106; c.addChild(u); door.game.unlocked = null; }
    if (nerves > 0) { const p = pill(fill(L.captions.month, { n: nerves }), 'good'); p.y = 152; c.addChild(p); }
    door.over.addChild(c);
    sfx.play('magnet', 12);
    await tween(320, (k) => { c.scale.set(k); c.rotation = -0.2 * (1 - k) - 0.02; }, ease.back);
    await wait(4200);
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
    // Новый год: под открыткой ничего не видно, темы боссов года больше не нужны.
    const choice = await scene.play(() => { this.shut(before); keepOnly([...atlasesFor(door.state), 'work']); });
    // Заход по ссылке ?from=… живет в памяти вкладки: новый начинается уже на обычном адресе.
    if (choice === 'quit' || (choice === 'fresh' && door.game.demo)) { door.onQuit(); return; }
    this.wind = choice === 'retry';
    if (this.wind) door.game.retry(); else door.game.start();
    await Promise.all(atlasesFor(door.state).map(loadAtlas));
    this.shut(before);
    this.shut(scene);
    void this.prepare();
    door.hud.faces('egg');
    door.setNight(false);
    void door.cal.go(0, true);
    door.sync(true);
    await this.dawn();
  }

  private async sleep(): Promise<void> {
    const { door } = this;
    door.playing = true;
    const night = door.game.do({ t: 'endDay' }).events;
    const next = door.game.do({ t: 'startDay' }).events;
    this.tutor.tonight(night);
    sfx.setMood('night');
    await this.night.play(night);
    clock.boost = 1;
    await this.morning(next);
  }
}
