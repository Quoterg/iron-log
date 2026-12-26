import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isDish, rawFactor, shopName } from './shop-name';

describe('shopping names (M58)', () => {
  it('says what to buy, not how it was cooked or analysed', () => {
    for (const [from, to] of [
      ['Pasta kokt u. salt', 'Pasta'],
      ['Potatis kokt m. salt', 'Potatis'],
      ['Ägg kokt', 'Ägg'], ['Ägg rått eko.', 'Ägg'],
      ['Kyckling bröstfilé färsk stekt u. skinn', 'Kyckling bröstfilé'],
      ['Mellanmjölk fett 1,5% berikad', 'Mellanmjölk 1,5%'],
      ['Bröd vitt osötat fibrer ca 2,5% typ italienskt', 'Bröd vitt osötat italienskt'],
      ['Ost hårdost fett 26%', 'Ost hårdost 26%'],
      ['Kikärtor konserv. u. lag', 'Kikärtor konserv.'],
      ['Broccoli stekt el. wokad', 'Broccoli'],
      ['Kaffe bryggt', 'Kaffe'], ['Banan', 'Banan'], ['Röda linser', 'Röda linser'],
    ])
      expect(shopName(from), from).toBe(to);
  });

  it('keeps the fat that tells products apart', () => {
    expect(shopName('Kokosmjölk fett ca 6%')).not.toBe(shopName('Kokosmjölk fett ca 18%'));
  });

  it('never leaves a food without a name', () => {
    const f = readdirSync('public/data').find((x) => x.startsWith('foods.'))!;
    const foods = (JSON.parse(readFileSync(`public/data/${f}`, 'utf8')) as { foods: [string, string][] }).foods;
    for (const [, name] of foods) expect(shopName(name).length, name).toBeGreaterThan(1);
  });

  it('turns cooked weight into what is bought', () => {
    expect(rawFactor('Pasta kokt u. salt')).toBe(0.4);
    expect(rawFactor('Ris långkornigt kokt m. salt')).toBe(0.4);
    expect(rawFactor('Lax stekt m. salt')).toBe(1.3);
    expect(rawFactor('Kaffe bryggt')).toBe(0.06);
    expect(rawFactor('Bruna bönor torkade kokta')).toBe(0.4);
    expect(rawFactor('Vita bönor torkade kokta')).toBe(0.4);
    for (const n of ['Pasta okokt', 'Potatis kokt m. salt', 'Lax odlad Norge fjordlax rå', 'Risgrynsgröt kokt']) expect(rawFactor(n), n).toBe(1);
  });

  it('knows a restaurant dish from a grocery', () => {
    expect(isDish('Pizza Capricciosa m. rökt skinka champinjon restaurang')).toBe(true);
    expect(isDish('Potatis kokt m. salt')).toBe(false);
  });
});
