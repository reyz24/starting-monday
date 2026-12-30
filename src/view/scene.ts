// Общее для сцен и листов: свой слой, свои зоны нажатия, кнопки-магниты.
import { Container, type Sprite } from 'pixi.js';
import { sfx } from './audio.ts';
import { inRect, type Input, type Zone } from './input.ts';
import { ease, tween } from './juice.ts';
import { button, sprite } from './text.ts';

export const RED = '#FF4B4B', BLUE = '#2F8BFF', GREEN = '#35C46B', GREY = '#8fa3b5';

export interface Button { root: Container; zone: Zone; face: Sprite; enabled: boolean }

export class Scene {
  readonly root = new Container();
  readonly input: Input;
  private readonly zones = new Set<Zone>();
  dead = false;
  constructor(input: Input) { this.input = input; }

  zone(z: Zone): Zone { this.input.add(z); this.zones.add(z); return z; }
  unzone(z: Zone): void { this.input.remove(z); this.zones.delete(z); }

  /** Кнопка-магнит; место в координатах поля. */
  button(text: string, x: number, y: number, w: number, h: number, color: string, z: number, f: () => void, size = 24, parent: Container = this.root): Button {
    const root = new Container();
    const face = sprite(button(text, w, h, color, size));
    root.addChild(face);
    root.position.set(x, y);
    parent.addChild(root);
    const b: Button = {
      root, face, enabled: true,
      zone: this.zone({
        // Палец толще мыши: зона не меньше 44 точек даже в маленьком окне.
        z, hit: (px, py) => b.enabled && root.visible && inRect(x - Math.max(w, 70) / 2, y - Math.max(h, 70) / 2, Math.max(w, 70), Math.max(h, 70))(px, py), cursor: 'pointer',
        hover: (on) => { void tween(120, (k) => { if (!root.destroyed) root.scale.set(on ? 1 + 0.05 * k : 1.05 - 0.05 * k); }); },
        tap: () => {
          sfx.play('magnet');
          void tween(160, (k) => { if (!root.destroyed) root.scale.set(0.9 + 0.1 * k); }, ease.back);
          f();
        },
      }),
    };
    return b;
  }

  destroy(): void {
    this.dead = true;
    for (const z of this.zones) this.input.remove(z);
    this.zones.clear();
    this.root.destroy({ children: true });
  }
}
