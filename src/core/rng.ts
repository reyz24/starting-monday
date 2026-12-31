/** Случайность с зерном. У каждого назначения свой поток, поэтому действия игрока не сдвигают чужие броски. */
export type Rng = () => number;

const mix = (h: number, v: number): number => {
  h = Math.imul(h ^ v, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca77);
  return h ^ (h >>> 13);
};

/** Потоки: приход дел, полки, компот, темы месяцев, кто сильнее, пометки недели, что накопилось за лето. Украшения экран берет из своего потока. */
export const STREAM = { arrivals: 1, shop: 2, kompot: 3, themes: 4, decor: 5, bots: 6, strong: 7, marks: 8, summer: 9 } as const;

export function stream(seed: number, kind: number, a = 0, b = 0): Rng {
  let s = mix(mix(mix(mix(0x5bd1e995, seed | 0), kind), a), b) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
