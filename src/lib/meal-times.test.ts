import { describe, expect, it } from 'vitest';
import type { Entry, Meal } from './db';
import { clockText, mealTimes } from './meal-times';
import { usualTimes } from './usual-find';

let n = 0;
const e = (date: string, meal: Meal, at: string): Entry => ({ id: `${n++}`, date, meal, foodRef: 'x', grams: 1, createdAt: new Date(at.length > 5 ? at : `${date}T${at}`).getTime() });
const D = '2026-10-12';

describe('when meals were eaten (M89)', () => {
  it('the first food logged that day', () => {
    expect(mealTimes(D, [e(D, 'lunch', '12:20'), e(D, 'lunch', '12:05'), e(D, 'breakfast', '07:30')])).toEqual({ breakfast: 450, lunch: 725 });
    expect(clockText(450)).toBe('07:30');
    expect(clockText(0)).toBe('00:00');
  });
  it('says nothing of meals written down afterwards', () => {
    // The next day; and three meals at once in the evening.
    expect(mealTimes(D, [e(D, 'dinner', '2026-10-13T08:00')])).toEqual({});
    expect(mealTimes(D, [e(D, 'breakfast', '21:00'), e(D, 'lunch', '21:03'), e(D, 'dinner', '21:20'), e(D, 'snack', '15:00')])).toEqual({ snack: 900, dinner: 1280 });
  });
  it('the usual time is the middle one, to the quarter, of at least four days', () => {
    const days = ['2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09'];
    const times = ['18:20', '18:34', '18:41', '21:50'];
    const list = days.map((d, i) => e(d, 'dinner', times[i]));
    expect(usualTimes(D, list)).toEqual({ dinner: 18 * 60 + 45 });
    expect(usualTimes(D, list.slice(1))).toEqual({});
    expect(usualTimes(D, [...list.slice(1), e(D, 'dinner', '18:30')])).toEqual({}); // today doesn't count
  });
});
