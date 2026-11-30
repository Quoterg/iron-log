// Food search: small, allocation-light and fast enough to run on every keystroke
// over ~10k foods on a low-end phone (runs inside a Web Worker).
import { nameBonus, twinPenalties } from './rank';
import { SYNONYMS } from './synonyms';

/** Lowercase and fold diacritics so "ost" finds "Öst" and "creme" finds "crème".
 * å/ä/ö are folded too — users on non-Swedish keyboards type "o" for "ö". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

/**
 * The distinct words of a set of foods (M54): a query is matched against each word once, not once
 * per food — ~5 000 words instead of ~86 000 word slots in 10 600 foods. Filled while the entries
 * are built, all before the first search: a search snapshots it, so words added later are missed until
 * the index is rebuilt (the worker builds each part with its own Vocab, lib/food-index.ts).
 */
export class Vocab {
  readonly words: string[] = [];
  private readonly ids = new Map<string, number>();
  id(w: string): number {
    let i = this.ids.get(w);
    if (i === undefined) {
      i = this.words.length;
      this.words.push(w);
      this.ids.set(w, i);
    }
    return i;
  }
}

/** For callers that don't keep their own (tests, one-off lists). */
/** For callers that pass no Vocab (tests, one-off use): grows across calls. The worker never uses it. */
const shared = new Vocab();

export interface SearchEntry {
  /** Index into the caller's food array. */
  i: number;
  /** Ids (in `vocab`) of the normalised words of all names of this food. */
  ids: number[];
  vocab: Vocab;
  /** Normalised primary name (in the user's language). */
  name: string;
  /** Extra score, e.g. for the user's own foods. */
  boost?: number;
}

export function buildEntry(i: number, names: (string | null)[], primary: string, vocab = shared): SearchEntry {
  const ids = new Set<number>();
  for (const n of names) if (n) for (const w of normalize(n).split(' ')) if (w) ids.add(vocab.id(w));
  return { i, ids: [...ids], vocab, name: normalize(primary) };
}

const MIN_PART = 3;

/**
 * One query word against a vocabulary: per word 3 = exact, 2 = prefix, 1 = part of it (a Swedish
 * compound: "filé" finds "bröstfilé"), 0 = none. And, for long words without such a match, the
 * compound split the other way round: "kycklingfilé" finds "Kyckling bröstfilé" when some word of
 * a food starts with "kyckling" and some word contains "filé". Computed once per word, not per food.
 */
class TokenMatch {
  private readonly score: Uint8Array;
  /** The query word is a whole word somewhere in this vocabulary (M62: "mjölk" vs still typing "mjö"). */
  readonly isWord: boolean;
  /** Per word: bit k set when the word starts with the query's k-th head / contains its k-th tail. */
  private heads?: Uint32Array;
  private tails?: Uint32Array;

  constructor(
    private readonly vocab: Vocab,
    private readonly t: string,
  ) {
    const words = vocab.words;
    this.score = new Uint8Array(words.length);
    let isWord = false;
    for (let w = 0; w < words.length; w++) {
      const x = words[w];
      if (x === t) isWord = true;
      this.score[w] = x === t ? 3 : x.startsWith(t) ? 2 : t.length >= MIN_PART && x.includes(t) ? 1 : 0;
    }
    // Under MIN_PART letters (two): whole words only once the query is one ("öl" is not "old potatoes", M72); still
    // typing ("ö") the word starts count. Numbers keep theirs ("3" is the start of "3%").
    if (isWord && t.length < MIN_PART && /^[a-z]+$/.test(t)) for (let w = 0; w < words.length; w++) if (this.score[w] === 2) this.score[w] = 0;
    this.isWord = isWord;
  }

  /** The best match among a food's words (the same scores as before M54). */
  of(ids: number[]): number {
    let best = 0;
    for (const id of ids) {
      const s = this.score[id];
      if (s > best) best = s;
      if (best === 3) return 3;
    }
    if (best > 0 || this.t.length < MIN_PART * 2) return best;
    const { heads, tails } = this.splits();
    // Some split whose head starts a word and whose tail is inside a word (not necessarily the same).
    let h = 0;
    let tl = 0;
    for (const id of ids) {
      h |= heads[id];
      tl |= tails[id];
    }
    return h & tl ? 1 : 0;
  }

  /** Every split of the query into a head and a tail, as bits per word; once per query word. */
  private splits(): { heads: Uint32Array; tails: Uint32Array } {
    if (!this.heads || !this.tails) {
      const words = this.vocab.words;
      this.heads = new Uint32Array(words.length);
      this.tails = new Uint32Array(words.length);
      // 32 splits: words up to 37 letters (longer ones only try their first 32 splits).
      const last = Math.min(this.t.length - MIN_PART, MIN_PART + 31);
      for (let k = MIN_PART; k <= last; k++) {
        const bit = 1 << (k - MIN_PART);
        const head = this.t.slice(0, k);
        const tail = this.t.slice(k);
        for (let w = 0; w < words.length; w++) {
          if (words[w].startsWith(head)) this.heads[w] |= bit;
          if (words[w].includes(tail)) this.tails[w] |= bit;
        }
      }
    }
    return { heads: this.heads, tails: this.tails };
  }
}

/** Foods matching every token of a query, scored; `isWord` is whether its first token is a whole word. */
function match(entries: SearchEntry[], tokens: string[], adjust: number): { hits: Map<number, Hit>; isWord: boolean } {
  const whole = tokens.join(' ');
  // Built per vocabulary on first use (the databases', the user's own foods').
  const matchers = new Map<Vocab, TokenMatch[]>();
  const hits = new Map<number, Hit>();
  outer: for (const e of entries) {
    let m = matchers.get(e.vocab);
    if (!m) matchers.set(e.vocab, (m = tokens.map((t) => new TokenMatch(e.vocab, t))));
    let score = 0;
    for (const tm of m) {
      const best = tm.of(e.ids);
      if (best === 0) continue outer;
      score += best;
    }
    if (e.name === whole) score += 4;
    score -= e.name.length / 40;
    score += (e.boost ?? 0) + adjust;
    hits.set(e.i, { i: e.i, score, name: e.name });
  }
  // Whether the query is a whole word is asked of all the data at once — the databases' words and the
  // user's own — so both kinds of food are ranked by the same rule (review #105).
  let isWord = false;
  for (const m of matchers.values()) isWord ||= m[0].isWord;
  return { hits, isWord };
}

interface Hit {
  i: number;
  score: number;
  name: string;
}

/**
 * The queries a word-for-word synonym gives (M72, lib/synonyms.ts): each query word with an entry
 * is replaced by its targets, one query per target.
 */
function synonymQueries(tokens: string[]): { tokens: string[]; at: number }[] {
  const out: { tokens: string[]; at: number }[] = [];
  tokens.forEach((t, at) => {
    for (const alt of Object.prototype.hasOwnProperty.call(SYNONYMS, t) ? SYNONYMS[t] : []) out.push({ tokens: [...tokens.slice(0, at), ...alt.split(' '), ...tokens.slice(at + 1)], at });
  });
  return out;
}

/** What a synonym's foods score above/below the query's own: a word that is in the data wins, one that isn't loses. */
const SYNONYM_BELOW = 1;
const SYNONYM_ABOVE = 3;

/** Returns indices of matching foods, best first. Every query token must
 * match some word of the food's names. */
export function search(entries: SearchEntry[], query: string, limit = 50, synonyms = true): number[] {
  const tokens = normalize(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return [];
  const first = tokens[0];
  const own = match(entries, tokens, 0);
  const found = own.hits;
  let isWord = own.isWord;
  // Synonyms: a word people type that the data says differently. Foods found by the word itself
  // keep their place when it is a word in the data ("kaka"); when it isn't ("keso") the synonym's
  // foods come first, before accidental substring matches.
  const syn = synonyms ? synonymQueries(tokens) : [];
  if (syn.length > 0) {
    // Once per query word; for a one-word query it is already known.
    const inData = new Map<number, boolean>();
    const wordInData = (at: number): boolean => {
      let r = inData.get(at);
      if (r === undefined) inData.set(at, (r = tokens.length === 1 ? own.isWord : match(entries, [tokens[at]], 0).isWord));
      return r;
    };
    for (const q of syn) {
      const adjust = wordInData(q.at) ? -SYNONYM_BELOW : SYNONYM_ABOVE;
      const r = match(entries, q.tokens, adjust);
      for (const [i, h] of r.hits) {
        const prev = found.get(i);
        if (!prev || h.score > prev.score) found.set(i, h);
      }
      if (q.at === 0) isWord ||= r.isWord;
    }
  }
  const hits = [...found.values()];

  // Prefer foods whose (localised) name is the query's kind, and short, generic names: "Mjölk" and
  // "Lättmjölk" before "Mjölkchoklad med hasselnötter" (M62, lib/rank.ts).
  for (const h of hits) h.score += nameBonus(h.name, first, isWord);
  hits.sort((a, b) => b.score - a.score);

  // Eko twins of a plain food near the top drop a little (M62): not three of the first six. Only the
  // top few hundred are looked at (review #105): a one-letter query matches thousands of foods, and
  // the penalty only matters where the user looks.
  const top = hits.slice(0, Math.max(TWIN_WINDOW, limit * 3));
  const penalty = twinPenalties(top.map((h) => h.name));
  if (penalty.some((p) => p > 0)) {
    top.forEach((h, k) => (h.score -= penalty[k]));
    top.sort((a, b) => b.score - a.score);
  }
  return top.slice(0, limit).map((h) => h.i);
}

/** How many of the best hits the eko-twin pass looks at. */
const TWIN_WINDOW = 150;
