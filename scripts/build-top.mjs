// Precomputes the richest foods per nutrient (per 100 g) for each database, so the nutrient page
// shows them from one small file instead of downloading and parsing every database.
//   public/data/top.<hash>.json = { v, keys, n, sources: { slv: { vitK: [[ref, sv, en, value], …] } } }
//   public/data/everyday.<hash>.json = { v, keys, n, sources: { slv: { iron: [[ref, sv, en, value, kcal, portionG, unit?, qty?], …] } } }
// The file names are recorded in src/lib/top.json. Run after build-foods / build-usda:
//   node scripts/build-top.mjs
import { createHash } from 'node:crypto';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { topK } from './top.mjs';

const N = 10;
const NUTRIENTS = JSON.parse(await readFile('src/lib/nutrients.json', 'utf8'));
const sources = JSON.parse(await readFile('src/lib/sources.json', 'utf8'));

// Everyday foods richest per kcal, for suggestions (M27): concentrated items like dried herbs top the
// per-100 g lists but are never eaten by the 100 g. Livsmedelsverket's come from a list of ordinary
// groceries with their portions (M74); other databases': foods with a household measure.
const EVERYDAY = 12;
const groceries = new Map();
for (const line of (await readFile('data/groceries.txt', 'utf8')).split('\n')) {
  const [name, amount] = line.replace(/^#.*/, '').split('|').map((x) => x.trim());
  if (name) groceries.set(name, amount);
}
const out = { v: 1, keys: NUTRIENTS.map((n) => n.key), n: N, sources: {}, everyday: {} };
for (const [source, files] of Object.entries(sources)) {
  const rows = [];
  const units = {};
  for (const f of files) {
    const data = JSON.parse(await readFile(`public/data/${f}`, 'utf8'));
    rows.push(...data.foods);
    Object.assign(units, data.units ?? {});
  }
  const perKey = {};
  NUTRIENTS.forEach((n, i) => {
    const top = topK(rows, (r) => r[3 + i], N);
    if (top.length) perKey[n.key] = top.map((r) => [r[0], r[1], r[2], r[3 + i]]);
  });
  out.sources[source] = perKey;

  // [ref, sv, en, value per 100 g, kcal per 100 g, portion g (the largest household measure, ≤ 300 g)]
  // Never suggest drinks with alcohol.
  const alcohol = 3 + NUTRIENTS.findIndex((n) => n.key === 'alcohol');
  const listed = source === 'slv';
  const withUnits = rows.filter((r) => (listed ? groceries.has(r[1].trim()) : units[r[0]]?.length && !((r[alcohol] ?? 0) > 0.5)));
  const portion = (r) => {
    if (!listed) return [Math.min(300, Math.max(...units[r[0]].map((u) => u[1])))];
    const [qty, unit] = groceries.get(r[1].trim()).split(' ');
    if (!unit) return [Number(qty)];
    const g = units[r[0]]?.find((u) => u[0] === unit)?.[1];
    if (!g) throw new Error(`data/groceries.txt: ${r[1]} has no measure "${unit}"`);
    return [Math.round(g * qty * 10) / 10, unit, Number(qty)];
  };
  if (listed) {
    const names = new Set(rows.map((r) => r[1].trim()));
    const gone = [...groceries.keys()].filter((n) => !names.has(n));
    if (gone.length) throw new Error(`data/groceries.txt: not in the data: ${gone.join(', ')}`);
  }
  const everyday = {};
  NUTRIENTS.forEach((n, i) => {
    if (n.key === 'kcal') return;
    // The richest per kcal ("Per 100 kcal"), and those whose portion gives the most without much energy
    // (suggestions: the same score as in lib/suggest.ts).
    const top = topK(withUnits, (r) => (r[3 + i] ?? 0) / Math.max(r[3] ?? 0, 20), EVERYDAY);
    if (listed) top.push(...topK(withUnits, (r) => ((r[3 + i] ?? 0) * portion(r)[0]) / (((r[3] ?? 0) * portion(r)[0]) / 100 + 100), EVERYDAY).filter((r) => !top.includes(r)));
    if (top.length) everyday[n.key] = top.map((r) => [r[0], r[1], r[2], r[3 + i], r[3] ?? 0, ...portion(r)]);
  });
  if (Object.keys(everyday).length) out.everyday[source] = everyday;
}

// Two files: the nutrient detail only needs the per-100 g lists; suggestions only the everyday ones.
const { everyday, ...top } = out;
const files = {};
for (const [prefix, data] of [['top', { ...top, v: 1 }], ['everyday', { v: 1, keys: out.keys, n: EVERYDAY, sources: everyday }]]) {
  const json = JSON.stringify(data);
  for (const f of await readdir('public/data')) if (new RegExp(`^${prefix}\\.[0-9a-f]{8}\\.json$`).test(f)) await rm(`public/data/${f}`);
  const name = `${prefix}.${createHash('sha256').update(json).digest('hex').slice(0, 8)}.json`;
  await writeFile(`public/data/${name}`, json);
  files[prefix === 'top' ? 'file' : 'everyday'] = name;
  console.log(`Wrote ${name}, ${(json.length / 1024).toFixed(1)} KB raw`);
}
await writeFile('src/lib/top.json', JSON.stringify(files, null, 2) + '\n');
