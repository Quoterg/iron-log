// Fails the build when the performance budget in docs/ARCHITECTURE.md is exceeded.
import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const KB = 1024;
const BUDGET = {
  initialJs: 40 * KB, // entry chunk(s) referenced by index.html
  css: 8 * KB,
  workerJs: 15 * KB,
  foodData: 250 * KB, // per file
};

const gz = async (p) => gzipSync(await readFile(p), { level: 9 }).length;
const html = await readFile('dist/index.html', 'utf8');
// Loaded by the page itself: <script src> and <link href> (modulepreload). Not the asset list the
// service worker reads (the "iron-log-assets" meta, M39), which names every chunk.
const loaded = new Set([...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(?:\.\/)?assets\/([^"]+)"/g)].map((m) => m[1]));
const assets = await readdir('dist/assets');

// Every food-data file must fit the budget on its own (they load independently).
const dataFiles = (await readdir('dist/data')).filter((f) => f.endsWith('.json'));
let largestData = 0;
for (const f of dataFiles) largestData = Math.max(largestData, await gz(`dist/data/${f}`));
const sizes = { initialJs: 0, css: 0, workerJs: 0, foodData: largestData };
for (const f of assets) {
  const size = await gz(`dist/assets/${f}`);
  if (f.endsWith('.css')) sizes.css += size;
  else if (f.endsWith('.js') && loaded.has(f)) sizes.initialJs += size;
  else if (f.endsWith('.js') && f.includes('worker')) sizes.workerJs += size;
}

let failed = false;
for (const [k, limit] of Object.entries(BUDGET)) {
  const ok = sizes[k] <= limit;
  failed ||= !ok;
  console.log(`${ok ? '✓' : '✗'} ${k.padEnd(10)} ${(sizes[k] / KB).toFixed(1).padStart(6)} KB gzip (budget ${limit / KB} KB)`);
}

// What only later screens use must stay out of the start (M82). If the start imports one of these, its chunk
// is either merged into the entry (no file of its own) or imported statically by it.
const entry = (await Promise.all([...loaded].filter((f) => f.endsWith('.js')).map((f) => readFile(`dist/assets/${f}`, 'utf8')))).join('\n');
for (const name of ['state-later', 'db-later', 'strings-later']) {
  const file = assets.find((f) => f.startsWith(`${name}-`) && f.endsWith('.js'));
  if (file && !loaded.has(file) && !new RegExp(`(?:from|import)\\s*["']\\./${file.replaceAll('.', '\\.')}["']`).test(entry)) continue;
  console.error(`✗ ${name} is loaded at the start: something the first bundle needs imports it.`);
  process.exit(1);
}
if (failed) {
  console.error('Performance budget exceeded.');
  process.exit(1);
}
