import { describe, expect, it } from 'vitest';
import { lang } from './i18n';
import { leftText } from './totals';

// fmt groups thousands with a no-break space in Swedish.
const said = (eaten: number, goal: number, past?: boolean) => leftText(eaten, goal, past).join(' ').replace(/\s/g, ' ');

describe('what is left of the day (M63, M89)', () => {
  it('says what is left, rounded, in plain words', () => {
    lang.value = 'sv';
    expect(said(582, 2200)).toBe('1 618 kcal kvar av 2 200');
    expect(said(2200, 2200)).toBe('0 kcal kvar av 2 200');
    expect(said(1588, 2200, true)).toBe('612 kcal under målet på 2 200');
    expect(said(2250, 2200, true)).toBe('50 kcal över målet på 2 200');
  });

  it('says how far over the target, without a minus sign', () => {
    expect(said(2320, 2200)).toBe('120 kcal över målet på 2 200');
  });

  it('a fraction over still reads as nothing left; eaten and left add up to the target', () => {
    expect(said(2200.4, 2200)).toBe('0 kcal kvar av 2 200');
    expect(said(78.5, 2000)).toBe('1 921 kcal kvar av 2 000'); // 79 eaten
  });
});
