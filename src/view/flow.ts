// Ход игры на экране: утро, день, ночь, воскресенье, магазин. Состояние меняется сразу, сцены его догоняют.
import type { GameEvent } from '../core/types.ts';
import type { Door } from './door.ts';
import { wait } from './juice.ts';

export class Flow {
  readonly door: Door;
  constructor(door: Door) {
    this.door = door;
    door.onSleep = () => { void this.sleep(); };
  }

  /** Войти в заход с того места, где он сохранен. */
  async enter(): Promise<void> {
    const { door } = this;
    const s = door.state;
    void door.cal.go(s.day, true);
    door.sync(true);
    if (s.phase === 'morning') await this.morning(door.game.do({ t: 'startDay' }).events);
    else { door.sync(true); door.say('morning', true); }
  }

  private async morning(events: GameEvent[]): Promise<void> {
    const { door } = this;
    door.playing = true;
    door.setNight(false);
    if (door.state.phase === 'day') {
      await door.cal.go(door.state.day, door.cal.today === door.state.day);
      door.say('morning', true);
      door.playing = false;
      await door.arrive(events);
    }
    door.playing = false;
    door.sync();
  }

  private async sleep(): Promise<void> {
    const { door } = this;
    door.playing = true;
    const night = door.game.do({ t: 'endDay' }).events;
    const next = door.game.do({ t: 'startDay' }).events;
    door.setNight(true);
    await wait(300);
    for (const e of night) {
      if (e.t === 'grow' || e.t === 'melt' || e.t === 'boom') door.cards.get(e.id)?.setPower(e.to, door.state, door.fx);
    }
    await wait(900);
    await this.morning(next);
  }
}
