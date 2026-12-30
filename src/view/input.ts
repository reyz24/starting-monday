// Мышь и палец. Один активный указатель, зоны в координатах поля 1600×900.
// Зоны проверяются по своей геометрии, а не по картинке: щелчок не зависит от того, успел ли кадр нарисоваться.
import type { Stage } from './app.ts';

export interface Point { x: number; y: number }

export interface Drag {
  start(at: Point): void;
  move(at: Point): void;
  drop(at: Point): void;
  /** Перенос оборвался: окно потеряло фокус, жест отменен системой, кнопку отпустили неизвестно где. */
  cancel(): void;
}

export interface Zone {
  /** Чем больше, тем выше лежит. */
  z: number;
  hit(x: number, y: number): boolean;
  cursor?: string;
  tap?(at: Point): void;
  /** Срабатывает сразу при нажатии и повторяется при удержании каждые holdMs. */
  press?(at: Point): void;
  holdMs?: number;
  /** Долгое нажатие пальцем: вместо щелчка. */
  long?(at: Point): void;
  drag?: Drag;
  hover?(on: boolean): void;
}

export const inRect = (x: number, y: number, w: number, h: number) => (px: number, py: number): boolean =>
  px >= x && px <= x + w && py >= y && py <= y + h;

const THRESHOLD = { mouse: 6, touch: 10 };

export class Input {
  readonly pointer: Point = { x: 800, y: 450 };
  /** Был ли хоть один щелчок: до него звук молчит. */
  touched = false;
  onFirst: (() => void) | null = null;
  /** Перехватывает любое нажатие, например чтобы ускорить ночь. */
  intercept: ((at: Point) => boolean) | null = null;
  /** Узнает о каждом нажатии, куда бы оно ни пришлось. */
  onDown: (() => void) | null = null;
  private zones = new Set<Zone>();
  private active: { id: number; zone: Zone | null; from: Point; client: Point; dragging: boolean; limit: number; timer: number; long: number; longed: boolean } | null = null;
  private hovered: Zone | null = null;
  private readonly stage: Stage;

  constructor(stage: Stage) {
    this.stage = stage;
    const c = stage.app.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => { if (this.active?.id === e.pointerId) this.cancel(); });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancel(); });
  }

  add(zone: Zone): () => void {
    this.zones.add(zone);
    return () => this.remove(zone);
  }

  remove(zone: Zone): void {
    this.zones.delete(zone);
    if (this.hovered === zone) this.hovered = null;
    if (this.active?.zone === zone && !this.active.dragging) this.active.zone = null;
  }

  /** Зона, на которой держат палец или кнопку. */
  get pressed(): Zone | null { return this.active?.zone ?? null; }
  get dragging(): boolean { return !!this.active?.dragging; }

  cancel(): void {
    const a = this.active;
    if (!a) return;
    this.active = null;
    clearInterval(a.timer); clearTimeout(a.long);
    if (a.dragging) a.zone?.drag?.cancel();
  }

  private point(e: PointerEvent): Point {
    const r = this.stage.app.canvas.getBoundingClientRect();
    const v = this.stage.view;
    return { x: (e.clientX - r.left) / v.scale + v.x, y: (e.clientY - r.top) / v.scale + v.y };
  }

  private find(p: Point): Zone | null {
    let best: Zone | null = null;
    for (const z of this.zones) if ((!best || z.z >= best.z) && z.hit(p.x, p.y)) best = z;
    return best;
  }

  private down(e: PointerEvent): void {
    if (this.active || e.button > 0) return;
    const p = this.point(e);
    Object.assign(this.pointer, p);
    if (!this.touched) { this.touched = true; this.onFirst?.(); }
    this.onDown?.();
    if (this.intercept?.(p)) return;
    try { this.stage.app.canvas.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ }
    const zone = this.find(p);
    const a = {
      id: e.pointerId, zone, from: p, client: { x: e.clientX, y: e.clientY }, dragging: false,
      limit: e.pointerType === 'mouse' ? THRESHOLD.mouse : THRESHOLD.touch, timer: 0, long: 0, longed: false,
    };
    this.active = a;
    if (zone?.long && e.pointerType !== 'mouse') a.long = window.setTimeout(() => { if (this.active === a && a.zone && !a.dragging) { a.longed = true; a.zone.long?.(this.pointer); } }, 450);
    if (zone?.press) {
      if (zone.holdMs) a.timer = window.setInterval(() => { if (this.active === a && a.zone) a.zone.press?.(this.pointer); }, zone.holdMs);
      zone.press(p);
    }
  }

  private move(e: PointerEvent): void {
    const a = this.active;
    if (a && a.id !== e.pointerId) return;
    const p = this.point(e);
    Object.assign(this.pointer, p);
    if (!a) return this.hover(this.find(p));
    // Кнопку отпустили там, где браузер нам об этом не сказал.
    if (e.pointerType === 'mouse' && e.buttons === 0) return this.cancel();
    if (!a.zone?.drag) return;
    if (!a.dragging && Math.hypot(e.clientX - a.client.x, e.clientY - a.client.y) >= a.limit) {
      a.dragging = true;
      a.zone.drag.start(a.from);
    }
    if (a.dragging) a.zone.drag.move(p);
  }

  private up(e: PointerEvent): void {
    const a = this.active;
    if (!a || a.id !== e.pointerId) return;
    const p = this.point(e);
    Object.assign(this.pointer, p);
    this.active = null;
    clearInterval(a.timer); clearTimeout(a.long);
    if (a.dragging) a.zone!.drag!.drop(p);
    else if (!a.longed && a.zone?.tap && a.zone.hit(p.x, p.y)) a.zone.tap(p);
    this.hover(e.pointerType === 'mouse' ? this.find(p) : null);
  }

  private hover(zone: Zone | null): void {
    if (zone === this.hovered) return;
    this.hovered?.hover?.(false);
    this.hovered = zone;
    zone?.hover?.(true);
    this.stage.app.canvas.style.cursor = zone?.cursor ?? (zone?.tap || zone?.press || zone?.drag ? 'pointer' : 'default');
  }
}
