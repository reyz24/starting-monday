// Конфетти, осколки, купоны, пар: спрайты с простой физикой.
import { Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import { clock, rand } from './juice.ts';

interface Bit { s: Sprite; vx: number; vy: number; g: number; spin: number; flip: number; life: number; age: number; size: number; drag: number }
export interface Emit { x: number; y: number; vx: number; vy: number; g?: number; spin?: number; life?: number; size?: number; tint?: number | string; drag?: number; flip?: number }

const shapes = {} as { flake: Texture; shard: Texture; dot: Texture };
export function makeShapes(r: Renderer): void {
  const bake = (g: Graphics): Texture => r.generateTexture({ target: g, resolution: 2 });
  shapes.flake = bake(new Graphics().roundRect(0, 0, 14, 9, 2).fill(0xffffff));
  shapes.shard = bake(new Graphics().poly([0, 0, 16, 4, 6, 14]).fill(0xffffff));
  shapes.dot = bake(new Graphics().circle(6, 6, 6).fill(0xffffff));
}

export class Particles extends Container {
  private bits: Bit[] = [];

  add(texture: Texture, e: Emit): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.position.set(e.x, e.y);
    s.rotation = rand(0, 6.28);
    if (e.tint !== undefined) s.tint = e.tint;
    this.addChild(s);
    this.bits.push({ s, vx: e.vx, vy: e.vy, g: e.g ?? 1500, spin: e.spin ?? rand(-9, 9), flip: e.flip ?? rand(5, 14), life: e.life ?? 1, age: 0, size: e.size ?? 1, drag: e.drag ?? 1.2 });
    s.scale.set(e.size ?? 1);
    return s;
  }

  burst(kind: keyof typeof shapes, n: number, x: number, y: number, colors: readonly (number | string)[], power = 520, spread = 0): void {
    const count = Math.ceil(clock.still ? n / 3 : n);
    for (let i = 0; i < count; i++) {
      const a = rand(-Math.PI, 0), v = rand(0.35, 1) * power;
      this.add(shapes[kind], {
        x: x + rand(-spread, spread), y: y + rand(-spread, spread) * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 1.15,
        life: rand(0.6, 1.2), size: rand(0.7, 1.4), tint: colors[i % colors.length]!, flip: kind === 'shard' ? 0 : rand(5, 14),
      });
    }
  }

  update(dt: number): void {
    this.bits = this.bits.filter((b) => {
      b.age += dt;
      if (b.age >= b.life) { b.s.destroy(); return false; }
      const drag = Math.exp(-b.drag * dt);
      b.vx *= drag; b.vy = b.vy * drag + b.g * dt;
      b.s.x += b.vx * dt; b.s.y += b.vy * dt;
      b.s.rotation += b.spin * dt;
      const fade = Math.min(1, (b.life - b.age) / 0.3);
      b.s.alpha = fade;
      b.s.scale.set(b.size, b.size * (b.flip ? Math.cos(b.age * b.flip) : 1));
      return true;
    });
  }
  get count(): number { return this.bits.length; }
}
