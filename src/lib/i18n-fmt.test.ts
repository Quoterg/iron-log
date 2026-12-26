import { afterAll, describe, expect, it } from 'vitest';
import { fmt, lang } from './i18n';

describe('number formatting (M79)', () => {
  afterAll(() => void (lang.value = 'sv'));
  for (const [l, locale] of [['sv', 'sv-SE'], ['en', 'en-GB']] as const)
    it(`writes numbers as the browser does for ${locale}`, () => {
      lang.value = l;
      const nums = [0, 0.4, 0.5, 0.05, 1.005, 2.675, 999.5, 999.95, 1000, 1486, 12345.678, 1234567.891, 1e-7, 1.45, 8.345];
      let x = 7;
      for (let i = 0; i < 4000; i++) {
        x = (x * 48271) % 2147483647; // the same numbers every run
        nums.push(x / 10 ** (3 + (i % 8)));
      }
      for (const digits of [0, 1, 2, 3]) {
        const f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits });
        for (const n of nums) {
          expect(fmt(n, digits), `${n} ${digits}`).toBe(f.format(n));
          // Below half a step: "0", not Intl's "−0".
          if (f.format(n) !== '0') expect(fmt(-n, digits), `-${n} ${digits}`).toBe(f.format(-n));
        }
      }
      expect(fmt(-0.2)).toBe('0');
    });
});
