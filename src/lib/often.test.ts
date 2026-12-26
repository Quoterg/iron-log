import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Entry, Meal } from './db';
import { oftenAt, STARTERS } from './often';

let id = 0;
const e = (date: string, meal: Meal, foodRef: string, grams = 100, extra: Partial<Entry> = {}): Entry => ({ id: `e${id++}`, date, meal, foodRef, grams, createdAt: id, ...extra });
const none = () => false;

describe('oftenAt (M75)', () => {
  // 2026-12-16 is a Wednesday.
  it('lists what this meal usually has, not other meals, today or one-offs', () => {
    const list = [
      e('2026-12-14', 'dinner', 'a'), e('2026-12-15', 'dinner', 'a'),
      e('2026-12-15', 'dinner', 'once'),
      e('2026-12-14', 'breakfast', 'b'), e('2026-12-15', 'breakfast', 'b'),
      e('2026-12-16', 'dinner', 'c'), e('2026-12-15', 'dinner', 'c'), // today doesn't count: one day
    ];
    expect(oftenAt(list, 'dinner', '2026-12-16', none).map((x) => x.ref)).toEqual(['a']);
  });

  it('weighs recent days and the same kind of day more; twice in one day is one day', () => {
    const weekend = ['2026-12-05', '2026-12-06', '2026-12-12', '2026-12-13'].map((d) => e(d, 'dinner', 'pizza'));
    const weekdays = ['2026-12-07', '2026-12-08', '2026-12-14', '2026-12-15'].map((d) => e(d, 'dinner', 'pasta'));
    expect(oftenAt([...weekend, ...weekdays], 'dinner', '2026-12-16', none)[0].ref).toBe('pasta');
    expect(oftenAt([...weekend, ...weekdays], 'dinner', '2026-12-19', none)[0].ref).toBe('pizza'); // a Saturday
    expect(oftenAt([e('2026-12-15', 'dinner', 'x'), e('2026-12-15', 'dinner', 'x')], 'dinner', '2026-12-16', none)).toEqual([]);
  });

  it('gives the amount usual for that meal, and leaves out what it is told to', () => {
    const list = [
      e('2026-12-11', 'breakfast', 'milk', 206, { unit: 'dl', qty: 2 }), e('2026-12-14', 'breakfast', 'milk', 206, { unit: 'dl', qty: 2 }),
      e('2026-12-15', 'breakfast', 'milk', 50), e('2026-12-14', 'dinner', 'milk', 500), e('2026-12-15', 'dinner', 'milk', 500),
    ];
    expect(oftenAt(list, 'breakfast', '2026-12-16', none)).toEqual([{ ref: 'milk', amount: { grams: 206, unit: 'dl', qty: 2 } }]);
    expect(oftenAt(list, 'breakfast', '2026-12-16', (r) => r === 'milk')).toEqual([]);
  });

  it('the starter foods exist and are everyday foods', () => {
    const f = readdirSync('public/data').find((x) => x.startsWith('foods.'))!;
    const popular = new Set((JSON.parse(readFileSync(`public/data/${f}`, 'utf8')) as { popular: string[] }).popular);
    for (const refs of Object.values(STARTERS)) for (const r of refs) expect(popular.has(r), r).toBe(true);
  });
});
