import { expect, test, type Page } from '@playwright/test';

const meal = (page: Page, i: number) => page.locator('.meal').nth(i);

test('adding several foods (M75): "+" logs the shown amount and stays, with Ångra; an entry moves to another meal', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('./');
  // White bread (slv:202) usually 80 g, oats (slv:702) usually 60 g.
  const usage = [
    { foodRef: 'slv:202', count: 5, lastUsed: 3000, lastGrams: 80 },
    { foodRef: 'slv:702', count: 5, lastUsed: 2000, lastGrams: 60 },
  ];
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
  const reloaded = page.waitForEvent('load', { timeout: 15_000 });
  await page.getByLabel('Importera säkerhetskopia').setInputFiles({
    name: 'usage.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'iron-log-backup', version: 1, entries: [], usage })),
  });
  await reloaded;

  await meal(page, 1).getByRole('button', { name: /Lägg till/ }).click();
  // "+" adds the amount the row shows and stays in the search.
  await expect(page.locator('.result', { hasText: /^Bröd vitt/ }).first()).toContainText('80 g');
  await page.getByRole('button', { name: /^Lägg till Bröd vitt.*, 80 g$/ }).click();
  await page.getByRole('button', { name: /^Lägg till Havregryn fullkorn, 60 g$/ }).click();
  const bar = page.locator('.done-bar');
  await expect(bar).toContainText('Tillagt: 2 livsmedel');
  // A search result too; Ångra takes back only the last one.
  await page.getByPlaceholder(/Sök livsmedel/).fill('banan');
  await page.getByRole('button', { name: 'Lägg till Banan, 1 st' }).click();
  await expect(bar).toContainText('Tillagt: 3 livsmedel');
  await page.locator('.toast').getByRole('button', { name: 'Ångra' }).click();
  await expect(bar).toContainText('Tillagt: 2 livsmedel');
  // Adding with another amount from the food's own screen returns to the search.
  await page.locator('.result', { hasText: /^Banan/ }).first().click();
  await page.getByLabel('Mängd', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(bar).toContainText('Tillagt: 3 livsmedel');
  await bar.getByRole('button', { name: 'Klar' }).click();

  const lunch = meal(page, 1).locator('.entry');
  await expect(lunch).toHaveCount(3);
  await expect(lunch.filter({ hasText: /Bröd vitt/ })).toContainText('80 g');
  await expect(lunch.filter({ hasText: /Havregryn/ })).toContainText('60 g');

  // Moving an entry: its meal (and date) on its own screen.
  await lunch.filter({ hasText: /Havregryn/ }).click();
  await page.getByLabel('Måltid').selectOption('dinner');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(meal(page, 1).locator('.entry')).toHaveCount(2);
  await expect(meal(page, 2).locator('.entry', { hasText: /Havregryn/ })).toContainText('60 g');
});

test('"+" in the tab bar (M75): from any tab, to the meal of the hour, with what is usually eaten then', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T17:40:00'));
  await page.goto('./');
  const day = (n: number) => `2026-12-${String(16 - n).padStart(2, '0')}`;
  const entries = [1, 2, 3].flatMap((n) => [
    { id: `d${n}`, date: day(n), meal: 'dinner', foodRef: 'slv:846', grams: 180, createdAt: n },
    { id: `b${n}`, date: day(n), meal: 'breakfast', foodRef: 'slv:702', grams: 60, createdAt: n },
  ]);
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
  page.on('dialog', (d) => d.accept());
  const reloaded = page.waitForEvent('load', { timeout: 15_000 });
  await page.getByLabel('Importera säkerhetskopia').setInputFiles({
    name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'iron-log-backup', version: 1, entries })),
  });
  await reloaded;

  await page.getByRole('button', { name: 'Kropp', exact: true }).click();
  await page.getByRole('button', { name: 'Logga mat' }).click();
  const meals = page.getByRole('group', { name: 'Måltid' });
  await expect(meals.getByRole('button', { name: 'Middag' })).toHaveAttribute('aria-pressed', 'true');
  const often = page.locator('h3:has-text("Ofta till") + .results');
  await expect(often).toContainText('Pasta kokt');
  await expect(often).not.toContainText('Havregryn');
  // Another meal: its own habits.
  await meals.getByRole('button', { name: 'Frukost' }).click();
  await expect(often).toContainText('Havregryn');
  await page.getByRole('button', { name: /^Lägg till Havregryn/ }).click();
  await page.getByRole('button', { name: 'Klar', exact: true }).click();
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await expect(meal(page, 0).locator('.entry')).toContainText(/Havregryn.*60 g/);
});

test('a row opens at the amount it shows (M75): the meal\'s own, not the usual over all meals', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T07:40:00'));
  await page.goto('./');
  const day = (n: number) => `2026-12-${String(16 - n).padStart(2, '0')}`;
  // Oats: 60 g at breakfast, but mostly (and last) 200 g at dinner.
  const entries = [1, 2, 3, 4, 5].flatMap((n) => [
    ...(n <= 2 ? [{ id: `b${n}`, date: day(n), meal: 'breakfast', foodRef: 'slv:702', grams: 60, createdAt: 100 - n * 10 }] : []),
    { id: `d${n}`, date: day(n), meal: 'dinner', foodRef: 'slv:702', grams: 200, createdAt: 105 - n * 10 },
  ]);
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
  page.on('dialog', (d) => d.accept());
  const reloaded = page.waitForEvent('load', { timeout: 15_000 });
  await page.getByLabel('Importera säkerhetskopia').setInputFiles({
    name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'iron-log-backup', version: 1, entries })),
  });
  await reloaded;
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  const often = page.locator('h3:has-text("Ofta till") + .results .result');
  // By name the usual amount over all meals is 200 g: the two differ, so the row's must be handed on.
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn fullkorn');
  await expect(page.locator('.result', { hasText: /^Havregryn fullkorn/ }).first()).toContainText('200 g');
  await page.getByPlaceholder(/Sök livsmedel/).fill('');
  await expect(often.first()).toContainText(/Havregryn.*60 g/);
  await often.first().click();
  await expect(page.getByLabel('Mängd', { exact: true })).toHaveValue('60');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(meal(page, 0).locator('.entry')).toContainText(/Havregryn.*60 g/);
});

for (const [title, scoop, shown, grams] of [
  ['corrected since: its weight of today', 50, /1 skopa · 188 kcal/, '1'],
  ['gone: the grams', null, /60 g · 225 kcal/, '60'],
] as const) {
  test(`a habit logged in a measure that is ${title} (M75)`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T07:40:00'));
    await page.goto('./');
    const entries = [1, 2, 3].map((n) => ({ id: `b${n}`, date: `2026-12-1${6 - n}`, meal: 'breakfast', foodRef: 'slv:702', grams: 60, unit: 'skopa', qty: 1, createdAt: n }));
    const servings = scoop ? [{ foodRef: 'slv:702', servings: [{ name: 'skopa', g: scoop }] }] : [];
    await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
    await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
    page.on('dialog', (d) => d.accept());
    const reloaded = page.waitForEvent('load', { timeout: 15_000 });
    await page.getByLabel('Importera säkerhetskopia').setInputFiles({
      name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'iron-log-backup', version: 1, entries, servings })),
    });
    await reloaded;
    // The row, the food's own screen and "+" agree.
    await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
    const often = page.locator('h3:has-text("Ofta till") + .results');
    await expect(often).toContainText(shown);
    await often.locator('.result').click();
    await expect(page.getByLabel('Mängd', { exact: true })).toHaveValue(grams);
    await expect(page.getByRole('button', { name: 'Lägg till', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: /Tillbaka/ }).click();
    await often.getByRole('button', { name: /^Lägg till Havregryn/ }).click();
    await page.getByRole('button', { name: 'Klar', exact: true }).click();
    await expect(meal(page, 0).locator('.entry')).toContainText(scoop ? /1 skopa\s*188 kcal/ : /60 g\s*225 kcal/);
  });
}

test('someone new gets everyday foods to start from; offal comes after ordinary cuts (M75)', async ({ page }) => {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await expect(page.locator('h3:has-text("Vanliga livsmedel") + .results')).toContainText('Havregryn fullkorn');
  await page.getByPlaceholder(/Sök livsmedel/).fill('kyckling');
  await expect(page.locator('.result').first()).toContainText(/Kyckling/);
  const names = await page.locator('.result .entry-name').allInnerTexts();
  const at = (re: RegExp) => names.findIndex((n) => re.test(n));
  expect(at(/lår/)).toBeLessThan(at(/lever|hjärta|mage/) < 0 ? Infinity : at(/lever|hjärta|mage/));
});
