import { describe, expect, it } from 'vitest';
import snapshot from './half.json' with { type: 'json' };
import { half } from './half.ts';

describe('первые 12 недель', () => {
  const now = half();
  it('дела 200 зерен те же, что до этапа 12', () => {
    expect(now.arrivals).toEqual(snapshot.arrivals);
    expect(now.calm).toEqual(snapshot.calm);
  });
  it('товары магазинов 1–11-й недель те же', () => { expect(now.shops).toEqual(snapshot.shops); });
  it('простые боты играют до отпуска событие в событие и доходят те же', () => { expect(now.runs).toEqual(snapshot.runs); });
});
