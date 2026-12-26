// Swedish strings for the adaptive energy card (Settings), kept out of the first bundle: this
// module loads only with that lazy screen. Other languages keep theirs in their pack (`energy` in
// lang/*.ts).
import { fmt, lang, packOf } from './i18n';
import type { Goal } from './targets';

export const SV_ENERGY = {
  adaptiveTitle: 'Anpassad energiförbrukning',
  adaptiveToggle: 'Beräkna min förbrukning från vikt och intag',
  adaptiveNote: 'Jämför hur din vikt ändras med vad du har loggat de senaste fyra veckorna. Ditt energimål ändras bara om du själv väljer det.',
  adaptiveLoading: 'Räknar…',
  adaptiveResult: 'Uppskattad förbrukning: {kcal} kcal/dag (± {pm})',
  adaptiveBasis: 'Från {days} dagar och {weighIns} vägningar. Vikttrend: {trend} kg/vecka.',
  adaptiveNeedData: 'Behöver mer underlag: {days} av 10 dagar och {weighIns} av 3 vägningar, utspridda över minst två veckor.',
  adaptiveImplausible: 'Siffrorna går inte ihop – kanske saknas en del måltider i loggen. Markera dagar där allt är loggat och fortsätt väga dig.',
  adaptiveHowTo: 'Tryck ”Dagen är komplett” i dagboken när allt du ätit är loggat. Dagar med mycket lite loggat räknas annars inte.',
  adaptiveFormula: 'Formelns uppskattning: {kcal} kcal/dag',
  goal: 'Mål',
  goalLose: 'Gå ner i vikt',
  goalMaintain: 'Behålla vikten',
  goalGain: 'Gå upp i vikt',
  pace: 'Takt',
  paceOption: '{kg} kg/vecka',
  adaptiveTarget: 'Föreslaget energimål: {kcal} kcal/dag',
  adaptiveFloored: 'Begränsat till lägsta rekommenderade intag för dig ({kcal} kcal/dag).',
  adaptiveApply: 'Använd som mitt energimål',
  adaptiveIsTarget: 'Det här är ditt energimål nu. Det ändras inte av sig självt.',
  followOnTarget: 'Ditt energimål ligger redan på det föreslagna. Det justeras varje vecka om din vikt ändras annorlunda än målet.',
  adaptiveNoGoal: 'Under graviditet och amning visas bara uppskattningen, inga mål för viktförändring.',
  goalWhere: 'Mål: {goal} (ändras under Profil).',
  goalFormula: 'Förbrukning ca {need} kcal, {delta} kcal/dag för {kg} kg/vecka.',
  goalNotice: 'Ditt viktmål gäller nu också det automatiska energimålet, som därför är {kcal} kcal/dag. Kontrollera Mål och Takt.',
  modeManual: 'Skriv själv',
  modeProfile: 'Räkna från profilen',
  modeFollow: 'Följ uppmätt förbrukning',
  modeManualNote: 'Du anger energimålet.',
  modeProfileNote: 'Från ålder, vikt, längd, aktivitet och ditt mål – ändras när de ändras.',
  modeFollowNote: 'Från hur din vikt faktiskt ändras mot det du äter, en gång i veckan (högst ±{kcal} kcal).',
  whyMeasured: 'Uppmätt förbrukning: {kcal} kcal/dag – från {days} loggade dagar och {weighIns} vägningar, där vikten ändrades {trend} kg/vecka.',
  whyIntake: 'Du åt i snitt {intake} kcal/dag de {days} dagar som räknas (de senaste fyra veckorna, till och med igår).',
  whySkippedOne: '1 loggad dag räknades inte: den låg under 60 % av en vanlig dag utan att vara markerad ”Dagen är komplett”, eller hade livsmedel utan energivärde.',
  whySkipped: '{n} loggade dagar räknades inte: de låg under 60 % av en vanlig dag utan att vara markerade ”Dagen är komplett”, eller hade livsmedel utan energivärde.',
  whyWeight: 'Vikten ändrades {trend} kg/vecka enligt {weighIns} vägningar – det motsvarar {balance} kcal/dag (7 700 kcal per kg).',
  whySum: 'Förbrukning: {intake} {op} {balance} = {kcal} kcal/dag.',
  whyGoal: 'Ditt mål: {goal} → {delta} kcal/dag.',
  whyWant: 'Det ger ett energimål på {kcal} kcal/dag.',
  whyCapped: 'För att en enstaka vecka inte ska svänga målet flyttas det högst {step} kcal per vecka: {from} → {to} kcal/dag. Nästa vecka fortsätter det mot {want}.',
  whyReached: 'Energimålet ändrades: {from} → {to} kcal/dag.',
  whyGoalChange: 'Du bytte mål från ”{fromGoal}” till ”{goal}”: {delta} kcal/dag direkt, {from} → {to} kcal/dag.',
  whyGoalNext: 'Varje vecka justeras det sedan efter hur din vikt faktiskt ändras.',
  whyLast: 'Senaste ändringen av energimålet ({date}):',
  followNext: 'Nästa steg (vecka {week}): {from} → {to} kcal/dag, mot {want}.',
};

export type EnergyKey = keyof typeof SV_ENERGY;

// Swedish strings live here; other languages in their pack, falling back to English.
export const te = (key: EnergyKey): string =>
  lang.value === 'sv' ? SV_ENERGY[key] : (packOf(lang.value)?.energy?.[key] ?? packOf('en')?.energy?.[key] ?? SV_ENERGY[key]);

export const GOAL_LABEL: Record<Goal, 'goalLose' | 'goalMaintain' | 'goalGain'> = { lose: 'goalLose', maintain: 'goalMaintain', gain: 'goalGain' };

/** "Gå ner i vikt, 0,5 kg/vecka" — a goal and its pace, in words. */
export function goalText(goal: Goal, pace: number): string {
  return goal === 'maintain' ? te('goalMaintain') : `${te(GOAL_LABEL[goal])}, ${te('paceOption').replace('{kg}', fmt(pace, 2))}`;
}
