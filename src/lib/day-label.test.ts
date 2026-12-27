import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { dayLabel } from './day-label';
import { lang } from './i18n';

beforeEach(() => {
  lang.value = 'sv'; // CI's Node (22) has a navigator, in English; Node 20 has none
  vi.useFakeTimers({ now: new Date(2027, 0, 3, 12) });
});
afterEach(() => void vi.useRealTimers());

test('near days by word, others by date', () => {
  expect(['2027-01-03', '2027-01-02', '2027-01-04'].map(dayLabel)).toEqual(['Idag', 'Igår', 'Imorgon']);
  expect(dayLabel('2026-12-05')).toMatch(/^lör 5 dec\.?$/); // last year, but no doubt which December
});

test('a day long ago says which year', () => {
  expect(dayLabel('2025-12-05')).toMatch(/^fre 5 dec\.? 2025$/);
  expect(dayLabel('2026-01-03')).toMatch(/2026$/);
});
