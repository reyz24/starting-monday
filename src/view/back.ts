// Отпуск посередине захода: открытку сдувает, под ней – понедельник.
import { Container, Graphics } from 'pixi.js';
import { VACATION_PAY } from '../core/content.ts';
import { L, fill } from '../i18n/index.ts';
import { ui } from './assets.ts';
import { sfx } from './audio.ts';
import { ease, onFrame, shake, tween, wait } from './juice.ts';
import { pill } from './marks.ts';
import { letters } from './night.ts';
import { CardScene } from './postcard.ts';
import { RED } from './scene.ts';
import { label } from './text.ts';

export class BackScene extends CardScene {
  /** covered – под темнотой ничего не видно, blown – открытку сдуло вместе с Дедлайном: в эти минуты меняются темы в памяти. */
  async play(covered: () => void, blown: () => void): Promise<void> {
    const { door } = this;
    door.root.parent!.addChild(this.root);
    const card = await this.vacation(covered);
    await wait(2000);

    // Лист отрывного календаря лежал под открыткой.
    const v = door.stage.view, page = new Container();
    page.addChild(new Graphics().rect(v.x, v.y, v.w, v.h).fill(0xfffbf0).rect(v.x, v.y, v.w, 250 - v.y).fill(0xff4b4b));
    // Двенадцать колец, на широком экране больше; у самого края кольца нет.
    for (let x = 143 - Math.floor((83 - v.x) / 120) * 120; x < v.x + v.w - 60; x += 120) { const r = ui('ring'); r.position.set(x, 42); r.scale.set(r.scale.x * 2.5); page.addChild(r); }
    this.root.addChildAt(page, this.root.getChildIndex(card));
    sfx.play('leave');
    await tween(620, (k) => { card.x = (v.w + 300) * k; card.y = -130 * k; card.rotation = 0.32 * k; }, ease.in);
    card.destroy({ children: true });
    blown();

    // Каждая буква шлепается и трясет лист.
    const word = L.fall.monday.toUpperCase(), gap = 110;
    [...word].forEach((_, i) => { void wait(i * gap + 150).then(() => { if (!this.dead) shake(4); }); });
    await letters(word, page, 800, 421, Math.min(1390, word.length * 140), 130, gap);
    shake(10);
    const text = label(L.fall.mondayText, { size: 58, color: '#3a2b52', font: 'Caveat' }); text.position.set(800, 565);
    page.addChild(text);
    await tween(260, (k) => { text.alpha = k; });
    for (const [at, line] of [[550, L.fall.rested], [1050, fill(L.fall.pay, { n: VACATION_PAY })]] as const) {
      const p = pill(line, 'good'); p.position.set(at, 650); page.addChild(p);
      sfx.play(at < 800 ? 'gift' : 'coupon');
      await tween(240, (k) => { if (!p.destroyed) p.scale.set(1.28 * k); }, ease.back);
    }
    const b = this.button(L.fall.go, 800, 780, 380, 76, RED, 95, () => this.next(), 32, page);
    await tween(200, (k) => { if (!b.root.destroyed) b.root.scale.set(k); }, ease.back);
    door.playing = false;
    door.mark = 'back';
    await new Promise<void>((resolve) => { this.next = resolve; });
    door.playing = true;
  }
  private next: () => void = () => {};
  /** Магазин открывается под листом: лист бледнеет и пропускает его. */
  async leave(): Promise<void> {
    const off = onFrame(() => { if (!this.dead) this.root.parent!.addChild(this.root); });
    this.offs.push(off);
    await tween(320, (k) => { if (!this.dead) this.root.alpha = 1 - k; });
  }
}
