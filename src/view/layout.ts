// Где что стоит: колонки календаря и места дел в клетке. Чистая геометрия, без картинок.
export const CAL = { x: 66, y: 200, w: 1484, h: 506, head: 50, bottom: 698 };

export interface Rect { x: number; y: number; w: number; h: number }
/** Место дела: x – середина, feet – где стоит, k – масштаб рисунка. */
/** room – сколько места по ширине у цифры. */
export interface Slot { x: number; feet: number; k: number; room: number }
/** Рисунок: ширина и высота в единицах SVG, форма, поправка роста внутри формы. */
export interface Body { w: number; h: number; form: number; grow: number }

/** Прошедший день 64, будущий 190, воскресенье 230, сегодня – остаток. */
export function columns(today: number): Rect[] {
  const w: number[] = [0, 1, 2, 3, 4, 5, 6].map((d) => (d < today ? 64 : d === 6 ? 230 : 190));
  if (today < 6) w[today] = CAL.w - w.reduce((sum, v, d) => sum + (d === today ? 0 : v), 0);
  else w[6] = CAL.w - 6 * 64;
  let x = CAL.x;
  return w.map((v) => { const r = { x, y: CAL.y, w: v, h: CAL.h }; x += v; return r; });
}

const TODAY_SCALE = 1.28;
const SMALL = [0, 0.72, 0.66, 0.58];

/** Сегодня: один или несколько рядов, масштаб самый крупный из тех, что влезают. */
export function todaySlots(col: Rect, bodies: Body[]): Slot[] {
  const n = bodies.length;
  const H = CAL.bottom - CAL.y - CAL.head;
  let best: { k: number; rows: Body[][]; score: number } | null = null;
  for (let r = 1; r <= Math.min(n, 4); r++) {
    const rows: Body[][] = [];
    for (let i = 0, at = 0; i < r; i++) { const c = Math.ceil((n - at) / (r - i)); rows.push(bodies.slice(at, at + c)); at += c; }
    let k = TODAY_SCALE;
    for (const row of rows) {
      const w = row.reduce((s, b) => s + b.w * b.grow + 14, 0);
      const h = Math.max(...row.map((b) => b.h * b.grow));
      k = Math.min(k, (col.w - 8) / w, (H / r - 16) / (h + 30));
    }
    // Один ряд приятнее, пока разница невелика.
    const score = k * (1 - 0.04 * r);
    if (!best || score > best.score) best = { k, rows, score };
  }
  if (!best) return [];
  const { k, rows } = best;
  const out: Slot[] = [];
  rows.forEach((row, i) => {
    const rowH = H / rows.length;
    const feet = CAL.y + CAL.head + rowH * (i + 1) - (rows.length === 1 ? 30 + 41 * k : 12 + 28 * k);
    const total = row.reduce((s, b) => s + b.w * b.grow * k, 0);
    const gap = (col.w - total) / (row.length + 1);
    let x = col.x + gap;
    for (const b of row) { const w = b.w * b.grow * k; out.push({ x: x + w / 2, feet, k: k * b.grow, room: Math.max(90, w + gap) }); x += w + gap; }
  });
  return out;
}

/** Будущий день или воскресенье: столбиком; в воскресенье с четвертого дела – рядами, с седьмого внахлест. */
export function futureSlots(col: Rect, bodies: Body[], sunday: boolean, tape: boolean, slip = false): Slot[] {
  // Сверху может висеть листок «Завтра придут».
  const top = slip ? 330 : 262;
  const n = bodies.length;
  const last = sunday && tape ? 640 : 676;
  const cols = !sunday || n <= 3 ? 1 : n <= 6 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const step = rows === 1 ? 0 : Math.min(180, (last - top) / rows);
  const cw = col.w / cols;
  return bodies.map((b, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const cx = col.x + col.w / 2 + ((i % cols) - (inRow - 1) / 2) * cw * 0.96;
    const room = rows === 1 ? 250 : step - 4;
    const k = Math.min(SMALL[b.form]! * b.grow, room / b.h, (cw * (cols === 1 ? 1.24 : 1.3)) / b.w);
    const feet = rows === 1 ? Math.min(last, 570 + (b.h * k) / 4) : last - (rows - 1 - row) * step;
    return { x: cx, feet, k, room: cols === 1 ? 170 : cw * 0.94 };
  });
}

/** Рост внутри формы: 2 % за единицу силы, не больше 12 %; у дел с двумя формами от 8 – еще 15 %. */
export function growOf(forms: number, power: number): number {
  const start = power >= 8 ? 8 : power >= 4 ? 4 : 1;
  return 1 + Math.min(0.12, 0.02 * (power - start)) + (power >= 8 && forms === 2 ? 0.15 : 0);
}
