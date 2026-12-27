import { expect, test, type Page } from '@playwright/test';

async function logOats(page: Page, mealIdx: number, grams: string) {
  await page.locator('.meal').nth(mealIdx).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.getByRole('dialog').locator('.result', { hasText: 'Havregryn fullkorn' }).first().click();
  await page.getByLabel('Mått', { exact: true }).selectOption('g');
  await page.getByLabel('Mängd', { exact: true }).fill(grams);
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('calories remaining (M63): what is left, then how far over, in plain words; protein against its target', async ({ page }) => {
  await page.goto('./');
  // Nothing logged: the whole target is left; protein 0 of 50 g (10 E% of 2 000 kcal, NNR 2023).
  await expect(page.locator('.hero p')).toHaveText(/^2\s000 kcal kvar av 2\s000$/);
  await expect(page.locator('.macro.m-protein .macro-val')).toHaveText('0 / 50 g');

  // 100 g oats = 375 kcal (Livsmedelsverket).
  await logOats(page, 0, '100');
  await expect(page.locator('.hero p')).toHaveText(/^1\s625 kcal kvar av 2\s000$/);
  // 100 g oats: 9.5 g protein, 64.1 g carbohydrates (Livsmedelsverket). Only protein shows its target.
  await expect(page.locator('.macro.m-protein .macro-val')).toHaveText('10 / 50 g');
  await expect(page.locator('.macro.m-carbs .macro-val')).toHaveText('64 g');

  // Past the target: how far over, not a negative number.
  await logOats(page, 2, '500');
  await expect(page.locator('.hero p')).toHaveText(/^250 kcal över målet på 2\s000$/);

  // A day gone by has nothing left to eat (M61).
  await page.getByRole('button', { name: 'Föregående dag' }).click();
  await expect(page.locator('.hero p')).toHaveText(/^2\s000 kcal under målet på 2\s000$/);
});
