// Pasted ingredient lists (M56): "400 g kycklingfilé", "2 dl kokosmjölk", "1 ½ msk rapsolja",
// "2 st ägg", "1 gul lök, hackad". Pure: lines to amounts and search words, and amounts to grams for
// the food found. Nothing leaves the device; what was understood is shown before it is added. Swedish
// only: the matching reads Livsmedelsverket's Swedish names (the button is hidden in English).
import type { Food, Serving } from './nutrients';

export interface PastedLine {
  /** The line as written. */
  text: string;
  qty: number;
  /** As in the food data ("dl", "msk", "st" …), or "g"; undefined: no unit written. */
  unit?: string;
  /** What to search for, best first: as written, in the singular, without how it is cut. */
  queries: string[];
  /** Written as a tin ("1 burk kikärtor"): the tinned food is meant, not the dry one. */
  tin?: boolean;
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
/** Written unit → the data's unit and how many of it. */
const UNITS: Record<string, [unit: string, times: number]> = {
  g: ['g', 1], gr: ['g', 1], gram: ['g', 1], hg: ['g', 100], kg: ['g', 1000],
  ml: ['dl', 0.01], cl: ['dl', 0.1], dl: ['dl', 1], l: ['dl', 10], liter: ['dl', 10], cup: ['dl', 2.4], cups: ['dl', 2.4],
  msk: ['msk', 1], tbsp: ['msk', 1], tsk: ['tsk', 1], tsp: ['tsk', 1], krm: ['tsk', 0.2],
  st: ['st', 1], stycken: ['st', 1], klyfta: ['st', 1], klyftor: ['st', 1], cloves: ['st', 1], clove: ['st', 1],
  skiva: ['skiva', 1], skivor: ['skiva', 1], slice: ['skiva', 1], slices: ['skiva', 1],
  portion: ['portion', 1], portioner: ['portion', 1], glas: ['glas', 1], kopp: ['kopp', 1], koppar: ['kopp', 1],
};
/** Something bought in: how much is in it isn't said, unless in brackets ("1 burk (400 g)"). */
const PACK = /^(burk|burkar|paket|påse|påsar|förp|förpackning|förpackningar|kruka|krukor|knippe|knippen|ask|askar|tub|tuber|flaska|flaskor|can|cans|tin|tins)$/i;
const TIN = /^(burk|can|tin)/i;
/** Everyday words → the database's word for it, when it isn't found under its own. */
const SAME: Record<string, string> = {
  köttfärs: 'blandfärs', spaghetti: 'pasta', spagetti: 'pasta', räkor: 'räka', vatten: 'kranvatten',
  äpplen: 'äpple', vitlöksklyfta: 'vitlök', vitlöksklyftor: 'vitlök',
};
/** How it is cut or how big it is: not part of what to search for. */
const FILLER =
  /^(fin|grov)?(hackad|hackade|hackat|riven|rivna|rivet|skivad|skivade|strimlad|strimlade|tärnad|tärnade|pressad|pressade|krossad|krossade|färsk|färska|färskt|fryst|frysta|torkad|torkade|stor|stora|stort|liten|små|litet|ca|cirka|ungefär|valfri|chopped|diced|sliced|grated|minced|fresh|large|small|medium|of|about)$/i;

/** One written amount: "2", "1 000", "1,5", "1/2", "1 1/2", "½", "2½", "2-3" (the first). */
const QTY = /^(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔])|(\d{1,3}(?: \d{3})+(?!\d)|\d+(?:[.,]\d+)?))(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*/;

/** Rough singular, good enough to search and compare by: "tomater" → "tomat", "krossade" → "krossad". */
const IRREGULAR: Record<string, string> = { morötter: 'morot', nötter: 'nöt', rötter: 'rot', eggs: 'egg', tomatoes: 'tomato', potatoes: 'potato', onions: 'onion', carrots: 'carrot' };
const stem = (w: string) => IRREGULAR[w.toLowerCase()] ?? (w.length > 5 ? w.replace(/(er|ar|or)$/i, '').replace(/de$/i, 'd') : w);

export function parseIngredientLines(text: string): PastedLine[] {
  const out: PastedLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^[\s\-–•*·]+/, '').trim();
    if (!line || /:$/.test(line)) continue; // empty, or a heading ("Sås:")
    let rest = line.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    let qty = 1;
    const m = rest.match(QTY);
    const n = (s: string | undefined) => Number((s ?? '0').replace(/ /g, '').replace(',', '.'));
    if (m) {
      qty = m[1] ? n(m[1]) + n(m[2]) / n(m[3]) : m[4] ? n(m[4]) / n(m[5]) : m[7] ? n(m[6]) + FRACTIONS[m[7]] : n(m[8]);
      rest = rest.slice(m[0].length);
    }
    let unit: string | undefined;
    const u = rest.match(/^([a-zåäö]+)\.?(?=\s|$)/i);
    const known = m && u ? UNITS[u[1].toLowerCase()] : undefined;
    if (known) {
      unit = known[0];
      qty *= known[1];
      rest = rest.slice(u![0].length).trim();
    }
    // "1 burk krossade tomater": the pack is not part of the food, and one of it is not one piece.
    const pack = !known && u && PACK.test(u[1]) ? u[1] : '';
    if (pack) {
      const w = line.match(/\((?:à |ca )*(\d+(?:[.,]\d+)?) ?(g|kg|ml|cl|dl|l)\b/i);
      rest = rest.slice(u![0].length).trim();
      unit = w ? UNITS[w[2].toLowerCase()][0] : 'pack';
      if (w) qty *= n(w[1]) * UNITS[w[2].toLowerCase()][1];
    }
    // "lök, hackad", "smör till stekning": the food comes first.
    const all = rest.split(/,| till | att | för /i)[0].split(/\s+/).filter(Boolean).map((w) => SAME[w.toLowerCase()] ?? w);
    const words = all.filter((w) => !FILLER.test(w));
    if (words.join(' ').length < 2 || !(qty > 0) || !Number.isFinite(qty)) continue;
    // "gul lök" → "lök": Swedish puts the food last.
    const queries = [all, all.map(stem), words, words.map(stem), words.slice(-1), words.slice(-1).map(stem)].map((w) => w.join(' '));
    out.push({ text: line, qty: Math.round(qty * 1000) / 1000, ...(unit ? { unit } : {}), ...(TIN.test(pack) ? { tin: true } : {}), queries: [...new Set(queries)] });
  }
  return out;
}

export interface PastedAmount {
  grams: number;
  unit?: string;
  qty?: number;
  /** The measure isn't known for this food: water's weight, or 100 g for a piece. Worth a look. */
  guess?: boolean;
}

/** The line's amount for the food found: by its own measures, else one measure from another, else a guess. */
export function amountFor(line: PastedLine, servings: Serving[]): PastedAmount {
  const g = (name: string) => servings.find((s) => s.name === name)?.g;
  const round = (x: number) => Math.round(x * 10) / 10;
  if (line.unit === 'g') return { grams: round(line.qty) };
  const unit = line.unit ?? 'st';
  const own = g(unit);
  if (own) return { grams: round(own * line.qty), unit, qty: line.qty };
  // 1 dl = 6 ⅔ msk = 20 tsk, so one known volume gives the others.
  const VOLUME: Record<string, number> = { dl: 1, glas: 2, kopp: 1.5, msk: 0.15, tsk: 0.05 };
  if (unit in VOLUME) {
    const from = Object.keys(VOLUME).find((v) => g(v));
    const perDl = from ? g(from)! / VOLUME[from] : 100;
    return { grams: round(perDl * VOLUME[unit] * line.qty), ...(from ? {} : { guess: true }) };
  }
  return { grams: round(100 * line.qty), guess: true };
}

const COOKED = /(^| )(kokt|kokta|stekt|stekta|ugnsstekt|grillad)( |$)/i;
const RAW = /(^| )(rå|rått|råa|okokt|okokta)( |$)/i;

/** Before the food's own word: "Röda linser", "Stora vita bönor". */
const COLOUR = /(^| )(röda?|gröna?|gula?|vita?|svarta?|bruna?)(?= |$)/i;
const KIND = /^((stora|röda|gröna|gula|vita|svarta|bruna|el\.) )+/i;
/** A preparation that makes it another product, unless the line asks for it. */
const MADE =
  /(^| )(\S*kryddade?|stuvade?|syltade?|inlagde?a?|friterade?|panerade?|gratinerade?|marinerade?|rimmade?|rimmat|gravade?|\S*rökte?|snacks|pulver|ersättningsprod\.|smaksatta?|fylld|värmd|barnmat|gröt)( |$)/i;
const TINNED = /konserv\./i;
/** With another food in it: "Ärtor morot", "Vita bönor m. tomatsås"; not "m. salt", "m. skinn". */
const MIXED = / (morot|majs|ost|skinka|grönsaker)( |$)| m\. (?!salt|skinn|skal|lag|ben|svål|olja)/i;

/** Whether the food is something else than the line says: made, tinned or mixed in a way it doesn't mention, or another colour. */
function otherThing(line: PastedLine, f: Food): boolean {
  if (!f.ref.startsWith('slv:')) return false; // the user's own names say what they like
  const [name, text] = [f.sv.toLowerCase(), line.text.toLowerCase()];
  for (const re of [MADE, MIXED]) {
    const word = name.match(re)?.[0].replace(/^ ?(m\. )?/, '').trim();
    if (word != null && (!word || !text.includes(word.slice(0, 4)))) return true;
  }
  // Crushed tomatoes only come in tins.
  if (TINNED.test(name) && !line.tin && !/krossad|konserv/.test(text)) return true;
  const colour = (s: string) => s.match(COLOUR)?.[2].slice(0, 3).toLowerCase();
  const [asked, has] = [colour(text), colour(name)];
  return !!asked && !!has && asked !== has;
}

/** How well a food's name says it is what the line asks for; 0: it only mentions it ("Pasta kokt u. salt"). */
function match(line: PastedLine, f: Food): number {
  const head = f.sv.toLowerCase().replace(KIND, '').split(/[\s,]+/)[0]; // "Röda linser" are linser
  const asked = line.queries[2 < line.queries.length ? 2 : 0].toLowerCase();
  let best = 0;
  for (const q of line.queries.flatMap((x) => x.toLowerCase().split(' '))) {
    if (q.length < 2 || head.length < 2) continue;
    if (head === stem(q)) best = Math.max(best, 4); // "tomater": Tomat before "Tomater gröna syltade"
    else if (head === q || (head.startsWith(stem(q)) && head.length - stem(q).length === 1 && stem(q) !== q)) best = Math.max(best, 3); // "paprikor", "Paprika"
    else if (head.length > 2 && q.startsWith(head)) best = Math.max(best, 2); // "kycklingfilé", "Kyckling bröstfilé"
    else if (head.length > 2 && q.endsWith(head)) best = Math.max(best, 1); // "rödlök", "Lök röd"
  }
  // The user's own and scanned foods are named freely; an English name may start with its group.
  if (!best && (asked.includes(' ') || /^(custom|off):/.test(f.ref)) && ` ${f.sv.toLowerCase().replace(/,/g, '')} `.includes(` ${asked} `)) best = 1;
  return best;
}

/**
 * The food a recipe line means among the search hits (in search order, the best query's first), or
 * nothing: a wrong food added silently is worse than a line to add by hand. Ingredients go in raw,
 * while the search puts what is eaten first: when the best one is cooked, the first raw one of the
 * same kind and cut (the words before the cooking) is taken — not another cut.
 */
export function foodFor(line: PastedLine, hits: Food[]): Food | undefined {
  const all = hits.filter((f) => !otherThing(line, f));
  // A tin: the tinned one if there is one.
  const tinned = line.tin ? all.filter((f) => TINNED.test(f.sv) && match(line, f) > 0) : [];
  const scored = (tinned.length ? tinned : all).map((f) => ({ f, s: match(line, f) })).filter((x) => x.s > 0);
  const best = scored.reduce<{ f: Food; s: number } | undefined>((a, b) => (!a || b.s > a.s ? b : a), undefined)?.f;
  if (!best || !COOKED.test(best.sv)) return best;
  if (/(^| )(kokt|kokta|stekt|stekta|grillad)( |$)/i.test(line.text)) return best; // asked for cooked
  // Dry beans and lentils: any dry one of the kind, the colour matters less than cooked or not.
  if (/torkade/i.test(best.sv)) return all.find((f) => /torkade/i.test(f.sv) && !COOKED.test(f.sv) && match(line, f) > 0);
  const kind = best.sv.split(' ').slice(0, 2).filter((w) => !COOKED.test(w)).join(' ');
  return all.find((f) => RAW.test(f.sv) && `${f.sv} `.startsWith(`${kind} `)) ?? best;
}
