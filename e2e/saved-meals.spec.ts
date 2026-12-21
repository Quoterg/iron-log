import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
});

const meal = (page: Page, i: number) => page.locator('.meal').nth(i);

test('M54: build and edit a saved meal in Settings; copy a past meal to today with one item unticked', async ({ page }) => {
  await page.goto('./');

  // Create a saved meal from Settings.
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
  await page.getByRole('button', { name: '+ Skapa måltid' }).click();
  await page.getByLabel('Namn', { exact: true }).fill('Min frukost');
  await page.getByRole('button', { name: '+ Lägg till livsmedel' }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.locator('.result').first().click();
  await page.getByLabel('Mått', { exact: true }).selectOption('g');
  await page.getByLabel('Mängd').fill('50');
  await page.getByRole('button', { name: 'Lägg till i måltiden' }).click();
  await expect(page.locator('.ingredient .entry')).toContainText(/50 g/);

  // Edit the amount.
  await page.locator('.ingredient .entry').first().click();
  await page.getByLabel('Mängd').fill('70');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.locator('.ingredient .entry')).toContainText(/70 g/);
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(page.locator('.entry', { hasText: 'Min frukost' })).toBeVisible();

  // Log two foods yesterday, copy the meal to today without the second one.
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await page.getByRole('button', { name: /Föregående dag|Igår/ }).first().click();
  for (const [q, g] of [['havregryn', '40'], ['mjölk', '200']]) {
    await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
    await page.getByPlaceholder(/Sök livsmedel/).fill(q);
    await page.locator('.result').first().click();
    await page.getByLabel('Mått', { exact: true }).selectOption('g');
    await page.getByLabel('Mängd').fill(g);
    await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  }
  await meal(page, 0).getByRole('button', { name: /^Fler val för/ }).click();
  await meal(page, 0).getByRole('button', { name: 'Kopiera måltid' }).click();
  await expect(page.getByRole('button', { name: /^Kopiera 2 / })).toBeVisible();
  await page.getByRole('checkbox').nth(1).uncheck();
  await expect(page.getByRole('button', { name: /^Kopiera 1 / })).toBeVisible();
  await page.getByRole('button', { name: /^Kopiera 1 / }).click();
  await expect(meal(page, 0).locator('.entry')).toHaveCount(1);
  await expect(meal(page, 0).locator('.entry')).toContainText(/Havregryn.*40 g/);
});
