import { describe, expect, it } from 'vitest';
import { shown, toPer100g } from './per-portion';

describe('nutrition per portion (M55)', () => {
  const keys = ['kcal', 'protein', 'salt'];
  it('stores typed values per 100 g, each from what it was typed for', () => {
    expect(toPer100g(keys, { kcal: { v: 90, g: 30 }, protein: { v: 4.5, g: 30 }, salt: { v: 0, g: 30 } })).toEqual([300, 15, 0]);
    expect(toPer100g(keys, { kcal: { v: 386, g: 100 }, protein: { v: 3, g: 30 } })).toEqual([386, 10, null]);
  });
  it('keeps what was not touched exactly, and lets a value be emptied', () => {
    expect(toPer100g(keys, { protein: { v: 6, g: 30 } }, [333.33333, 1, 0.123456789])).toEqual([333.33333, 20, 0.123456789]);
    expect(toPer100g(keys, { salt: { v: null, g: 45 } }, [1, 2, 3])).toEqual([1, 2, null]);
  });
  it('a value typed per portion comes back as typed when the food is opened again', () => {
    for (const g of [7, 30, 33, 45, 125, 333])
      for (const v of [100, 90, 4.5, 0.3, 12.7, 251, 1234, 0.05]) {
        const [per100] = toPer100g(['kcal'], { kcal: { v, g } });
        expect(shown(per100!, 100, g), `${v} per ${g} g`).toBe(v);
      }
    expect(shown(0.123456789, 100, 100)).toBe(0.123456789);
  });
});
