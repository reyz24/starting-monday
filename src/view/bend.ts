// Изгиб персонажа дугой от ног. Та же формула стоит в шейдере пластика.
export interface Bent { x: number; y: number; angle: number }

/** x, y – точка персонажа, feet – низ, height – рост, bend – угол макушки в радианах. */
export function bendPoint(x: number, y: number, feet: number, height: number, bend: number): Bent {
  const up = feet - y;
  if (up <= 0 || Math.abs(bend) < 1e-4) return { x, y, angle: 0 };
  const k = bend / height;
  const a = k * up;
  return { x: (1 - Math.cos(a)) / k + x * Math.cos(a), y: feet - Math.sin(a) / k + x * Math.sin(a), angle: a };
}
