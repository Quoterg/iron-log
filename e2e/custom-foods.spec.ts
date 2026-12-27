import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
});

const meal = (page: Page, i: number) => page.locator('.meal').nth(i);

test('create a custom food, log it, edit the entry and the food, then delete the food', async ({ page }) => {
  await page.goto('./');

  // Create from search, with the query as the name; kcal left empty → estimated from macros.
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('Mitt proteinpulver');
  await page.getByRole('button', { name: /Skapa eget livsmedel/ }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('Mitt proteinpulver');
  await page.getByLabel('Protein (g)', { exact: true }).fill('75');
  await page.getByLabel('Kolhydrater (g)', { exact: true }).fill('8');
  await page.getByLabel('Fett (g)', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'Spara' }).click();

  // Continues to the amount: 75*4 + 8*4 + 6*9 = 386 kcal/100 g → 30 g = 116 kcal.
  await expect(page.getByRole('heading', { name: /Mitt proteinpulver/ })).toBeVisible();
  await page.getByLabel('Mängd').fill('30');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  const entry = meal(page, 0).locator('.entry').first();
  await expect(entry).toContainText('Mitt proteinpulver');
  await expect(entry).toContainText('116 kcal');

  // Move the entry to lunch.
  await entry.click();
  await page.getByLabel('Måltid').selectOption('lunch');
  await page.getByRole('button', { name: 'Spara' }).click();
  await expect(meal(page, 1).locator('.entry')).toContainText('Mitt proteinpulver');
  await expect(meal(page, 0).locator('.entry')).toHaveCount(0);

  // Edit the food itself: 400 kcal/100 g → the logged 30 g shows 120 kcal.
  await meal(page, 1).locator('.entry').click();
  await page.getByRole('button', { name: 'Redigera livsmedel' }).click();
  await page.getByLabel('Energi (kcal)', { exact: true }).fill('400');
  await page.getByRole('button', { name: 'Spara' }).click();
  await page.getByRole('button', { name: /Tillbaka/ }).click();
  await expect(meal(page, 1).locator('.entry')).toContainText('120 kcal');

  // Custom foods are searchable and marked.
  await meal(page, 2).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('proteinpulver');
  await expect(page.locator('.result').first()).toContainText('Mitt proteinpulver');
  await expect(page.locator('.result').first()).toContainText('Eget');

  // The phone's back button closes the sheet instead of leaving the app.
  await page.goBack();
  await expect(page.getByPlaceholder(/Sök livsmedel/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Idag' })).toBeVisible();

  // Delete from Settings → gone from search, but the diary entry still shows it.
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
  await page.getByRole('button', { name: /^Mitt proteinpulver/ }).click();
  await page.getByRole('button', { name: 'Ta bort' }).click();
  await expect(page.getByText(/inga egna livsmedel/)).toBeVisible();
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await expect(meal(page, 1).locator('.entry')).toContainText('Mitt proteinpulver');
  await page.reload();
  await expect(meal(page, 1).locator('.entry')).toContainText('Mitt proteinpulver');
  await meal(page, 2).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('mitt proteinpulver');
  await expect(page.getByText('Inga träffar')).toBeVisible();
});

test('going back from a food keeps the search; unknown nutrients show as –', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  const search = page.getByPlaceholder(/Sök livsmedel/);
  await search.fill('banan');
  await page.locator('.result').first().click();
  await page.getByRole('button', { name: /Tillbaka/ }).click();
  await expect(search).toHaveValue('banan');
  await expect(page.locator('.result').first()).toContainText(/banan/i);

  // A custom food with only macros: micronutrients are unknown, not 0.
  await page.getByRole('button', { name: /Skapa eget livsmedel/ }).click();
  await page.getByLabel('Namn', { exact: true }).fill('Bara makron');
  await page.getByLabel('Protein (g)', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Spara' }).click();
  await expect(page.locator('.bar', { hasText: 'Järn' })).toContainText('– mg');
});

test('food detail shows all nutrients for the chosen amount and the data source', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.locator('.result').first().click();
  await page.getByLabel('Mått', { exact: true }).selectOption('g');
  await page.getByRole('button', { name: '50 g', exact: true }).click();
  await expect(page.getByText(/Näringsvärden för vald mängd \(50 g\)/)).toBeVisible();
  await expect(page.getByText('Järn')).toBeVisible();
  await expect(page.getByText(/Livsmedelsverkets livsmedelsdatabas/)).toBeVisible();
});

const kcal = (page: Page) => page.getByLabel('Energi (kcal)', { exact: true });
const protein = (page: Page) => page.getByLabel('Protein (g)', { exact: true });

test('a label per portion (M55): typed as it says, stored per 100 g, logged as a portion', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('Min bar');
  await page.getByRole('button', { name: /Skapa eget livsmedel/ }).click();
  await page.getByRole('button', { name: 'Per portion' }).click();
  await kcal(page).fill('90');
  await expect(page.locator('p.muted', { hasText: 'Fyll i vad portionen väger' })).toBeVisible();
  await protein(page).fill('4,5');
  // Without the weight nothing can be converted, and it says so.
  await page.getByRole('button', { name: 'Spara' }).click();
  await expect(page.locator('.error-text', { hasText: 'Fyll i vad portionen väger' })).toBeVisible();
  await page.getByLabel('Portionens vikt (g)').fill('30');
  await page.getByRole('button', { name: 'Per 100 g' }).click();
  await expect(kcal(page)).toHaveValue('300');
  await page.getByRole('button', { name: 'Per portion' }).click();
  await expect(protein(page)).toHaveValue('4,5');
  await page.getByRole('button', { name: 'Spara' }).click();
  // On to logging, with the portion as its measure.
  await expect(page.getByRole('heading', { name: /Min bar/ })).toBeVisible();
  await expect(page.locator('.preview')).toContainText('300 kcal / 100 g');
  await page.getByLabel('Mått').selectOption('portion');
  await expect(page.locator('.preview')).toContainText('90 kcal');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(meal(page, 0).locator('.entry')).toContainText('90 kcal');
});

test('an own food from a database food, and removing a measure (M55)', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.getByRole('dialog').locator('.result', { hasText: 'Havregryn fullkorn' }).first().click();
  await page.getByRole('button', { name: 'Skapa eget utifrån detta' }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('Havregryn fullkorn (egen)');
  const was = await protein(page).inputValue();
  await kcal(page).fill('400');
  await page.getByRole('button', { name: 'Spara' }).click();
  await expect(page.getByRole('heading', { name: /Havregryn fullkorn/ })).toContainText('Eget');
  const top = page.locator('#app > :not([hidden]) > .sheet'); // the database food is still open under it
  await expect(top.locator('.preview')).toContainText('400 kcal / 100 g');
  await page.getByRole('button', { name: 'Redigera livsmedel' }).click();
  await expect(protein(page)).toHaveValue(was); // untouched values are kept
  await page.goBack();

  await top.getByRole('button', { name: '+ Eget mått' }).click();
  await top.getByLabel('Namn på måttet').fill('min skål');
  await top.getByLabel('Vikt (g)', { exact: true }).fill('45');
  await top.locator('.serving-form').getByRole('button', { name: 'Spara' }).click();
  await expect(top.getByLabel('Mått')).toHaveValue('min skål');
  const options = top.getByLabel('Mått').locator('option', { hasText: 'min skål' });
  await top.getByRole('button', { name: 'Ta bort måttet' }).click();
  await expect(options).toHaveCount(0);
  await expect(top.getByLabel('Mängd')).toHaveValue('45'); // the same weight, in grams
  await page.getByRole('button', { name: 'Ångra' }).click();
  await expect(options).toHaveCount(1);
  await top.getByLabel('Mått').selectOption('min skål');
  await top.getByRole('button', { name: 'Ta bort måttet' }).click();
  await expect(options).toHaveCount(0);
  await page.reload();
  // Gone for good, unlike the measures the copy brought with it.
  const stored = await page.evaluate(async () => {
    const req = indexedDB.open('iron-log');
    const db: IDBDatabase = await new Promise((ok, err) => ((req.onsuccess = () => ok(req.result)), (req.onerror = err)));
    const all = db.transaction('servings').objectStore('servings').getAll();
    return new Promise((ok) => (all.onsuccess = () => ok(JSON.stringify(all.result))));
  });
  expect(stored).not.toContain('min skål');
});

test('values keep what they were typed for, also before the weight is known (review #120)', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('Min gröt');
  await page.getByRole('button', { name: /Skapa eget livsmedel/ }).click();
  await kcal(page).fill('386');
  await protein(page).fill('10');
  await page.getByRole('button', { name: 'Spara' }).click();
  await page.getByRole('button', { name: 'Redigera livsmedel' }).click();
  // Stored values and a typed one, then the portion: all converted, none relabelled.
  await kcal(page).fill('400');
  await page.getByRole('button', { name: 'Per portion' }).click();
  await expect(kcal(page)).toHaveValue('');
  await page.getByLabel('Portionens vikt (g)').fill('30');
  await expect(kcal(page)).toHaveValue('120');
  await expect(protein(page)).toHaveValue('3');
  await page.getByRole('button', { name: 'Per 100 g' }).click();
  await expect(kcal(page)).toHaveValue('400');
  await expect(protein(page)).toHaveValue('10');

  // Typed per portion, then back without a weight: it can't be saved until the weight says what it means.
  await page.getByRole('button', { name: 'Per portion' }).click();
  await kcal(page).fill('90');
  await page.getByLabel('Portionens vikt (g)').fill('');
  await page.getByRole('button', { name: 'Per 100 g' }).click();
  await page.getByRole('button', { name: 'Spara' }).click();
  await expect(page.locator('.error-text', { hasText: 'Fyll i vad portionen väger' })).toBeVisible();
  await page.getByLabel('Portionens vikt (g)').fill('45');
  await expect(kcal(page)).toHaveValue('200');
  await page.getByRole('button', { name: 'Spara' }).click();
  await expect(page.locator('.preview')).toContainText('200 kcal / 100 g');
});

test('a removed measure: saved meals that used it open at the same weight (review #120)', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.getByRole('dialog').locator('.result', { hasText: 'Havregryn fullkorn' }).first().click();
  await page.getByRole('button', { name: '+ Eget mått' }).click();
  await page.getByLabel('Namn på måttet').fill('skål');
  await page.getByLabel('Vikt (g)', { exact: true }).fill('70');
  await page.locator('.serving-form').getByRole('button', { name: 'Spara' }).click();
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await meal(page, 0).getByRole('button', { name: /^Fler val för/ }).click();
  await meal(page, 0).getByRole('button', { name: 'Spara som måltid' }).click();
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await meal(page, 0).locator('.entry').first().click();
  await page.getByRole('button', { name: 'Ta bort måttet' }).click();
  await expect(page.getByLabel('Mängd')).toHaveValue('70');
  await page.goBack();
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
  await page.locator('.entry', { hasText: '1 livsmedel' }).click();
  await page.getByRole('dialog').locator('.entry', { hasText: 'Havregryn' }).click();
  await expect(page.getByLabel('Mängd')).toHaveValue('70');
  await expect(page.getByLabel('Mått')).toHaveValue('g');
});

test('the library: a filter once there are many, and removing right in the list (M61)', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.meal').first()).toBeVisible();
  const library = async () => {
    await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
    await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
  };
  const filter = page.getByPlaceholder('Sök bland dina');
  await library();
  await expect(page.getByRole('heading', { name: 'Mina livsmedel', exact: true })).toBeVisible();
  await expect(filter).toHaveCount(0); // nothing to search in
  await page.evaluate(async () => {
    const req = indexedDB.open('iron-log');
    const db: IDBDatabase = await new Promise((ok, err) => ((req.onsuccess = () => ok(req.result)), (req.onerror = err)));
    const tx = db.transaction(['customFoods', 'templates'], 'readwrite');
    for (let i = 0; i < 8; i++) tx.objectStore('customFoods').put({ ref: `custom:${i}`, sv: `Köttbullar ${i}`, en: null, per100g: [200], createdAt: i, updatedAt: i });
    tx.objectStore('templates').put({ id: 't', name: 'Söndagsfrukost', items: [], createdAt: 1, updatedAt: 1 });
    await new Promise((ok) => (tx.oncomplete = ok));
  });
  await page.reload();
  await expect(page.locator('.meal').first()).toBeVisible();
  await library();
  await filter.fill('SONDAG');
  await expect(page.locator('.entries .entry')).toHaveText([/Söndagsfrukost/]);
  await expect(page.getByRole('heading', { name: 'Mina livsmedel', exact: true })).toHaveCount(0);
  await filter.fill('finns inte');
  await expect(page.getByText('Inga träffar')).toBeVisible();
  await filter.fill('bullar 3');
  await page.getByRole('button', { name: 'Ta bort Köttbullar 3' }).click();
  await expect(page.getByText('Borttaget: Köttbullar 3')).toBeVisible();
  // Down to eight: the filter goes, and the rest shows.
  await expect(filter).toHaveCount(0);
  await expect(page.locator('.entries .entry')).toHaveCount(8);
  await page.getByRole('button', { name: 'Ångra' }).click();
  await expect(page.locator('.entries .entry')).toHaveText([/Köttbullar 3/]); // filtered as it was
});
