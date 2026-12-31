// Конец захода: Новый год или «Начнешь с понедельника?».
import { Container, Graphics } from 'pixi.js';
import { monthOf } from '../core/content.ts';
import { nextBoost } from '../core/items.ts';
import { joinName } from '../core/names.ts';
import type { Bite } from '../core/types.ts';
import { L, T, fill, lang } from '../i18n/index.ts';
import { ui } from './assets.ts';
import { sfx } from './audio.ts';
import { ease, tween } from './juice.ts';
import { CardScene } from './postcard.ts';
import { BLUE, GREY, RED } from './scene.ts';
import { label, plate, sprite, textTexture } from './text.ts';

export type Choice = 'retry' | 'fresh' | 'quit';

export class EndScene extends CardScene {
  /** covered – победная открытка закрыла экран, и все под ней можно отпустить. */
  async play(covered: () => void): Promise<Choice> {
    const { door } = this;
    const s = door.state, won = s.phase === 'won';
    door.root.parent!.addChild(this.root);
    if (won) await this.newYear(covered); else await this.closed();
    door.playing = false;
    door.mark = 'end';

    const stats: [string, string][] = [
      [T.end.weeks, String(s.stats.weeks)],
      [T.end.best, s.stats.best ? `${joinName(s.stats.best.codes, lang)}, ${s.stats.best.power}` : T.end.none],
      [T.end.meetings, String(s.stats.meetings)],
      [T.end.postponed, String(s.stats.postponed)],
      [T.end.pairs, `${door.game.meta.journal.length} ${T.end.of} 76`],
    ];
    // Куда ушли нервы: четыре последних воскресенья, где босс их забрал.
    const bites = won ? [] : (s.stats.bites ?? []).slice(-4);
    const x = won ? 1220 : bites.length ? 495 : 800, y = won ? 430 : bites.length ? 486 : 470;
    const paper = new Container(); paper.position.set(x, y);
    paper.addChild(sprite(plate(560, 300, 14, '#FFFBF0', { shadow: 3 })));
    stats.forEach(([a, b], i) => {
      const l = sprite(textTexture(a, { size: 22, color: '#5a5676', weight: 800, align: 'left' }));
      const r = sprite(textTexture(b, { size: 25, color: '#1E1B2E', align: 'right', wrap: 480 - l.texture.width, fit: 32 }));
      l.position.set(-250, -108 + i * 54); r.position.set(250, -108 + i * 54);
      if (i) paper.addChild(new Graphics().moveTo(-250, -135 + i * 54).lineTo(250, -135 + i * 54).stroke({ color: 0xe9ddc4, width: 2 }));
      paper.addChild(l, r);
    });
    this.root.addChild(paper);
    const sheets = [paper];
    if (bites.length) sheets.push(this.losses(bites, s.stats.meetings < s.stats.weeks));
    void tween(300, (k) => { for (const p of sheets) if (!p.destroyed) { p.scale.set(0.7 + 0.3 * k); p.alpha = Math.min(1, k * 2); } }, ease.back);
    return new Promise<Choice>((resolve) => {
      const month = T.months[monthOf(door.game.checkpoint.week)]!;
      const cx = won ? x : 800, cy = bites.length ? 734 : y + 220;
      // Шутка на кнопке не говорит, что она делает: это сказано мелко под ней.
      const under = (text: string, at: number): void => { const t = label(text, { size: 21, color: '#ffffff', weight: 800 }); t.position.set(at, cy + 54); this.root.addChild(t); };
      if (!won) { this.button(T.end.retry(month), cx - 170, cy, 316, 64, BLUE, 95, () => resolve('retry')); under(fill(L.lost.retry, { n: nextBoost(door.game.checkpoint) }), cx - 170); under(L.lost.fresh, cx + 170); }
      this.button(T.end.fresh, won ? cx : cx + 170, cy, won ? 420 : 316, 64, RED, 95, () => resolve('fresh'));
      this.button(T.menu.quit, cx, cy + (won ? 76 : 104), 260, 52, GREY, 95, () => resolve('quit'));
    });
  }

  /** По неделям: сила босса, сколько было ложек, сколько яиц разбилось; ниже один совет. */
  private losses(bites: Bite[], few: boolean): Container {
    const c = new Container(); c.position.set(1103, 486);
    c.addChild(sprite(plate(592, 380, 14, '#FFFBF0', { shadow: 3 })));
    const left = (text: string, size: number, color: string, y: number, weight = 900): void => { const t = sprite(textTexture(text, { size, color, weight, align: 'left', wrap: 380, fit: 34 })); t.position.set(-270, y); c.addChild(t); };
    left(L.lost.title, 28, '#1E1B2E', -156);
    bites.forEach((b, i) => {
      const y = -110 + i * 40;
      left(fill(L.lost.row, { week: b.week, boss: b.power, spoons: b.hits }), 22, '#3a3357', y, 800);
      for (let n = 0; n < b.lost; n++) { const e = ui('shell'); e.scale.set(e.scale.x * 0.62); e.position.set(262 - n * 30, y); c.addChild(e); }
    });
    const grown = bites.reduce((n, b) => n + b.grown, 0), all = bites.reduce((n, b) => n + b.power, 0);
    const tip = grown * 2 >= all ? L.lost.tips.growth : few ? L.lost.tips.meet : L.lost.tips.save;
    c.addChild(new Graphics().roundRect(-276, 54, 552, 118, 14).fill(0xe9defd));
    const head = label(L.lost.tryHead, { size: 32, color: '#7a4fc0', font: 'Caveat', align: 'left' }); head.position.set(-254, 80);
    const text = sprite(textTexture(tip, { size: 22, color: '#2f2147', align: 'left', wrap: 510, fit: 56 })); text.position.set(-254, 130);
    c.addChild(head, text);
    this.root.addChild(c);
    return c;
  }

  /** Дверца закрывается, записка холодильника. */
  private async closed(): Promise<void> {
    const { door } = this;
    door.say('lost', true);
    sfx.play('close');
    const veil = new Graphics().rect(-600, -300, 2800, 1500).fill(0x12233f); veil.alpha = 0;
    this.root.addChild(veil);
    await tween(700, (k) => { veil.alpha = 0.72 * k; });
    const note = new Container(); note.position.set(800, 190); note.rotation = -0.03;
    const paper = ui('note'); paper.scale.set(paper.scale.x * 2, paper.scale.y * 1.25);
    note.addChild(paper, sprite(textTexture(T.notes.lost[0]!, { size: 46, color: '#3a2b52', font: 'Caveat', wrap: 400, fit: 140 })));
    this.root.addChild(note);
    await tween(320, (k) => { note.scale.set(k); }, ease.back);
  }
}
