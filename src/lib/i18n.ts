import { signal } from '@preact/signals';

import { dataLangOf } from './nutrients';

/** Swedish and English (owner, M41c: Danish, German, Finnish and Somali were removed). */
export type Lang = 'sv' | 'en';

/** The language picker, in this order. */
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'sv', name: 'Svenska' },
  { code: 'en', name: 'English' },
];

export const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.code === x);

/**
 * A stored or synced language, also one of the removed ones (M41c): Danish users get Swedish (they
 * already saw Swedish food names), German, Finnish and Somali users English. Undefined if unknown.
 */
export function toLang(x: unknown): Lang | undefined {
  if (isLang(x)) return x;
  if (x === 'da') return 'sv';
  if (x === 'de' || x === 'fi' || x === 'so') return 'en';
  return undefined;
}

const sv = {
  today: 'Idag',
  yesterday: 'Igår',
  tomorrow: 'Imorgon',
  prevDay: 'Föregående dag',
  nextDay: 'Nästa dag',
  breakfast: 'Frukost',
  lunch: 'Lunch',
  dinner: 'Middag',
  snack: 'Mellanmål',
  addFood: 'Lägg till',
  add: 'Lägg till',
  remove: 'Ta bort',
  per100g: 'per 100 g',
  diary: 'Dagbok',
  body: 'Kropp',
  nutrients: 'Näringsämnen',
  nutrientsTab: 'Näring',
  logFood: 'Logga mat',
  settings: 'Inställningar',
  energy: 'Energi',
  other: 'Övrigt',
  female: 'Kvinna',
  male: 'Man',
  emptyDay: 'Inget loggat ännu. Tryck på ”Lägg till” vid en måltid.',
  copy: 'Kopiera',
  dayCost: 'Matkostnad: {kr}',
  followDone: 'Ditt energimål ändrades: nu {kcal} kcal/dag ({delta}).',
  followWhy: 'Varför?',
  meal: 'Måltid',
  date: 'Datum',
  editFood: 'Redigera livsmedel',
  name: 'Namn',
  food: 'Livsmedel',
  supplements: 'Kosttillskott',
  supplementTaken: 'Tagen',
  perDayShort: 'dag',
  copyMeal: 'Kopiera måltid',
  copyDay: 'Kopiera hela dagen',
  saveAsMeal: 'Spara som måltid',
  markFoods: 'Markera flera',
  markHint: 'Välj livsmedel',
  markedCount: '{n} markerade',
  toastDeletedMany: '{n} livsmedel togs bort',
  clearMeal: 'Töm måltiden',
  mealActions: 'Fler val för {meal}',
  moreToLog: 'Mer att logga:',
  clearMealConfirm: 'Ta bort allt i {meal} ({n} st)?',
  sameAsYesterday: 'Samma som igår',
  shoppingList: 'Inköpslista',
  checkinReady: 'Veckans avstämning är klar',
  checkinShow: 'Visa',
  dayComplete: 'Dagen är komplett',
  mealToRecipe: 'Skapa recept',
  toastDeleted: 'Borttaget: {name}',
  dayIncomplete: 'Ofullständig dag',
  supplementsResting: '{n} vintertillskott tillbaka i oktober.',
  dayMarkLabel: 'Hur dagen räknas i förbrukningen',
  usualMeal: 'Som vanligt',
  notNow: 'Inte nu',
  kcalLeft: 'kcal kvar av {goal}',
  kcalOver: 'kcal över målet på {goal}',
  kcalUnder: 'kcal under målet på {goal}',
  kcalEaten: 'kcal ätit',
  usuallyAt: 'brukar bli runt {time}',
  undo: 'Ångra',
  toastRemoved: '{name} togs bort',
  toastSplit: '{name} delades upp i {n} ingredienser',
  toastSameAsYesterday: '{n} livsmedel från igår tillagda, {kcal} kcal',
  toastActivityRemoved: '{name} togs bort',
  toastCleared: '{meal} tömdes ({n} st)',
  toastAdded: '{name} tillagd: {n} livsmedel, {kcal} kcal',
  toastAddedOne: '{name} tillagd: {n} livsmedel, {kcal} kcal',
  clearMealDo: 'Töm',
  clearMealNo: 'Avbryt',
  ofTarget: '{n} / {target} g',
  backupDueNever: 'Dina data finns bara på den här enheten, och du har loggat ungefär en månad utan säkerhetskopia.',
  backupDueSince: 'Dina data finns bara på den här enheten. Ungefär en månad har loggats sedan din senaste säkerhetskopia.',
  backupSave: 'Spara säkerhetskopia',
  backupFailed: 'Säkerhetskopian kunde inte sparas. Försök igen, eller spara den under Inställningar.',
  ePctGloss: 'E% (energiprocent): hur stor del av dagens energi som kommer från protein, kolhydrater och fett.',
  welcomeText: 'Välkommen! Berätta lite om dig, så räknar appen ut ditt energimål och vad du behöver av varje näringsämne.',
  welcomeStart: 'Kom igång',
  updateReady: 'Det finns en ny version av appen.',
  restart: 'Starta om',
  foodsUnavailable: '{n} av livsmedlen finns inte längre och lades inte till.',
  weightKg: 'Vikt (kg)',
  activity: 'Aktivitetsnivå',
  bodyFatPct: 'Fettprocent (valfritt)',
  pregnant1: 'Gravid, trimester 1',
  pregnant2: 'Gravid, trimester 2',
  pregnant3: 'Gravid, trimester 3',
  lactating: 'Ammar',
  loading: 'Laddar…',
  activityLog: 'Aktivitet',
  water: 'Vatten',
  targetInclActivity: 'Målet inkluderar {kcal} kcal från aktivitet.',
  servings: 'Antal portioner',
  ingredients: 'Ingredienser',
  loadFailed: 'Kunde inte ladda. Kontrollera anslutningen.',
  retry: 'Försök igen',
  // Supplement times: the diary builds the key (t(`time_${…}`)), so they stay here (M39b review).
  time_any: 'Ingen särskild tid',
  time_morning: 'Morgon',
  time_midday: 'Mitt på dagen',
  time_evening: 'Kväll',
  time_night: 'Natt',
};

/** All strings: the first screen's (above) and the later screens' (strings-later.ts, M39b). */
export type Dict = typeof sv & typeof import('./strings-later').SV_LATER;

/** Adds the later screens' Swedish strings (strings-later.ts registers them when it loads). */
export function registerSv(later: typeof import('./strings-later').SV_LATER): void {
  Object.assign(sv, later);
}

/**
 * A language. Swedish is built in; the others load on demand (one small chunk each), so a new
 * language costs nothing in the first bundle. Missing strings fall back to English, then Swedish.
 */
export interface LangPack {
  strings: Partial<Dict>;
  /** Nutrient names by key (Swedish and English come from nutrients.json). */
  nutrients?: Record<string, string>;
  /** Activity names by id (Swedish and English come from activity-types.ts). */
  activities?: Record<string, string>;
  /** Household measures by stored name (Swedish and English: UNIT_LABELS below). */
  units?: Record<string, string>;
  /** Strings of the sync screens (Swedish ones live in strings-sync.ts, loaded with them). */
  sync?: Record<string, string>;
  /** Strings of the Open Food Facts upload screen (Swedish ones: strings-off.ts). */
  off?: Record<string, string>;
  /** Strings of the adaptive energy card (Swedish ones: strings-energy.ts). */
  energy?: Record<string, string>;
  /** Strings of suggestions, swaps and "what if" (Swedish ones: strings-suggest.ts). */
  suggest?: Record<string, string>;
  /** Strings of the weekly check-in (Swedish ones: strings-checkin.ts). */
  checkin?: Record<string, string>;
  /** Strings of the shopping list (Swedish ones: strings-shop.ts). */
  shop?: Record<string, string>;
  /** Strings of "Frukt i säsong" (Swedish ones: strings-fruit.ts). */
  fruit?: Record<string, string>;
}

const LOADERS: Record<Exclude<Lang, 'sv'>, () => Promise<{ default: LangPack }>> = {
  en: () => import('./lang/en'),
};

const packs = new Map<Lang, LangPack>([['sv', { strings: sv }]]);

/** A loaded pack (for lazily loaded screens with their own strings, e.g. sync). */
export const packOf = (l: Lang): LangPack | undefined => packs.get(l);

/** The language used last on this device (a startup hint only; settings stay the truth). */
export function lastLang(): Lang | undefined {
  try {
    return toLang(localStorage.getItem('iron-log-lang'));
  } catch {
    return undefined;
  }
}

export function rememberLang(l: Lang): void {
  try {
    localStorage.setItem('iron-log-lang', l);
  } catch {
    // private mode etc.: only the startup hint is lost
  }
}

/** Load a language (and English, its fallback). Call before switching `lang` to it. */
export async function loadLang(l: Lang): Promise<void> {
  const need: Exclude<Lang, 'sv'>[] = l === 'sv' ? [] : l === 'en' ? ['en'] : [l, 'en'];
  await Promise.all(need.filter((x) => !packs.has(x)).map(async (x) => void packs.set(x, (await LOADERS[x]()).default)));
}

/** The browser's language if we have it; Norwegian reads Swedish; anything else gets English. */
export function detectLang(): Lang {
  const l = (typeof navigator === 'undefined' ? '' : (navigator.language ?? '')).toLowerCase().slice(0, 2);
  // Swedish for Swedish and the neighbours who read it; English for everyone else.
  return l === 'sv' || l === 'da' || l === 'nb' || l === 'nn' || l === 'no' || !l ? 'sv' : 'en';
}

export const lang = signal<Lang>(detectLang());

export function t(key: keyof Dict): string {
  return packs.get(lang.value)?.strings[key] ?? packs.get('en')?.strings[key] ?? (sv as Dict)[key];
}

const LOCALES: Record<Lang, string> = { sv: 'sv-SE', en: 'en-GB' };

/** BCP 47 locale for dates. */
export const localeOf = (l: Lang): string => LOCALES[l];
export const locale = (): string => localeOf(lang.value);

/** Whether a language writes decimals with a comma (1,5). */
export const decimalCommaOf = (l: Lang): boolean => l === 'sv';

/** Which food-data names to show (foods only have Swedish and English names). */
export const dataLang = (): 'sv' | 'en' => dataLangOf(lang.value);

/** Whether the current language writes decimals with a comma (1,5) — inputs accept both anyway. */
export const decimalComma = (): boolean => decimalCommaOf(lang.value);

export function nutrientName(n: { key: string; sv: string; en: string }): string {
  return packs.get(lang.value)?.nutrients?.[n.key] ?? n[dataLang()];
}

export function activityName(a: { id: string; sv: string; en: string }): string {
  return packs.get(lang.value)?.activities?.[a.id] ?? a[dataLang()];
}

/**
 * Number formatting as Intl.NumberFormat does it for sv-SE and en-GB (i18n-fmt.test.ts compares them).
 * By hand, since the browser loads its locale data at the first use of Intl: a third of the start's
 * own time on a slow phone (M79).
 */
export function fmt(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return String(n);
  const abs = Math.abs(n);
  // Shifted as decimal text, so 1.005 rounds as written (not as 1.00499… in binary).
  const [int, dec] = (abs < 1e-6 ? '0' : String(+`${Math.round(+`${abs}e${digits}`)}e-${digits}`)).split('.');
  const sv = lang.value === 'sv';
  const out = int.replace(/\B(?=(\d{3})+$)/g, sv ? '\u00a0' : ',') + (dec ? (sv ? ',' : '.') + dec : '');
  return n < 0 && out !== '0' ? (sv ? '\u2212' : '-') + out : out;
}

const UNIT_LABELS: Record<string, [sv: string, en: string]> = {
  st: ['st', 'pc'],
  dl: ['dl', 'dl'],
  msk: ['msk', 'tbsp'],
  tsk: ['tsk', 'tsp'],
  skiva: ['skiva', 'slice'],
  glas: ['glas', 'glass'],
  kopp: ['kopp', 'cup'],
  portion: ['portion', 'serving'],
  smörgås: ['på smörgås', 'on a sandwich'],
  förpackning: ['förpackning', 'package'],
  helaReceptet: ['hela receptet', 'whole recipe'],
};

/** More than one: "2 skivor" (M56); the rest of the measures don't change, or are the user's own words. */
const UNIT_PLURALS: Record<string, [sv: string, en: string]> = {
  st: ['st', 'pcs'],
  skiva: ['skivor', 'slices'],
  glas: ['glas', 'glasses'],
  kopp: ['koppar', 'cups'],
  portion: ['portioner', 'servings'],
  förpackning: ['förpackningar', 'packages'],
};

/** Display name of a household measure; user-defined names are shown as typed. */
export function unitLabel(name: string, qty = 1): string {
  const own = packs.get(lang.value)?.units?.[name];
  if (own) return own;
  const l = (qty > 1 && UNIT_PLURALS[name]) || UNIT_LABELS[name];
  return l ? l[dataLang() === 'sv' ? 0 : 1] : name;
}

/** An amount as logged: "2 dl", "1,5 skivor", else "60 g". */
export const amountText = (a: { grams: number; unit?: string; qty?: number }): string =>
  a.unit && a.qty ? `${fmtAmount(a.qty)} ${unitLabel(a.unit, a.qty)}` : `${fmtAmount(a.grams)} g`;

/** A number as typed into an input: decimal comma in Swedish (matches what parseNum accepts). */
export function inputNum(n: number): string {
  return decimalComma() ? String(n).replace('.', ',') : String(n);
}

/** Parse a user-typed number; accepts decimal comma ("1,5"). NaN when empty or invalid. */
export function parseNum(s: string): number {
  const t = s.trim().replace(',', '.');
  return t === '' ? NaN : Number(t);
}

/**
 * One rounding rule per unit for amounts against a target (M71): energy in whole kcal/kJ ("75 / 2 000
 * kcal", not "74,8"); other units whole from 10, one decimal from 1, two below 1 ("6,7 / 50 g", "0,25
 * mg"). The amount and its target in the same row follow the same rule.
 */
export function fmtUnit(n: number, unit: string): string {
  if (unit === 'kcal' || unit === 'kJ') return fmt(n, 0);
  const a = Math.abs(n);
  return fmt(n, a >= 10 ? 0 : a >= 1 ? 1 : 2);
}

/** Sensible precision for a nutrient amount. */
export function fmtAmount(n: number): string {
  const a = Math.abs(n);
  return fmt(n, a >= 100 ? 0 : a >= 10 ? 1 : 2);
}
