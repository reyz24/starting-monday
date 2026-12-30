// Время и движение: пружины, плавные переходы, остановка кадра, тряска, общая скорость.
import type { Container } from 'pixi.js';

export const clock = {
  /** Скорость времени: ее меняют тесты и ускорение ночи. */
  speed: 1,
  /** Во сколько раз игрок ускорил сцену. */
  boost: 1,
  /** Секунды игрового времени. */
  now: 0,
  /** Сколько кадров прошло. */
  frames: 0,
  /** Шаг кадра в секундах, уже со скоростью и замедлением. */
  dt: 0,
  /** «Меньше движения». */
  still: false,
  /** Все переходы заканчиваются сразу: догоняем состояние после сна вкладки. */
  rush: false,
};

let freezeLeft = 0;
let slowLeft = 0;
let slowRate = 1;
let shakeAmp = 0;

interface Tween { left: number; ms: number; step(k: number): void; done(): void; group: object | null }
const tweens = new Set<Tween>();

export const ease = {
  linear: (k: number): number => k,
  out: (k: number): number => 1 - (1 - k) ** 3,
  in: (k: number): number => k * k * k,
  inOut: (k: number): number => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
  /** С перелетом. */
  back: (k: number): number => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2,
};

/** Меняет что-то за ms миллисекунд игрового времени. */
export function tween(ms: number, step: (k: number) => void, f: (k: number) => number = ease.out, group: object | null = null): Promise<void> {
  return new Promise((done) => { tweens.add({ left: ms, ms, step: (k) => step(f(k)), done, group }); });
}
export const wait = (ms: number, group: object | null = null): Promise<void> => tween(ms, () => {}, ease.linear, group);
/** Снимает незаконченные переходы группы, не доигрывая. */
export function drop(group: object): void {
  for (const t of tweens) if (t.group === group) { tweens.delete(t); t.done(); }
}

export function freeze(ms: number): void { if (!clock.still) freezeLeft = Math.max(freezeLeft, ms); }
export function slow(rate: number, ms: number): void { if (!clock.still) { slowRate = rate; slowLeft = ms; } }

const updates = new Set<(dt: number) => void>();
export const onFrame = (f: (dt: number) => void): (() => void) => { updates.add(f); return () => { updates.delete(f); }; };

/** Один кадр; ms – сколько прошло на самом деле. */
export function tick(ms: number): void {
  const speed = clock.speed * clock.boost;
  let g = Math.min(ms, 100) * speed;
  if (freezeLeft > 0) { freezeLeft -= ms * speed; g *= 0.02; }
  if (slowLeft > 0) { slowLeft -= ms * speed; g *= slowRate; }
  clock.dt = g / 1000;
  clock.now += clock.dt;
  clock.frames++;
  for (const t of tweens) {
    t.left -= clock.rush ? Infinity : g;
    const k = t.left <= 0 ? 1 : 1 - t.left / t.ms;
    t.step(k);
    if (k === 1) { tweens.delete(t); t.done(); }
  }
  // Пружины считаем мелкими шагами, чтобы не разлетались на редких кадрах.
  for (const f of updates) f(clock.dt);
}
/** Сцену бросили: переходы забываем, продолжения не выполняются. */
export function forget(): void { tweens.clear(); freezeLeft = slowLeft = shakeAmp = 0; clock.boost = 1; }
/** Фоновое движение: пар, облака. Его не ждут. */
export const AMBIENT = {};
export const busy = (): number => { let n = 0; for (const t of tweens) if (t.group !== AMBIENT) n++; return n; };

/** Пружина: частота в герцах и доля затухания, 1 – без колебаний. */
export class Spring {
  x: number;
  v = 0;
  to: number;
  hz: number;
  damp: number;
  constructor(x = 0, hz = 3, damp = 0.5) { this.x = x; this.to = x; this.hz = hz; this.damp = damp; }
  step(dt: number): number {
    if (clock.rush) { this.x = this.to; this.v = 0; return this.x; }
    const w = this.hz * Math.PI * 2;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.v += (w * w * (this.to - this.x) - 2 * this.damp * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  set(x: number): void { this.x = x; this.to = x; this.v = 0; }
}

export function shake(amp: number): void { if (!clock.still) shakeAmp = Math.max(shakeAmp, amp); }
/** Применяет тряску к полю; зовется каждый кадр. */
export function applyShake(c: Container, x: number, y: number): void {
  shakeAmp *= Math.exp(-clock.dt * 9);
  if (shakeAmp < 0.2) shakeAmp = 0;
  c.position.set(x + (Math.random() - 0.5) * shakeAmp * 2, y + (Math.random() - 0.5) * shakeAmp * 2);
}
export const shaking = (): number => shakeAmp;

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
