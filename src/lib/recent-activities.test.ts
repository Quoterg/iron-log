import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Activity } from './activity';
import { changedKcal, recentKinds } from './recent-activities';

const act = (id: string, date: string, type: string, minutes = 30, createdAt = 1): Activity => ({ id, date, type, minutes, kcal: 100, createdAt });

describe('recent activities (M60)', () => {
  const known = (t: string) => t !== 'gone';
  it('gives the latest of each kind, newest first, at most three', () => {
    const list = [act('a', '2026-11-01', 'walk', 20), act('b', '2026-11-05', 'run', 45), act('c', '2026-11-03', 'walk', 60), act('d', '2026-11-05', 'gone'), act('e', '2026-11-05', 'swim', 30, 2), act('f', '2026-10-01', 'yoga')];
    expect(recentKinds(list, known).map((a) => a.id)).toEqual(['e', 'b', 'c']);
    expect(recentKinds([], known)).toEqual([]);
  });
  it('recalculates only what changed', () => {
    const was = act('a', '2026-11-01', 'run', 30);
    expect(changedKcal(was, 'run', 9.8, 30, 90)).toBe(100);
    expect(changedKcal(was, 'run', 9.8, 60, 70)).toBe(616);
    expect(changedKcal(was, 'gone', undefined, 45)).toBe(150);
  });
});

describe('changing a logged activity (M60)', () => {
  it('keeps the id and day, stores the change and stamps it for sync', async () => {
    (globalThis as { Worker?: unknown }).Worker = class {
      postMessage() {}
    };
    (globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };
    const state = await import('../testing/state');
    const db = await import('../testing/db');
    const a = act('x', '2026-11-07', 'run');
    await db.putActivity(a);
    state.date.value = a.date;
    state.dayActivities.value = [a];
    const before = Date.now();
    await state.updateActivity({ ...a, minutes: 60, kcal: 616 });
    expect(state.burnedToday.value).toBe(616);
    expect(await db.activitiesFor(a.date)).toEqual([{ ...a, minutes: 60, kcal: 616 }]);
    const raw = await (await import('idb')).openDB('iron-log');
    expect((await raw.get('meta', 'activities:x')).mt).toBeGreaterThanOrEqual(before);
    expect((await db.recentActivities()).map((x) => x.id)).toEqual(['x']);
  });
});
