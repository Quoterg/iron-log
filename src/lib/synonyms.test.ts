import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FoodIndex } from './food-index';
import { rowToFood } from './food-row';
import { normalize } from './search';
import { SYNONYMS } from './synonyms';

const food = (ref: string, sv: string, en: string | null = null) => ({ ref, sv, en, per100g: [] });

describe('short queries (M72)', () => {
  const ix = new FoodIndex();
  ix.popular.add('slv:p');
  ix.setBuiltIn([
    food('slv:p', 'Potatis höst kokt', 'Potato old boiled'),
    food('slv:o', 'Öl pilsner', 'Beer pilsner'),
    food('slv:t', 'Te bryggt', 'Tea brewed'),
    food('slv:x', 'Tex mex-sås', null),
  ]);
  ix.setBoosts({ 'slv:p': 12 });

  it('"öl" lists beer, not "old potatoes", even for a food the user logs often', () => {
    expect(ix.search('öl', 'sv', 5).map((f) => f.ref)).toEqual(['slv:o']);
  });
  it('still typing ("ö") word starts count', () => {
    expect(ix.search('ö', 'sv', 5).map((f) => f.ref)).toContain('slv:o');
  });
  it('"te" is tea; words that only start with "te" come after it or not at all', () => {
    expect(ix.search('te', 'sv', 5).map((f) => f.ref)).toEqual(['slv:t']);
  });
});

describe('synonyms (M72)', () => {
  it('only the map’s own words count: "constructor" and "__proto__" are ordinary queries (review #107)', () => {
    const ix = new FoodIndex();
    ix.setBuiltIn([food('a', 'Konstruktor'), food('b', 'Mjölk')]);
    for (const q of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) expect(() => ix.search(q, 'sv', 5), q).not.toThrow();
    expect(ix.search('constructor', 'sv', 5)).toEqual([]);
  });

  it('a synonym key inside a longer query: "coca cola" finds cola, once', () => {
    const ix = new FoodIndex();
    ix.setBuiltIn([food('a', 'Läsk cola'), food('b', 'Läsk light'), food('c', 'Cola light')]);
    const refs = ix.search('coca cola', 'sv', 5).map((f) => f.ref);
    expect(refs).toContain('a');
    expect(refs).not.toContain('b');
    expect(new Set(refs).size).toBe(refs.length);
  });

  it('keys are single normalised words', () => {
    for (const [k, targets] of Object.entries(SYNONYMS)) {
      expect(k, k).toBe(normalize(k));
      expect(k, k).not.toContain(' ');
      for (const t of targets) expect(t, k).toBe(normalize(t));
    }
  });

  it('a word that is in the data keeps its own foods first', () => {
    const ix = new FoodIndex();
    ix.setBuiltIn([food('a', 'Fanta orange'), food('b', 'Läsk cola'), food('c', 'Läsk')]);
    expect(ix.search('fanta', 'sv', 5).map((f) => f.ref)[0]).toBe('a');
    expect(ix.search('fanta', 'sv', 5).map((f) => f.ref)).toContain('c');
  });

  it('a word that is not in the data finds the foods it stands for', () => {
    const ix = new FoodIndex();
    ix.setBuiltIn([food('a', 'Kladdkaka'), food('b', 'Hårt bröd fullkorn råg'), food('c', 'Bröd vitt')]);
    expect(ix.search('Knäckebröd', 'sv', 5).map((f) => f.ref)).toEqual(['b']);
    expect(ix.search('knackebrod', 'sv', 5).map((f) => f.ref)).toEqual(['b']);
  });

  it('other words of the query still have to match', () => {
    const ix = new FoodIndex();
    ix.setBuiltIn([food('a', 'Hårt bröd fullkorn råg'), food('b', 'Hårt bröd vete')]);
    expect(ix.search('knäckebröd råg', 'sv', 5).map((f) => f.ref)).toEqual(['a']);
  });

  describe('on Livsmedelsverket’s data', () => {
    const file = readdirSync('public/data').find((f) => /^foods\./.test(f))!;
    const data = JSON.parse(readFileSync(`public/data/${file}`, 'utf8')) as { keys: string[]; popular?: string[]; foods: never[] };
    const ix = new FoodIndex();
    for (const r of data.popular ?? []) ix.popular.add(r);
    ix.setBuiltIn(data.foods.map((row) => rowToFood(row, data.keys.length)));
    const top = (q: string, k = 6) => ix.search(q, 'sv', k).map((f) => f.sv);

    it.each([
      ['knäckebröd', /^Hårt bröd/],
      ['matbröd', /^Bröd /],
      ['fralla', /^Bröd vitt/],
      ['laxfilé', /^Lax /],
      ['keso', /cottage/i],
      ['pannkakor', /^Pannkaka/],
      ['solroskärnor', /^Solrosfrö/],
      ['hushållsost', /^Ost /],
      ['vegoburgare', /^Burgare veg/],
      ['havremjölk', /^Havredryck/],
      ['fanta', /^Läsk/],
      ['chiafrön', /^Chiafrö/],
      ['alkoholfri öl', /^Öl alkoholfri/],
    ])('"%s" finds %s first', (q, re) => {
      expect(top(q, 1)[0], q).toMatch(re);
    });

    it('"öl" is beer first, before any food with "old" in its English name', () => {
      expect(top('öl', 4).every((n) => /^Öl /.test(n))).toBe(true);
    });

    it('every synonym finds something', () => {
      for (const k of Object.keys(SYNONYMS)) expect(ix.search(k, 'sv', 1).length, k).toBe(1);
    });
  });
});
