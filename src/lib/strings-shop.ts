// Swedish strings for the shopping list (M28), kept out of the first bundle: this module loads only
// with the shopping sheet. Other languages keep theirs in their pack (`shop` in lang/*.ts).
import { lang, packOf } from './i18n';

export const SV_SHOP = {
  shopEmpty: 'Listan är tom. Skriv en vara här ovanför, eller välj från det du brukar äta.',
  shopAddTitle: 'Lägg till i listan',
  shopPlanned: 'Planerat i dagboken, kommande 7 dagar',
  shopChoose: 'Välj bland {n} varor',
  shopAddCount: 'Lägg till {n} varor',
  shopEdit: 'Ändra {name}',
  shopRemoved: 'Borttaget från listan.',
  shopEmptied: 'Listan är tömd.',
  shopSavedMeals: 'Sparade måltider',
  shopRecipes: 'Recept (hela receptet)',
  shopAdd: 'Lägg till',
  shopAdded: 'Tillagt i listan.',
  shopOwnItem: 'Lägg till en vara',
  shopOwnPlaceholder: 'Mjölk, tandkräm …',
  shopShare: 'Dela listan',
  shopCopied: 'Listan är kopierad.',
  shopClearChecked: 'Ta bort avbockade',
  shopClearAll: 'Töm listan',
  shopFull: 'Listan är full ({n} rader). Ta bort avbockade först.',
  shopSaveFailed: 'Kunde inte spara. Försök igen.',
  shopLastWeek: 'Det du åt de senaste 7 dagarna',
  shopNoLastWeek: 'Inget loggat de senaste 7 dagarna.',
  shopView: 'Visa',
  shopViewSections: 'Avdelning',
  shopViewCost: 'Största posterna',
  shopTotal: 'Uppskattat totalt: ~{kr} kr',
  shopNoPrice: '{n} utan pris',
  shopCostNote: 'Kostnaden räknas på mängden på listan.',
  shopPrice: 'Pris',
  shopPriceLabel: 'Jämförpris',
  shopPriceHint: 'Står på hyllkanten, t.ex. 21,33 kr/kg.',
  shopPriceItem: 'Pris (kr)',
  shopSavePrice: 'Spara pris',
  shopOffers: 'Kolla erbjudanden:',
  shopMyStores: 'Mina butiker',
  shopOffersNote: 'Länkarna öppnar butikens webbplats med varans namn eller text i sökningen. Appen hämtar inget själv.',
  shopNoStores: 'Välj minst en butik för att få länkar.',
  costsTitle: 'Matkostnad',
  costsToggle: 'Visa uppskattade priser (typpriser)',
  costsNote: 'Ungefärliga butikspriser för svenska livsmedel, uppdaterade två gånger per år. De används där du inte skrivit ett eget pris – i inköpslistan med ≈. Allt finns i appen; inget hämtas från butiker.',
  costsSource: 'Typpriser: jämförpriser från willys.se ({date}), framräknade till {month} med SCB:s konsumentprisindex (CC0); Open Food Facts Open Prices (ODbL).',
  shopTypical: '≈ typpris {kr} kr/kg (ungefärligt, inte din butik)',
  shopTotalTypical: 'varav ≈{kr} kr typpriser',
  priceEverywhere: 'Priset används i dagboken och i inköpslistan.',
  shopClearPrice: 'Ta bort pris',
  secProduce: 'Frukt & grönt',
  secBread: 'Bröd, gryn & pasta',
  secDairy: 'Mejeri & ägg',
  secMeat: 'Kött & fisk',
  secDry: 'Skafferi',
  secFrozen: 'Frys',
  secOther: 'Övrigt',
};

export type ShopKey = keyof typeof SV_SHOP;

// Swedish strings live here; other languages in their pack, falling back to English.
export const tsh = (key: ShopKey): string =>
  lang.value === 'sv' ? SV_SHOP[key] : (packOf(lang.value)?.shop?.[key] ?? packOf('en')?.shop?.[key] ?? SV_SHOP[key]);
