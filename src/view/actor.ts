// Живой персонаж: слои из атласа дышат, качаются, смотрят и моргают.
import { Container, Graphics, type Sprite, type Texture } from 'pixi.js';
import type { KindCode } from '../core/types.ts';
import { atlasOf, castInfo, hasPiece, nightTexture, put, type EyeInfo, type LayerInfo } from './assets.ts';
import { Spring, clock, rand } from './juice.ts';
import type { Point } from './input.ts';

const TAU = Math.PI * 2;
const PERIOD = 2.5;

interface Eye { info: EyeInfo; pupil: Sprite | null; lid: Graphics }
interface Node { info: LayerInfo; node: Container; eyes: Eye[]; index: number; dark: { s: Sprite; day: Texture; key: string }[] }

export class Actor extends Container {
  readonly key: string;
  readonly code: string;
  readonly form: number;
  readonly atlas: string;
  readonly box: [number, number, number, number];
  /** Низ рисунка: на нем дело стоит. */
  readonly feet: number;
  /** Сжатие по высоте от ног. */
  readonly squash = new Spring(1, 4.2, 0.16);
  readonly lean = new Spring(0, 2.5, 0.25);
  /** Дрожь, пиксели: у чудовищ и у силы от 16. */
  tremble = 0;
  /** Куда смотреть, в координатах родителя персонажа; null – прямо. */
  gaze: Point | null = null;
  /** До какого момента смотрит в пол. */
  ashamed = 0;
  /** Сцены могут закрыть глаза насовсем. */
  sleeping = false;
  readonly rig = new Container();
  readonly nodes: Node[] = [];
  private readonly gx = new Spring(0, 2.6, 0.75);
  private readonly gy = new Spring(0, 2.6, 0.75);
  private readonly phase: number;
  private blinkAt = 0;
  private blinkEnd = 0;
  private night = false;
  private readonly eyeCenter: Point = { x: 0, y: 0 };

  constructor(code: KindCode, form: number | 'tea', seed = Math.random() * 1000, skip: (id: string) => boolean = () => false) {
    super();
    this.code = code;
    this.key = `${code}-${form}`;
    this.form = form === 'tea' ? 2 : form;
    this.atlas = atlasOf(this.key);
    const info = castInfo(this.key);
    this.box = info.box;
    this.feet = info.box[1] + info.box[3];
    this.phase = (seed * 0.618) % 1;
    this.tremble = this.form === 3 ? 1 : 0;
    this.addChild(this.rig);
    this.rig.pivot.set(0, this.feet);
    this.rig.position.set(0, this.feet);
    let count = 0;
    info.layers.forEach((l, index) => {
      if (skip(l.id)) return;
      const node = new Container();
      node.label = l.id;
      const n: Node = { info: l, node, eyes: [], index, dark: [] };
      const add = (part: string, darkens: boolean): Sprite | null => {
        const key = `${this.key}/${l.id}${part}`;
        if (!hasPiece(this.atlas, key)) return null;
        const s = put(this.atlas, key);
        if (darkens) n.dark.push({ s, day: s.texture, key });
        node.addChild(s);
        return s;
      };
      if (l.eyes) {
        add('/w', false);
        l.eyes.forEach((e, i) => {
          const pupil = add(`/p${i}`, false);
          const lid = new Graphics().circle(e.x, e.y, e.r + 1).fill(e.lid)
            .arc(e.x, e.y - e.r * 0.25, e.r * 0.72, 0.5, Math.PI - 0.5).stroke({ color: e.line, width: Math.max(3, e.r * 0.2), cap: 'round' });
          lid.visible = false;
          node.addChild(lid);
          n.eyes.push({ info: e, pupil, lid });
          this.eyeCenter.x += e.x; this.eyeCenter.y += e.y; count++;
        });
        add('/t', false);
      } else add('', !l.glow);
      this.rig.addChild(node);
      this.nodes.push(n);
    });
    if (count) { this.eyeCenter.x /= count; this.eyeCenter.y /= count; }
    this.blinkAt = clock.now + rand(0.5, 5);
    this.pose();
  }

  /** Ночью все, кроме глаз и светящихся слоев, темно-синее. */
  setNight(on: boolean): void {
    if (on === this.night) return;
    this.night = on;
    for (const n of this.nodes) for (const d of n.dark) d.s.texture = on ? nightTexture(this.atlas, d.key) : d.day;
  }

  /** Толчок сжатия: 0,85 – прилипло, 0,7 – удар. */
  squish(to: number, back = 1): void { this.squash.x = to; this.squash.v = 0; this.squash.to = back; }

  blink(): void { this.blinkEnd = clock.now + 0.12; this.blinkAt = clock.now + rand(2, 6); }

  /** Преобразование тела: дыхание от ног. */
  private breathe(): { sx: number; sy: number; b: number } {
    const deep = this.form === 3 ? 1.5 : 1;
    const b = Math.sin(TAU * (clock.now / PERIOD + this.phase));
    return { sx: 1 - 0.014 * b * deep, sy: 1 + 0.024 * b * deep, b };
  }

  private pose(): void {
    const { sx, sy } = this.breathe();
    const t = clock.now / PERIOD + this.phase;
    const y0 = this.feet;
    let swings = 0;
    for (const n of this.nodes) {
      const { node, info } = n;
      if (info.move === 'body') {
        node.pivot.set(0, y0); node.position.set(0, y0); node.scale.set(sx, sy);
      } else if (info.move === 'swing') {
        const [px, py] = info.pivot ?? [0, 0];
        swings++;
        node.pivot.set(px, py);
        node.position.set(px * sx, y0 + (py - y0) * sy);
        node.rotation = 0.07 * Math.sin(TAU * t - 0.7 - swings * 0.55);
      } else if (info.move === 'fx') {
        const [px, py] = info.pivot ?? [0, 0];
        node.pivot.set(px, py);
        node.position.set(px + 2.5 * Math.sin(TAU * t * 0.61 + n.index), py + 4 * Math.sin(TAU * t * 0.83 + n.index * 2));
        node.rotation = 0.03 * Math.sin(TAU * t * 0.5 + n.index);
      }
    }
    for (const n of this.nodes) {
      if (n.info.move !== 'follow') continue;
      const to = this.nodes.find((x) => x.info.id === n.info.with);
      if (!to) continue;
      n.node.pivot.copyFrom(to.node.pivot); n.node.position.copyFrom(to.node.position);
      n.node.scale.copyFrom(to.node.scale); n.node.rotation = to.node.rotation;
    }
  }

  update(dt: number): void {
    this.pose();
    const q = this.squash.step(dt);
    this.rig.scale.set(1 / Math.sqrt(Math.max(0.2, q)), q);
    this.rig.rotation = this.lean.step(dt);
    const jitter = clock.still ? 0 : this.tremble;
    this.rig.position.x = jitter ? Math.sin(clock.now * 61 + this.phase * 9) * jitter : 0;

    if (clock.now < this.ashamed) { this.gx.to = 0.15; this.gy.to = 0.95; }
    else if (this.gaze) {
      const dx = this.gaze.x - this.eyeCenter.x, dy = this.gaze.y - this.eyeCenter.y;
      const d = Math.hypot(dx, dy);
      const k = d < 1 ? 0 : (d / (d + 60)) / d;
      this.gx.to = dx * k; this.gy.to = dy * k;
    } else { this.gx.to = 0; this.gy.to = 0; }
    const gx = this.gx.step(dt), gy = this.gy.step(dt);
    if (clock.now > this.blinkAt) this.blink();
    const shut = this.sleeping || clock.now < this.blinkEnd;
    for (const n of this.nodes) for (const e of n.eyes) {
      e.lid.visible = shut;
      if (e.pupil) e.pupil.position.set((gx - e.info.look[0]) * e.info.reach, (gy - e.info.look[1]) * e.info.reach);
    }
  }
}

/** Размытый силуэт: лежит в отдельном слое под всеми делами. */
export function shadowOf(key: string): Sprite {
  const atlas = atlasOf(key);
  const s = put(atlas, `${key}/shadow`);
  s.tint = 0x12233f;
  return s;
}
