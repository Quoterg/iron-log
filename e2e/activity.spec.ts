import { expect, test, type Page } from '@playwright/test';

const card = (page: Page, title: string) => page.locator('section.card', { has: page.getByRole('heading', { name: title, exact: true }) });

test('log exercise and water; optionally add burned energy to the target', async ({ page }) => {
  await page.goto('./');
  // Weight in the profile for the estimate.
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Profil & mål' }).click();
  const w = page.getByLabel('Vikt (kg)', { exact: true });
  await w.fill('70');
  await w.blur();
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();

  // Running 10 km/h for 30 min at 70 kg: (9.8 − 1) × 70 × 0.5 = 308 kcal.
  await page.getByRole('button', { name: '+ Aktivitet' }).click(); // a card once used (M42)
  await page.getByLabel('Aktivitet', { exact: true }).selectOption('run10');
  await page.getByRole('button', { name: '30 min', exact: true }).click();
  await expect(page.locator('.preview')).toContainText('308 kcal');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(card(page, 'Aktivitet')).toContainText(/Löpning, 10 km\/h.*30 min.*308 kcal/);
  await expect(page.locator('.summary')).toContainText('kvar av 2 000');

  // Water: the first 2 dl from "Mer att logga" (the card appears once used, M42), then +5 dl −2 dl = 0,5 l.
  await expect(card(page, 'Vatten')).toHaveCount(0);
  await page.getByRole('button', { name: '+2 dl vatten' }).click();
  const water = card(page, 'Vatten');
  await water.getByRole('button', { name: '+5 dl' }).click();
  await water.getByRole('button', { name: '−2 dl' }).click();
  await expect(water).toContainText('0,5 l');

  // Add burned energy to the target.
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Energimål' }).click();
  await page.getByLabel(/Lägg till förbränd energi/).check();
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await expect(page.locator('.summary')).toContainText('kvar av 2 308');
  await expect(page.locator('.summary')).toContainText('Målet inkluderar 308 kcal från aktivitet.');

  // Tap it to change it (M60): 45 min = 462 kcal, in the row and in the target.
  await card(page, 'Aktivitet').locator('.entry').click();
  await expect(page.getByLabel('Aktivitet', { exact: true })).toHaveValue('run10');
  await expect(page.getByLabel('Minuter')).toHaveValue('30');
  await page.getByLabel('Minuter').fill('45');
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await expect(card(page, 'Aktivitet').locator('.entry')).toHaveCount(1);
  await expect(card(page, 'Aktivitet')).toContainText(/45 min.*462 kcal/);
  await expect(page.locator('.summary')).toContainText('kvar av 2 462');

  // The day after, the same session is a chip and "Lägg till".
  await page.getByRole('button', { name: 'Nästa dag' }).click();
  await page.getByRole('button', { name: '+ Aktivitet' }).click();
  await page.getByRole('button', { name: 'Löpning, 10 km/h · 45 min' }).click();
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(card(page, 'Aktivitet')).toContainText(/Löpning, 10 km\/h.*45 min.*462 kcal/);
  await page.getByRole('button', { name: 'Föregående dag' }).click();

  // Persists; removing the activity takes it out of the target.
  await page.reload();
  await expect(water).toContainText('0,5 l');
  await card(page, 'Aktivitet').getByRole('button', { name: /Ta bort/ }).click();
  await expect(page.locator('.summary')).toContainText('kvar av 2 000');
});
