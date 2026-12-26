import { expect, test, type Page } from '@playwright/test';

const settingsTab = (page: Page) => page.getByRole('button', { name: 'Inställningar', exact: true }).click();
const meal = (page: Page, i: number) => page.locator('.meal').nth(i);

async function addIngredient(page: Page, query: string, result: RegExp, unit: string, amount: string) {
  await page.getByRole('button', { name: /Lägg till ingrediens/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill(query);
  await page.locator('.result', { hasText: result }).first().click();
  await page.getByLabel('Mått', { exact: true }).selectOption(unit);
  await page.getByLabel('Mängd', { exact: true }).fill(amount);
  await page.getByRole('button', { name: 'Lägg till i receptet' }).click();
}

test('create a recipe, edit an ingredient, set cooked weight, and log a portion', async ({ page }) => {
  await page.goto('./');
  await settingsTab(page);
  await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
  await page.getByRole('button', { name: '+ Skapa recept' }).click();
  await page.getByLabel('Namn', { exact: true }).fill('Gröt');
  const servings = page.getByLabel('Antal portioner');
  await servings.fill('2');
  await servings.blur();

  // 100 g oats (375 kcal/100 g) + 4 dl milk (4 × 103 g, 60 kcal/100 g) = 622 kcal, 512 g.
  await addIngredient(page, 'havregryn', /^Havregryn fullkorn/, 'g', '100');
  await addIngredient(page, 'mjölk', /^Mjölk fett 3%/, 'dl', '4');
  const rows = page.locator('.ingredient');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('4 dl');
  await expect(page.locator('.preview')).toContainText('311 kcal · 256 g');

  // Edit the milk to 3 dl → (375 + 185.4) / 2 = 280 kcal per portion.
  await rows.nth(1).locator('.entry').click();
  await expect(page.getByLabel('Mängd', { exact: true })).toHaveValue('4');
  await page.getByLabel('Mängd', { exact: true }).fill('3');
  await page.getByRole('button', { name: 'Lägg till i receptet' }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('3 dl');
  await expect(page.locator('.preview')).toContainText('280 kcal');

  // Cooked weight 400 g: same energy per portion, now 200 g each.
  const cooked = page.getByLabel(/Vikt efter tillagning/);
  await cooked.fill('400');
  await cooked.blur();
  await expect(page.locator('.preview')).toContainText('280 kcal · 200 g');

  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Gröt/ })).toContainText('280 kcal / portion');

  // Log one portion from the diary search.
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('gröt');
  await page.locator('.result', { hasText: 'Recept' }).first().click();
  await expect(page.getByLabel('Mått', { exact: true })).toHaveValue('portion');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(meal(page, 0).locator('.entry')).toContainText(/Gröt.*1 portion.*280 kcal/);

  // The recipe can be opened for editing from the logged entry.
  await meal(page, 0).locator('.entry').click();
  await page.getByRole('button', { name: 'Redigera recept' }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('Gröt');
  await expect(page.locator('.ingredient')).toHaveCount(2);

  // Editing the recipe doesn't change the day already logged.
  await page.getByLabel('Antal portioner').fill('1');
  await page.getByLabel('Antal portioner').blur();
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await page.getByRole('button', { name: /Tillbaka/ }).click();
  await expect(meal(page, 0).locator('.entry')).toContainText(/Gröt.*280 kcal/);
});

test('an unsaved draft can be restored or discarded; ingredients cannot be recipes', async ({ page }) => {
  await page.goto('./');
  await settingsTab(page);
  await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
  await page.getByRole('button', { name: '+ Skapa recept' }).click();
  await page.getByLabel('Namn', { exact: true }).fill('Halvfärdig');
  await page.getByRole('button', { name: /Tillbaka/ }).click();
  await page.getByRole('button', { name: '+ Skapa recept' }).click();
  // Starts empty, but offers the unsaved draft.
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Återställ' }).click();
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('Halvfärdig');
  await page.getByRole('button', { name: /Tillbaka/ }).click();
  await page.getByRole('button', { name: '+ Skapa recept' }).click();
  await page.getByRole('button', { name: 'Kasta' }).click();
  await expect(page.getByText(/osparat utkast/)).toHaveCount(0);
  await expect(page.getByLabel('Namn', { exact: true })).toHaveValue('');

  // Ingredient search leaves out recipes (here: the SLV food "Gröt" is fine, recipes are not).
  await page.getByRole('button', { name: /Lägg till ingrediens/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('gröt');
  await expect(page.locator('.result').first()).toBeVisible();
  await expect(page.locator('.result', { hasText: 'Recept' })).toHaveCount(0);
  await page.getByRole('button', { name: /Tillbaka/ }).click();
  // Saving needs a name and an ingredient.
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.getByText('Ange ett namn.')).toBeVisible();
  await expect(page.getByText('Lägg till minst en ingrediens.')).toBeVisible();
});

test('a recipe can be deleted from the list in Settings and from its food screen (M41); logged days keep it', async ({ page }) => {
  page.on('dialog', () => {
    throw new Error('no browser dialogs');
  });
  await page.goto('./');
  const create = async (name: string) => {
    await settingsTab(page);
    await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
    await page.getByRole('button', { name: '+ Skapa recept' }).click();
    await page.getByLabel('Namn', { exact: true }).fill(name);
    await addIngredient(page, 'havregryn', /^Havregryn fullkorn/, 'g', '100');
    await page.getByRole('button', { name: 'Spara', exact: true }).click();
    await expect(page.locator('.entry', { hasText: name })).toBeVisible();
  };
  await create('Gröt A');
  await create('Gröt B');

  // From the list: the × next to it, no need to open the editor.
  await page.getByRole('button', { name: 'Ta bort Gröt A' }).click();
  await expect(page.locator('.entry', { hasText: 'Gröt A' })).toHaveCount(0);
  // Nothing is asked first (M56): Ångra brings it back.
  await page.locator('.toast', { hasText: 'Borttaget: Gröt A' }).getByRole('button', { name: 'Ångra' }).click();
  await expect(page.locator('.entry', { hasText: 'Gröt A' })).toBeVisible();
  await page.getByRole('button', { name: 'Ta bort Gröt A' }).click();
  await expect(page.locator('.entry', { hasText: 'Gröt A' })).toHaveCount(0);
  await expect(page.locator('.entry', { hasText: 'Gröt B' })).toBeVisible();

  // Log Gröt B, then delete the recipe from its food screen: gone from search, still in the diary.
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('gröt b');
  await page.locator('.result', { hasText: 'Gröt B' }).first().click();
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await meal(page, 0).locator('.entry', { hasText: 'Gröt B' }).click();
  await page.getByRole('button', { name: 'Ta bort receptet' }).click();
  await expect(meal(page, 0).locator('.entry', { hasText: 'Gröt B' })).toBeVisible();
  await meal(page, 1).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('gröt b');
  await expect(page.locator('.result', { hasText: 'Gröt B' })).toHaveCount(0);
});

test('a recipe from a logged meal, and from a pasted ingredient list (M56)', async ({ page }) => {
  await page.goto('./');
  await meal(page, 2).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('ägg kokt');
  await page.locator('.result', { hasText: /^Ägg kokt/ }).first().click();
  await page.getByLabel('Mängd', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await meal(page, 2).getByRole('button', { name: /^Fler val för/ }).click();
  await meal(page, 2).getByRole('button', { name: 'Skapa recept' }).click();
  const rows = page.locator('.ingredient');
  await expect(rows).toHaveCount(1);
  // Each ingredient with its energy, so a wrong unit shows.
  await expect(rows.first()).toContainText(/Ägg kokt.*2 st · 1\d\d kcal/);

  // Pasted: understood line by line, shown before anything is added.
  await page.getByRole('button', { name: 'Klistra in ingredienser' }).click();
  await page.getByLabel('En ingrediens per rad').fill('Gryta:\n400 g kycklingfilé\n2 dl kokosmjölk\n½ xyzzyplugh\n1 banan');
  const lines = page.locator('.paste li');
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(0)).toContainText('400 g kycklingfilé → 400 g');
  await expect(lines.nth(2)).toContainText('hittades inte');
  await expect(lines.nth(3)).toContainText('1 banan → 1 st');
  await lines.nth(3).getByRole('checkbox').uncheck();
  // Correcting another line keeps what was unticked, and looks up only that line.
  await page.getByLabel('En ingrediens per rad').fill('Gryta:\n400 g kycklingfilé\n3 dl kokosmjölk\n½ xyzzyplugh\n1 banan');
  await expect(lines.nth(1)).toContainText('3 dl kokosmjölk');
  await expect(lines.nth(3).getByRole('checkbox')).not.toBeChecked();
  await page.getByRole('button', { name: 'Lägg till 2 i receptet' }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText(/^Kyckling.*400 g/);
  await page.getByLabel('Namn', { exact: true }).fill('Äggryta');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The meal is as it was; the recipe can be logged.
  await expect(meal(page, 2).locator('.entry')).toHaveCount(1);
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('äggryta');
  await expect(page.locator('.result', { hasText: 'Äggryta' })).toContainText('1 portion');
});
