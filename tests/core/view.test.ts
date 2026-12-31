import { describe, expect, it } from 'vitest';
import { bendPoint } from '../../src/view/bend.ts';
import { CAL, columns, futureSlots, growOf, todaySlots, type Body } from '../../src/view/layout.ts';

describe('изгиб', () => {
  it('лапы не сдвигаются, голова отстает, длина дуги сохраняется', () => {
    for (const bend of [-0.7, -0.2, 0.3, 0.75]) {
      expect(bendPoint(40, 110, 110, 220, bend)).toEqual({ x: 40, y: 110, angle: 0 });
      expect(bendPoint(-30, 118, 110, 220, bend)).toEqual({ x: -30, y: 118, angle: 0 });
      const top = bendPoint(0, -110, 110, 220, bend);
      expect(Math.sign(top.x)).toBe(Math.sign(bend));
      expect(top.angle).toBeCloseTo(bend, 6);
      let length = 0;
      for (let y = 110; y > -110; y -= 1) { const a = bendPoint(0, y, 110, 220, bend), b = bendPoint(0, y - 1, 110, 220, bend); length += Math.hypot(a.x - b.x, a.y - b.y); }
      expect(length).toBeCloseTo(220, 1);
    }
  });
});

describe('раскладка', () => {
  const body = (i: number): Body => [{ w: 160, h: 200, form: 1, grow: 1.04 }, { w: 260, h: 240, form: 2, grow: 1.06 }, { w: 420, h: 288, form: 3, grow: 1.12 }][i % 3]!;
  it('колонки всегда занимают весь календарь', () => {
    for (let d = 0; d < 7; d++) {
      const c = columns(d);
      expect(c.reduce((s, r) => s + r.w, 0)).toBe(CAL.w);
      expect(c.slice(0, d).every((r) => r.w === 64)).toBe(true);
    }
    expect(columns(3).map((r) => r.w)).toEqual([64, 64, 64, 682, 190, 190, 230]);
  });
  it('от 1 до 8 дел помещаются в сегодняшнюю клетку любого дня', () => {
    for (let d = 0; d < 6; d++) for (let n = 1; n <= 8; n++) {
      const col = columns(d)[d]!, bodies = Array.from({ length: n }, (_, i) => body(i));
      const slots = todaySlots(col, bodies);
      expect(slots).toHaveLength(n);
      slots.forEach((s, i) => {
        const half = (bodies[i]!.w * s.k) / 2;
        expect(s.x - half).toBeGreaterThanOrEqual(col.x - 1);
        expect(s.x + half).toBeLessThanOrEqual(col.x + col.w + 1);
        expect(s.feet - bodies[i]!.h * s.k).toBeGreaterThanOrEqual(CAL.y + CAL.head - 1);
        expect(s.feet).toBeLessThanOrEqual(CAL.bottom);
      });
    }
  });
  it('12 дел помещаются в воскресенье, 5 – в будень, и под листком «Завтра придут» тоже', () => {
    for (const [d, n] of [[6, 12], [6, 7], [6, 3], [3, 5], [3, 4], [3, 1]] as const) for (const slip of [false, true]) {
      const col = columns(1)[d]!, bodies = Array.from({ length: n }, (_, i) => body(i));
      futureSlots(col, bodies, d === 6, d === 6, slip).forEach((s, i) => {
        expect(s.feet - bodies[i]!.h * s.k).toBeGreaterThanOrEqual(slip ? 322 : CAL.y + CAL.head);
        expect(s.feet).toBeLessThanOrEqual(CAL.bottom);
      });
    }
  });
  it('рост внутри формы: 2 % за единицу, не больше 12 %, у двух форм от 8 еще 15 %', () => {
    expect([growOf(3, 1), growOf(3, 3), growOf(3, 4), growOf(3, 7)].map((x) => +x.toFixed(2))).toEqual([1, 1.04, 1, 1.06]);
    expect(+growOf(3, 30).toFixed(2)).toBe(1.12);
    expect(+growOf(2, 8).toFixed(2)).toBe(1.15);
  });
});
