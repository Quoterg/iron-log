import { describe, expect, it } from 'vitest';
import { addTo, costList, defaultGrams, expand, gramsOf, krPerKg, lineCost, sectionOf, shopAmount, toText, type ShopItem } from './shopping';
import type { StoredRecipe } from './recipes';

describe('shopping list', () => {
  it('replaces recipes by their ingredients, scaled to the amount used', () => {
    const r = { ref: 'recipe:1', totalG: 400, ingredients: [{ foodRef: 'slv:a', grams: 100 }, { foodRef: 'slv:b', grams: 300 }] } as StoredRecipe;
    const out = expand([{ foodRef: 'recipe:1', grams: 200 }, { foodRef: 'slv:c', grams: 50 }], new Map([['recipe:1', r]]));
    expect(out).toEqual([{ foodRef: 'slv:a', grams: 50 }, { foodRef: 'slv:b', grams: 150 }, { foodRef: 'slv:c', grams: 50 }]);
    // A recipe that no longer exists stays as it is.
    expect(expand([{ foodRef: 'recipe:gone', grams: 100 }], new Map())).toEqual([{ foodRef: 'recipe:gone', grams: 100 }]);
  });

  it('sums into the open item of the same food; ticked items get a new line', () => {
    let n = 0;
    const id = () => `n${++n}`;
    const list: ShopItem[] = [
      { id: 'x', foodRef: 'slv:a', grams: 100, updatedAt: 1 },
      { id: 'y', foodRef: 'slv:b', grams: 100, checked: true, updatedAt: 1 },
    ];
    const out = addTo(list, [{ foodRef: 'slv:a', grams: 50 }, { foodRef: 'slv:a', grams: 25 }, { foodRef: 'slv:b', grams: 80 }, { foodRef: 'slv:c', grams: 0 }], 9, id);
    expect(out).toEqual([
      { id: 'x', foodRef: 'slv:a', grams: 175, updatedAt: 9 },
      { id: 'n1', foodRef: 'slv:b', grams: 80, updatedAt: 9 },
    ]);
  });

  it('merges what is the same to buy, in the line\'s own grams (M58)', () => {
    const buy = (ref: string) => ({ key: ref.startsWith('rice') ? 'ris' : ref, factor: ref === 'rice-boiled' ? 0.4 : 1 });
    const out = addTo([{ id: 'x', foodRef: 'rice-boiled', grams: 250, updatedAt: 1 }], [{ foodRef: 'rice-dry', grams: 100 }], 9, () => 'n', buy);
    expect(out).toEqual([{ id: 'x', foodRef: 'rice-boiled', grams: 500, updatedAt: 9 }]); // 200 g dry
    expect(shopAmount(500, [], 0.4)).toEqual({ qty: 200, unit: 'g' });
    // Ground coffee for seven cups: by weight, not "2 dl".
    expect(shopAmount(2100, [{ name: 'dl', g: 100 }], 0.06)).toEqual({ qty: 150, unit: 'g' });
  });

  it('an amount typed on the list goes back to the line\'s grams', () => {
    const egg = [{ name: 'st', g: 55 }];
    const milk = [{ name: 'dl', g: 103 }];
    expect(gramsOf(6, 'st', egg)).toBe(330);
    expect(gramsOf(1.5, 'l', milk)).toBeCloseTo(1545);
    expect(gramsOf(200, 'g', [], 0.4)).toBe(500);
    for (const [g, units, f] of [[330, egg, 1], [1545, milk, 1], [500, [], 0.4], [1200, [], 1]] as const) {
      const a = shopAmount(g, [...units], f);
      expect(shopAmount(gramsOf(a.qty, a.unit, [...units], f), [...units], f)).toEqual(a);
    }
    expect([defaultGrams(egg), defaultGrams(milk), defaultGrams([], 0.4)]).toEqual([55, 1030, 1250]);
  });

  it('sorts foods into store sections by name (Swedish and English)', () => {
    expect(sectionOf('Banan')).toBe('produce');
    expect(sectionOf('Mjölk mellanmjölk fett 1,5%')).toBe('dairy');
    expect(sectionOf('Hårdost fett 28%')).toBe('dairy');
    expect(sectionOf('Smörgåsgurka')).toBe('produce');
    expect(sectionOf('Nötfärs fett 10%')).toBe('meat');
    expect(sectionOf('Nötter blandade')).toBe('dry');
    expect(sectionOf('Havregryn fullkorn')).toBe('bread');
    expect(sectionOf('Hallon frysvara')).toBe('frozen');
    expect(sectionOf('Chicken, breast, raw')).toBe('meat');
    expect(sectionOf('Rapsolja')).toBe('dry');
    expect(sectionOf('Tandkräm')).toBe('other');
    expect(sectionOf('Jordnötssmör')).toBe('dry'); // not dairy ("smör")
    expect(sectionOf('Kokosmjölk')).toBe('dry');
    expect(sectionOf('Peanut butter, smooth')).toBe('dry');
    expect(sectionOf('Gotham')).toBe('other'); // not meat ("ham")
  });

  it('rounds to shop-friendly amounts', () => {
    expect(shopAmount(330, [{ name: 'st', g: 120 }])).toEqual({ qty: 3, unit: 'st' });
    expect(shopAmount(245, [{ name: 'st', g: 120 }])).toEqual({ qty: 2, unit: 'st' }); // 2.04 → 2
    expect(shopAmount(450, [{ name: 'dl', g: 100 }])).toEqual({ qty: 5, unit: 'dl' });
    expect(shopAmount(412, [{ name: 'dl', g: 103 }])).toEqual({ qty: 4, unit: 'dl' }); // milk: 4.0 dl
    expect(shopAmount(1400, [{ name: 'glas', g: 200 }])).toEqual({ qty: 1.5, unit: 'l' });
    expect(shopAmount(120, [{ name: 'dl', g: 35 }])).toEqual({ qty: 150, unit: 'g' }); // oats: by weight
    expect(shopAmount(170, [{ name: 'dl', g: 85 }])).toEqual({ qty: 200, unit: 'g' }); // sugar: by weight
    expect(shopAmount(37)).toEqual({ qty: 40, unit: 'g' });
    expect(shopAmount(260)).toEqual({ qty: 300, unit: 'g' });
    expect(shopAmount(1230)).toEqual({ qty: 1.3, unit: 'kg' });
  });

  it('turns the shelf comparison price into kr/kg (kg, l via density, st via piece weight)', () => {
    expect(krPerKg(32, 'kg')).toBe(32);
    expect(krPerKg(15, 'l', [{ name: 'dl', g: 103 }])).toBeCloseTo(14.56); // milk: 1 l ≈ 1.03 kg
    expect(krPerKg(15, 'l')).toBe(15); // no density known: 1 l ≈ 1 kg
    // Typed per kg as bought, stored per kg as eaten: 200 g dry pasta (500 g boiled) at 20 kr/kg is 4 kr.
    const pasta = krPerKg(20, 'kg', [], 0.4)!;
    expect(lineCost({ id: 'p', foodRef: 'slv:846', grams: 500, updatedAt: 0 }, new Map([['slv:846', { foodRef: 'slv:846', krPerKg: pasta, updatedAt: 0 }]]))!.kr).toBeCloseTo(4);
    expect(krPerKg(119.9, 'kg', [], 0.06)! / 0.06).toBeCloseTo(119.9, 1); // shown again as typed
    expect(krPerKg(15, 'l', [{ name: 'glas', g: 206 }])).toBeCloseTo(14.56); // only a glass (2 dl): same density
    expect(krPerKg(1e5, 'kg')).toBeNull(); // over the limit: a typo
    expect(krPerKg(3.5, 'st', [{ name: 'st', g: 55 }])).toBeCloseTo(63.64); // eggs
    expect(krPerKg(3.5, 'st')).toBeNull(); // no piece weight known
    expect(krPerKg(0, 'kg')).toBeNull();
  });

  it('costs lines from typed prices or food prices, totals the list and sorts the biggest first', () => {
    const prices = new Map([['slv:chicken', { foodRef: 'slv:chicken', krPerKg: 120, updatedAt: 1 }], ['slv:oats', { foodRef: 'slv:oats', krPerKg: 20, updatedAt: 1 }]]);
    const items: ShopItem[] = [
      { id: 'a', foodRef: 'slv:oats', grams: 500, updatedAt: 1 },
      { id: 'b', foodRef: 'slv:chicken', grams: 800, updatedAt: 1 },
      { id: 'c', text: 'Tandkräm', kr: 25, updatedAt: 1 },
      { id: 'd', foodRef: 'slv:milk', grams: 1000, updatedAt: 1 },
    ];
    expect(lineCost(items[1], prices)).toEqual({ kr: 96, estimated: true });
    expect(lineCost(items[2], prices)).toEqual({ kr: 25, estimated: false });
    expect(lineCost(items[3], prices)).toBeNull();
    const list = costList(items, prices);
    expect([list.total, list.missing]).toEqual([131, 1]);
    expect(list.ranked.map((x) => x.item.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(list.ranked[0].share).toBeCloseTo(96 / 131);
    // Unrounded per line: ten 5 g spice lines at 200 kr/kg add up to 10 kr, not 10 × round(1).
    const spice = new Map([['slv:s', { foodRef: 'slv:s', krPerKg: 200, updatedAt: 1 }]]);
    const lines = Array.from({ length: 10 }, (_, k): ShopItem => ({ id: `s${k}`, foodRef: 'slv:s', grams: 5, updatedAt: 1 }));
    expect(costList(lines, spice).total).toBeCloseTo(10);
  });

  it('typical prices (M33) price lines without an own price, marked as typical; own prices win', () => {
    const items: ShopItem[] = [
      { id: 'a', foodRef: 'slv:a', grams: 500, updatedAt: 1 },
      { id: 'b', foodRef: 'slv:b', grams: 200, updatedAt: 1 },
      { id: 'c', foodRef: 'slv:c', grams: 100, updatedAt: 1 },
      { id: 'd', text: 'Tandkräm', kr: 25, updatedAt: 1 },
    ];
    const own = new Map([['slv:a', { foodRef: 'slv:a', krPerKg: 20, updatedAt: 1 }]]);
    const typical = new Map([
      ['slv:a', 30],
      ['slv:b', 50],
    ]);
    expect(lineCost(items[0], own, typical)).toEqual({ kr: 10, estimated: true });
    expect(lineCost(items[1], own, typical)).toEqual({ kr: 10, estimated: true, typical: true });
    expect(lineCost(items[2], own, typical)).toBeNull();
    const list = costList(items, own, typical);
    expect([list.total, list.typicalKr, list.missing]).toEqual([45, 10, 1]);
    // Off (no table): as before.
    expect(costList(items, own)).toMatchObject({ total: 35, typicalKr: 0, missing: 2 });
  });

  it('shares as plain text, sections with items only', () => {
    expect(toText('Inköpslista', [{ title: 'Frukt & grönt', lines: ['Banan 6 st'] }, { title: 'Frys', lines: [] }])).toBe('Inköpslista\n\nFrukt & grönt\n- Banan 6 st');
  });
});
