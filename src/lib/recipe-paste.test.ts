import { describe, expect, it } from 'vitest';
import type { Food } from './nutrients';
import { readdirSync, readFileSync } from 'node:fs';
import { FoodIndex } from './food-index';
import { amountFor, foodFor, parseIngredientLines } from './recipe-paste';

const one = (s: string) => {
  const [l] = parseIngredientLines(s);
  return l && [l.qty, l.unit, l.queries.find((q) => !/stora|finhackad/.test(q))];
};

describe('pasted ingredients (M56)', () => {
  it('reads amounts, units and foods as recipes write them', () => {
    for (const [s, want] of [
      ['400 g kycklingfilé', [400, 'g', 'kycklingfilé']],
      ['1,2 kg potatis', [1200, 'g', 'potatis']],
      ['2 dl kokosmjölk', [2, 'dl', 'kokosmjölk']],
      ['5 dl', undefined],
      ['1 ½ msk rapsolja', [1.5, 'msk', 'rapsolja']],
      ['1 1/2 dl ris', [1.5, 'dl', 'ris']],
      ['½ tsk salt', [0.5, 'tsk', 'salt']],
      ['2 st ägg', [2, 'st', 'ägg']],
      ['- 1 gul lök, finhackad', [1, undefined, 'gul lök']],
      ['3 klyftor vitlök (pressade)', [3, 'st', 'vitlök']],
      ['2–3 stora morötter', [2, undefined, 'morötter']],
      ['smör till stekning', [1, undefined, 'smör']],
      ['250 ml milk', [2.5, 'dl', 'milk']],
      ['2 tbsp olive oil', [2, 'msk', 'olive oil']],
      ['1 l mjölk', [10, 'dl', 'mjölk']],
      ['2 lime', [2, undefined, 'lime']],
      ['1 000 g vetemjöl', [1000, 'g', 'vetemjöl']],
      ['1\u00a0500 g potatis', [1500, 'g', 'potatis']],
      ['1 burk kikärtor', [1, 'pack', 'kikärtor']],
      ['2 burkar kikärtor (à 400 g)', [800, 'g', 'kikärtor']],
      ['1 påse spenat', [1, 'pack', 'spenat']],
      ['2 vitlöksklyftor', [2, undefined, 'vitlök']],
    ] as const)
      expect(one(s), s).toEqual(want);
  });

  it('skips headings and empty lines, keeps the order', () => {
    expect(parseIngredientLines('Gryta:\n\n• 200 g linser\n* 1 lök\n').map((l) => l.queries[0])).toEqual(['linser', 'lök']);
  });

  it('turns the amount into grams by the food\'s measures, one volume from another, or says it guessed', () => {
    const at = (s: string, servings: { name: string; g: number }[]) => amountFor(parseIngredientLines(s)[0], servings);
    expect(at('2 st ägg', [{ name: 'st', g: 55 }])).toEqual({ grams: 110, unit: 'st', qty: 2 });
    expect(at('2 ägg', [{ name: 'st', g: 55 }])).toEqual({ grams: 110, unit: 'st', qty: 2 });
    expect(at('2 msk mjöl', [{ name: 'dl', g: 60 }])).toEqual({ grams: 18 }); // from its dl
    expect(at('2 dl kokosmjölk', [])).toEqual({ grams: 200, guess: true });
    expect(at('1 paprika', [])).toEqual({ grams: 100, guess: true });
    expect(at('400 g linser', [])).toEqual({ grams: 400 });
    // A tin is not a piece, also when the food has one.
    expect(at('1 burk krossade tomater', [{ name: 'st', g: 90 }])).toEqual({ grams: 100, guess: true });
  });

  it('finds the food a line means in the real database, or says it is missing', () => {
    const file = readdirSync('public/data').find((f) => /^foods\..*json$/.test(f))!;
    const raw = JSON.parse(readFileSync(`public/data/${file}`, 'utf8')) as { foods: [string, string, string | null, ...(number | null)[]][] } | [string, string, string | null, ...(number | null)[]][];
    const rows = Array.isArray(raw) ? raw : raw.foods;
    const ix = new FoodIndex();
    ix.setBuiltIn(rows.map(([ref, sv, en, ...per100g]) => ({ ref, sv, en, per100g }) as Food));
    const found = (text: string) => {
      const line = parseIngredientLines(text)[0];
      const hits = line.queries.flatMap((q) => ix.search(q, 'sv', 30));
      return foodFor(line, [...new Map(hits.map((f) => [f.ref, f])).values()])?.sv ?? null;
    };
    for (const [text, want] of [
      ['400 g kycklingfilé', /^Kyckling bröstfilé.* rå|^Kyckling bröstfilé rå/],
      ['½ tsk salt', /^Salt( |$)/], // not "Pasta kokt u. salt"
      ['400 g krossade tomater', /^Tomat krossad/],
      ['2 tomater', /^Tomat( |$)/],
      ['1 gul lök, hackad', /^Lök gul/],
      ['1 rödlök', /^Lök röd/],
      ['2 klyftor vitlök', /^Vitlök/],
      ['3 morötter', /^Morot( |$)/],
      ['1 paprika', /^Paprika/],
      ['3 dl ris', /^Ris .*okokt/],
      ['1 lime', /^Lime$/],
      ['50 g smör', /^Smör /],
      ['2 dl vispgrädde', /^Vispgrädde/],
      ['1 msk rapsolja', /^Rapsolja/],
      ['3 dl vetemjöl', /^Vetemjöl/],
      ['2 ägg', /^Ägg rått/],
      ['800 g potatis', /^Potatis .*rå/],
      ['1 dl socker', /^Socker$/],
      ['2 msk currypulver', null],
      // Review #114: not another product than the line says.
      ['400 g köttfärs', /^Blandfärs rå/],
      ['500 g nötfärs', /^Nöt färs rå/],
      ['2 dl frysta ärtor', /^Gröna ärtor frysvara$/],
      ['1 dl röda linser', /^Linser torkade$/],
      ['1 burk kikärtor', /^Kikärtor konserv/],
      ['2 dl kikärtor', /^Kikärtor torkade$/],
      ['1 burk krossade tomater', /^Tomat krossad/],
      ['1 burk svarta bönor', /^Svarta bönor konserv/],
      ['2 dl svarta bönor', null], // only tinned or as other beans
      ['1 000 g vetemjöl', /^Vetemjöl/],
      ['2 äpplen', /^Äpple (?!torkat|konserv)/],
      ['2 vitlöksklyftor', /^Vitlök$/],
      ['200 g räkor', /^Räka kokt/],
      ['400 g spaghetti', /^Pasta okokt$/],
      ['4 dl vatten', /^Vatten kranvatten/],
      ['400 g laxfilé', /^Lax .*rå/],
      ['1 dl mjölk', /^Mjölk fett/],
      ['200 g champinjoner', /^Champinjon/],
      ['1 broccoli', /^Broccoli/],
      ['2 dl kokosmjölk', /^Kokosmjölk/],
    ] as const) {
      if (want) expect.soft(found(text) ?? '(none)', text).toMatch(want);
      else expect.soft(found(text), text).toBeNull();
    }
  });
});
