import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';

// No Web Workers in Node: a stand-in food worker that knows no foods.
(globalThis as { Worker?: unknown }).Worker = class {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  postMessage(msg: { id: number; type: string }) {
    if (msg.type === 'search' || msg.type === 'get') queueMicrotask(() => this.onmessage?.({ data: { id: msg.id, foods: [] } }));
  }
};
(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/', documentElement: {} };
import { NUTRIENT_INDEX, NUTRIENTS } from './nutrients';

it('two runs at once (the idle one at start, the setting turned on) make one weekly step', async () => {
  const state = await import('../testing/state');
  const db = await import('../testing/db');
  const { runFollow } = await import('./follow');
  const per100g = NUTRIENTS.map(() => null as number | null);
  per100g[NUTRIENT_INDEX.kcal] = 100;
  state.foods.value = new Map([['slv:x', { ref: 'slv:x', sv: 'x', en: null, per100g }]]);
  const today = db.isoDate(new Date());
  await db.putEntries(
    Array.from({ length: 28 }, (_, i) => ({ id: `e${i}`, date: db.addDays(today, -1 - i), meal: 'lunch' as const, foodRef: 'slv:x', grams: 3200, createdAt: i })),
  );
  await db.putBodies([21, 14, 7, 0].map((d) => ({ date: db.addDays(today, -d), weightKg: 80, updatedAt: 1 })));
  const p = { ...state.settings.value.profile, kcal: 2280 };
  await state.updateSettings({ adaptive: true, adaptiveFollow: true, goal: 'maintain', profile: p });

  await Promise.all([runFollow(), runFollow()]);
  expect(state.settings.value.profile.kcal).toBe(2430);
});
