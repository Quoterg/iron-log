// What to look for in the store (M58): the diary says what was eaten ("Pasta kokt u. salt, 1 080 g"),
// a shopping list what is bought ("Pasta, 450 g"). Pure; Livsmedelsverket's Swedish names only —
// other foods (own, scanned, USDA) keep theirs.

/** How a food was prepared or enriched: nothing to look for on the shelf. */
const PREPARED = new Set([
  'rå', 'rått', 'råa', 'kokt', 'kokta', 'stekt', 'stekta', 'ugnsstekt', 'ugnsstekta', 'ugnsbakad', 'grillad', 'grillade', 'wokad',
  'tillagad', 'bryggt', 'berikad', 'färsk', 'typ', 'fett',
]);
const COOKED = /(^| )(kokt|kokta|stekt|stekta|ugnsstekt|ugnsstekta|grillad|grillade|tillagad)( |$)/i;
/** "m. salt", "u. skinn", "u. lag": how it was cooked or drained. */
const WITH = new Set(['salt', 'skinn', 'lag']);

export function shopName(name: string): string {
  const w = name.trim().split(/\s+/);
  const out: string[] = [w[0]];
  for (let i = 1; i < w.length; i++) {
    const x = w[i].toLowerCase();
    if ((x === 'm.' || x === 'u.') && WITH.has(w[i + 1]?.toLowerCase())) i++;
    else if (x === 'el.' && PREPARED.has(w[i + 1]?.toLowerCase())) i++;
    // "fibrer ca 2,5%": a detail of the bread's analysis.
    else if (x === 'fibrer' || x === 'ca') while (i + 1 < w.length && !w[i].endsWith('%')) i++;
    else if (x === 'eko.' || PREPARED.has(x)) continue;
    else out.push(w[i]);
  }
  return out.join(' ');
}

/** What a cooked gram weighs as bought: grains and pasta take up water, meat and fish lose it. */
const GRAIN = /^(pasta|ris|bulgur|couscous|quinoa|matvete|nudlar|spagetti|makaroner|linser|bönor|kikärtor)\b/i;
const MEAT = /^(kyckling|kalkon|nöt|gris|kalv|lamm|fläsk|köttfärs|lax|torsk|sej|kolja|fisk|räkor)\b/i;

export function rawFactor(name: string): number {
  if (/^kaffe\b.*bryggt/i.test(name)) return 0.06;
  if (/^te\b.*bryggt/i.test(name)) return 0.01;
  if (!COOKED.test(name)) return 1;
  if (GRAIN.test(name)) return 0.4;
  if (MEAT.test(name)) return 1.3;
  return 1;
}

/** Dishes nobody finds on a shelf: not suggested for restocking (they can still be ticked). */
export const isDish = (name: string): boolean => /restaurang|hemlagad|storhushåll|snabbmat/i.test(name);
