// Подсказки первой недели: мерцание, подсвеченный день, рука и записки холодильника. Читать больше ничего не нужно.
import type { State } from '../core/types.ts';
import { T } from '../i18n/index.ts';
import { ui } from './assets.ts';
import type { Card } from './card.ts';
import type { Door } from './door.ts';
import { clock, ease, onFrame } from './juice.ts';

type Step = 'hit' | 'tomorrow' | 'sleep' | 'meet' | null;

export class Tutor {
  private readonly door: Door;
  private readonly hand = ui('hand');
  private readonly off: () => void;
  private step: Step = null;
  private since = 0;
  private noteKey = '';

  constructor(door: Door) {
    this.door = door;
    this.hand.visible = false;
    door.over.addChild(this.hand);
    door.onRelabel = () => { this.noteKey = ''; };
    this.off = onFrame(() => this.update());
  }
  stop(): void { this.off(); }

  private find(code: string): Card | null {
    const s = this.door.state;
    const p = s.cells[s.day]!.find((x) => x.code === code);
    return (p && this.door.cards.get(p.id)) ?? null;
  }

  /** Записка дня: по таблице раздела 5. */
  private note(s: State): void {
    const text = s.tutor === 0 ? T.tutor.hit : s.tutor === 1 ? T.tutor.tomorrow : s.day === 1 ? T.tutor.meet : s.day === 2 ? T.tutor.urgent : s.day === 5 ? T.tutor.sunday : '';
    const key = `${s.day}.${text}`;
    if (!text || key === this.noteKey) return;
    this.noteKey = key;
    this.door.hud.note(text);
  }

  private update(): void {
    const { door, hand } = this;
    const s = door.state;
    if (!s.scripted || s.week !== 1 || s.phase !== 'day' || door.playing) {
      if (this.step) { this.step = null; door.hintCard = null; door.hintDay = -1; door.showForecast(null); }
      hand.visible = false;
      return;
    }
    this.note(s);
    const today = s.cells[s.day]!;
    const step: Step = s.tutor === 0 ? 'hit' : s.tutor === 1 ? 'tomorrow' : s.tutor === 2 && s.day === 0 ? 'sleep' : s.day === 1 ? (today.length ? 'meet' : 'sleep') : null;
    const target = step === 'hit' ? this.find('dishes') : step === 'tomorrow' ? this.find('dentist') : step === 'meet' ? (this.find('mom') ?? this.find('dentist')) : null;
    if (step !== this.step || (target !== door.hintCard && step !== null)) {
      this.step = step; this.since = clock.now;
      door.hintCard = target;
      door.hintDay = step === 'tomorrow' ? 1 : step === 'meet' ? 2 : -1;
      if (!door.held) door.showForecast(step === 'tomorrow' ? target : null);
    }
    // Рука показывает движение, пока игрок сам не взялся.
    const t = clock.now - this.since - 0.9;
    if (!step || door.held || t < 0 || (step !== 'sleep' && !target)) { hand.visible = false; return; }
    hand.visible = true;
    const k = (t % 2.4) / 2.4;
    const base = 0.9 / 1.6;
    if (step === 'hit' || step === 'sleep') {
      const at = target ? target.center : { x: 1516, y: 790 };
      const press = Math.max(0, Math.sin(k * Math.PI * 4)) * 0.16;
      hand.position.set(at.x + 34, at.y + 62); hand.rotation = -0.28; hand.scale.set(base * (1 - press)); hand.alpha = 1;
    } else {
      const from = target!.center, col = door.cal.cols[door.hintDay]!;
      const m = ease.inOut(Math.min(1, Math.max(0, (k - 0.15) / 0.6)));
      hand.position.set(from.x + 20 + (col.x + col.w / 2 - from.x) * m, from.y + 40 + (470 - from.y) * m - Math.sin(m * Math.PI) * 40);
      hand.rotation = -0.28; hand.scale.set(base * (k < 0.15 || k > 0.8 ? 1 : 0.88)); hand.alpha = k > 0.88 ? (1 - k) / 0.12 : Math.min(1, k / 0.1);
    }
  }
}
