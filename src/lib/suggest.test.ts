import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { NUTRIENT_INDEX, NUTRIENTS, type Food } from './nutrients';
import { gapFoods, suitable, swapFor, swapTargets, SWAPS, unusual, worth } from './suggest';
import type { Target } from './targets';

function food(ref: string, sv: string, values: Record<string, number>): Food {
  const v = NUTRIENTS.map(() => null as number | null);
  for (const [k, x] of Object.entries(values)) v[NUTRIENT_INDEX[k]] = x;
  return { ref, sv, en: null, per100g: v };
}
const targets: Record<string, Target> = {
  iron: { min: 15, max: null }, fibre: { min: 25, max: null }, folate: { min: 330, max: null },
  addedSugar: { min: null, max: 50 }, satFat: { min: null, max: 22 }, salt: { min: null, max: 6 },
};

describe('gap fixer', () => {
  const lentils = food('slv:1', 'Linser kokta', { kcal: 115, iron: 3.3 });
  const spinach = food('slv:2', 'Spenat', { kcal: 23, iron: 2.7 });
  const thyme = food('slv:3', 'Timjan torkad', { kcal: 276, iron: 124 });
  const oats = food('slv:4', 'Havregryn', { kcal: 375, iron: 4 });

  it("ranks the user's own foods first (if they help enough), then by what a portion gives", () => {
    const chickpeas = food('slv:5', 'Kikärtor kokta', { kcal: 120, iron: 2.9 });
    const out = gapFoods('iron', 6, [
      { food: lentils, portionG: 150, own: false },
      { food: chickpeas, portionG: 150, own: true },
      { food: oats, portionG: 40, own: true },
    ]);
    // Chickpeas (own, nearly as good as the lentils) first; oats (own, a quarter of the gap) rank by what they give.
    expect(out.map((f) => f.ref)).toEqual(['slv:5', 'slv:1', 'slv:4']);
    expect(out[0]).toMatchObject({ own: true, portionG: 150 });
    expect(out[2].covers).toBeCloseTo(1.6 / 6);
    const withSpinach = gapFoods('iron', 6, [{ food: oats, portionG: 40, own: true }, { food: spinach, portionG: 100, own: false }]);
    expect(withSpinach.map((f) => f.ref)).toEqual(['slv:2', 'slv:4']);
  });

  it('never suggests alcohol, nor liver products during pregnancy (Swedish or English names)', () => {
    const beer = food('slv:6', 'Öl starköl', { kcal: 45, folate: 6, alcohol: 4 });
    const pate = food('slv:7', 'Leverpastej', { kcal: 230, iron: 9 });
    const usdaLiver = { ...food('usda:174729', 'Beef, variety meats and by-products, liver, raw', { kcal: 135, iron: 4.9 }), en: null };
    expect(gapFoods('folate', 100, [{ food: beer, portionG: 1000, own: true }])).toEqual([]);
    const iron = [{ food: pate, portionG: 20, own: true }, { food: usdaLiver, portionG: 100, own: false }, { food: lentils, portionG: 150, own: false }];
    // Liver the user doesn't eat comes after the lentils (M43); the pâté they eat stays first.
    expect(gapFoods('iron', 6, iron).map((f) => f.ref)).toEqual(['slv:7', 'slv:1', 'usda:174729']);
    expect(gapFoods('iron', 6, iron, 3, { pregnant: true }).map((f) => f.ref)).toEqual(['slv:1']);
  });

  it('suggests offal and blood foods after everyday ones unless the user eats them (M43)', () => {
    const pate = food('slv:7', 'Leverpastej', { kcal: 230, iron: 9 });
    const pudding = food('slv:8', 'Blodpudding', { kcal: 190, iron: 20 });
    const list = [{ food: pudding, portionG: 100, own: false }, { food: pate, portionG: 20, own: false }, { food: lentils, portionG: 150, own: false }];
    expect(gapFoods('iron', 6, list).map((f) => f.ref)).toEqual(['slv:1', 'slv:8', 'slv:7']);
    expect(unusual(lentils)).toBe(false);
    expect(unusual(pudding)).toBe(true);
  });

  it('flags offal and blood foods by name, not plant foods that share a word (review of M43)', () => {
    const named = (ref: string, sv: string, en: string | null = null): Food => ({ ...food(ref, sv, {}), en });
    for (const f of [
      named('slv:1', 'Leverpastej bredbar fett ca 24%'),
      named('slv:2', 'Gryta m. kalvhjärta grönsaker'),
      named('slv:3', 'Njursauté'),
      named('slv:4', 'Blodpudding blodkorv fett 10%'),
      named('usda:1', 'Beef, variety meats and by-products, liver, raw', 'Beef, variety meats and by-products, liver, raw'),
      named('usda:2', 'Lamb, variety meats and by-products, kidneys, raw', 'Lamb, variety meats and by-products, kidneys, raw'),
      named('usda:3', 'Chicken, heart, all classes, raw', 'Chicken, heart, all classes, raw'),
      named('usda:4', 'Blood sausage', 'Blood sausage'),
    ])
      expect(unusual(f), f.sv).toBe(true);
    for (const f of [
      named('slv:5', 'Kidneybönor kokta', 'Kidney beans boiled'),
      named('slv:6', 'Blodapelsin', 'Blood orange'),
      named('slv:7', 'Kronärtskocka', 'Artichoke hearts canned'),
      named('usda:5', 'Beans, kidney, red, mature seeds, raw', 'Beans, kidney, red, mature seeds, raw'),
      named('usda:6', 'Hearts of palm, raw', 'Hearts of palm, raw'),
      named('usda:7', 'Artichokes, hearts, canned', 'Artichokes, hearts, canned'),
      named('usda:8', 'Oranges, raw, blood', 'Oranges, raw, blood oranges'),
      named('usda:9', "CAMPBELL'S CHUNKY, Hearty Beef Barley Soup", "CAMPBELL'S CHUNKY, Hearty Beef Barley Soup"),
      named('usda:10', "Custard-apple, (bullock's-heart), raw", "Custard-apple, (bullock's-heart), raw"),
    ])
      expect(unusual(f), f.sv).toBe(false);
  });

  it('a food for one gap is not repeated for the next; the portion is said as its measure (M74)', () => {
    const list = [{ food: spinach, portionG: 100, own: false }, { food: lentils, portionG: 85, unit: 'dl', qty: 1, own: false }];
    const first = gapFoods('iron', 6, list, 1);
    expect(first).toMatchObject([{ ref: 'slv:2' }]);
    expect(gapFoods('iron', 6, list, 2, { used: new Set(['slv:2']) })).toMatchObject([{ ref: 'slv:1', unit: 'dl', qty: 1 }]);
  });

  it('a dish they eat with a little of it for a lot of energy does not come first (M74)', () => {
    const pizza = food('slv:20', 'Pizza', { kcal: 267, vitA: 86 });
    const carrot = food('slv:21', 'Morot', { kcal: 36, vitA: 862 });
    const list = [{ food: pizza, portionG: 300, own: true }, { food: carrot, portionG: 70, own: false }];
    expect(gapFoods('vitA', 495, list).map((f) => f.ref)).toEqual(['slv:21', 'slv:20']);
  });

  it('ordinary groceries for the usual shortfalls in the real data: nothing raw to cook with, no offal (M74)', () => {
    const file = readdirSync('public/data').find((f) => f.startsWith('everyday.'))!;
    const slv = (JSON.parse(readFileSync(`public/data/${file}`, 'utf8')) as { sources: Record<string, Record<string, [string, string, string | null, number, number, number][]>> }).sources.slv;
    for (const [key, target] of [['vitA', 800], ['vitC', 95], ['vitD', 10], ['fibre', 25], ['calcium', 950], ['iron', 15], ['folate', 330], ['selenium', 75], ['iodine', 150], ['magnesium', 300], ['wholegrain', 90]] as const) {
      const cands = slv[key].map(([ref, sv, , v, kcal, portionG]) => ({ food: food(ref, sv, { [key]: v, kcal }), portionG, own: false }));
      const out = gapFoods(key, target / 2, cands, 2);
      expect(out.length, key).toBe(2);
      for (const c of cands) expect(c.food.sv, key).not.toMatch(/mjöl |Äggula|Äggvita|lever|blod| rå( |$)/i);
      expect(out[0].covers, key).toBeGreaterThan(0.3); // worth suggesting
    }
  });

  const rows = () => {
    const file = readdirSync('public/data').find((f) => f.startsWith('everyday.'))!;
    return (JSON.parse(readFileSync(`public/data/${file}`, 'utf8')) as { sources: Record<string, Record<string, [string, string, string | null, number, number, number][]>> }).sources.slv;
  };

  it('pregnant or breastfeeding: no fish with pollutants, and pregnant no liver, smoked or cured fish, also from their own foods (review #116)', () => {
    const own = ['Strömming filé stekt m. salt', 'Sill inlagd u. lag', 'Lax vildfångad Sverige rå', 'Tonfisk stekt m. salt', 'Abborre rå', 'Abborre filé panerad stekt', 'Lake rå', 'Gös rå', 'Hälleflundra rå', 'Havskatt rå', 'Marulk rå', 'Öring Sverige rå', 'Fish, perch, mixed species, raw', 'Fish, burbot, raw', 'Fish, halibut, Greenland, raw'].map((n, i) => food(`slv:9${i}`, n, { kcal: 150, vitD: 8 }));
    const cured = ['Lax kallrökt', 'Bagel m. rökt lax färskost sallad', 'Lax gravad', 'Makrill filé varmrökt', 'Leverpastej bredbar fett ca 24%', 'Dessertost brie'].map((n, i) => food(`slv:8${i}`, n, { kcal: 150, vitD: 8 }));
    const fine = ['Lax stekt m. salt', 'Lax odlad Norge fjordlax rå', 'Tonfisk i vatten konserv. avrunnen', 'Torsk filé kokt m. salt', 'Makrill filé i tomatsås konserv.', 'Musik', 'Ägg kokt', 'Havsabborre rå', 'Sallad m. lag', 'Oliver svarta', 'Flaked oats'].map((n) => food('slv:70', n, {}));
    for (const f of own) for (const who of [{ pregnant: true }, { lactating: true }]) expect(suitable(f, who), f.sv).toBe(false);
    for (const f of cured) expect(suitable(f, { pregnant: true }), f.sv).toBe(false);
    for (const f of [...own, ...cured]) expect(suitable(f), f.sv).toBe(true);
    for (const f of fine) expect(suitable(f, { pregnant: true, lactating: true }), f.sv).toBe(true);
    // The real data: nothing of the kind, for any nutrient; Baltic herring for nobody.
    for (const [key, list] of Object.entries(rows())) {
      expect(list.some((r) => /strömming/i.test(r[1])), key).toBe(false);
      const cands = list.map(([ref, sv, , v, kcal, portionG]) => ({ food: food(ref, sv, { [key]: v, kcal }), portionG, own: false }));
      for (const who of [{ pregnant: true }, { lactating: true }])
        for (const g of gapFoods(key, 1e-6, cands, 99, who)) expect(cands.find((c) => c.food.ref === g.ref)!.food.sv, key).not.toMatch(who.pregnant ? /sill|rökt|gravad|lever/i : /sill|strömming/i);
    }
  });

  it('the build ranks as `worth` does: the best foods for each nutrient are in the file (review #116)', () => {
    const file = readdirSync('public/data').find((f) => f.startsWith('foods.'))!;
    const all = (JSON.parse(readFileSync(`public/data/${file}`, 'utf8')) as { foods: [string, string, string | null, ...(number | null)[]][] }).foods;
    const slv = rows();
    const portion = new Map(Object.values(slv).flat().map((r) => [r[0], r[5]]));
    for (const key of ['vitA', 'vitC', 'vitD', 'fibre', 'calcium', 'iron', 'folate', 'selenium', 'potassium']) {
      const i = NUTRIENT_INDEX[key];
      const best = all.filter((r) => portion.has(r[0])).map((r) => ({ ref: r[0], w: worth({ ref: r[0], sv: r[1], en: r[2], per100g: r.slice(3) as (number | null)[] }, i, portion.get(r[0])!) })).sort((a, b) => b.w - a.w).slice(0, 5);
      for (const b of best) expect(slv[key].some((r) => r[0] === b.ref), `${key} ${b.ref}`).toBe(true);
    }
  });

  it('skips foods whose usual portion covers under 10 % of the gap (spices), and caps coverage', () => {
    const out = gapFoods('iron', 6, [{ food: thyme, portionG: 0.4, own: false }, { food: lentils, portionG: 300, own: false }]);
    expect(out.map((f) => f.ref)).toEqual(['slv:1']);
    expect(out[0].covers).toBe(1);
    expect(gapFoods('iron', 0, [{ food: lentils, portionG: 150, own: false }])).toEqual([]);
  });
});

describe('suggestion strings', () => {
  it('every language has every string, with the same placeholders as Swedish', async () => {
    const { SV_SUGGEST } = await import('./strings-suggest');
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const code of ['en']) {
      const own = (await import(`./lang/${code}.ts`)).default.suggest as Record<string, string>;
      expect(Object.keys(own).sort(), code).toEqual(Object.keys(SV_SUGGEST).sort());
      for (const [k, v] of Object.entries(SV_SUGGEST)) expect(ph(own[k]), `${code}.${k}`).toEqual(ph(v));
    }
  });
});

describe('swaps', () => {
  const white = food('slv:202', 'Bröd vitt fibrer 3,5%', { kcal: 284, fibre: 4.3, iron: 0.8, folate: 30, addedSugar: 6, satFat: 0.5, salt: 1.1 });
  const rye = food('slv:213', 'Bröd fullkorn råg typ rallarhalvor', { kcal: 246, fibre: 8.5, iron: 1.6, folate: 40, addedSugar: 0, satFat: 0.3, salt: 1 });

  it('suggests a better alternative at the same weight, with its biggest gains', () => {
    const s = swapFor(white, rye, 80, targets)!;
    expect(s.to).toBe('slv:213');
    // Fibre +3.36 g (13 % of 25) and added sugar −4.8 g (10 % of 50); iron +0.64 mg (4 %) is too small.
    expect(s.changes.map((c) => c.key)).toEqual(['fibre', 'addedSugar']);
    expect(s.changes[0].delta).toBeCloseTo(3.36);
    expect(s.changes[1].delta).toBeCloseTo(-4.8);
  });

  it('needs a matching rule, the right target food and a real gain', () => {
    expect(swapFor(food('slv:9', 'Bröd vitt fullkorn graham', { fibre: 6 }), rye, 80, targets)).toBeNull(); // already wholegrain
    expect(swapFor(white, food('slv:999', 'Något annat', { fibre: 20 }), 80, targets)).toBeNull();
    expect(swapFor(white, food('slv:213', 'Bröd fullkorn råg', { fibre: 4.4 }), 80, targets)).toBeNull(); // no gain
    expect(swapTargets([white, rye])).toEqual(['slv:213']);
    expect(SWAPS.every(([, to]) => to.startsWith('slv:'))).toBe(true);
  });
});
