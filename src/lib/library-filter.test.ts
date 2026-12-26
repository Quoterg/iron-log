import { describe, expect, it } from 'vitest';
import { matches } from './library-filter';

describe('library filter (M61)', () => {
  it('finds names by any words, whatever the case, order and accents', () => {
    expect(matches('Mammas köttbullar', 'KOTT')).toBe(true);
    expect(matches('Mammas köttbullar', 'bullar mam')).toBe(true);
    expect(matches('Mammas köttbullar', 'mammas soppa')).toBe(false);
    expect(matches('Kvarg 0,2 %', ' kvarg ')).toBe(true);
    expect(matches('Kvarg', '')).toBe(true);
  });
});
