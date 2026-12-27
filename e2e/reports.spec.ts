import { expect, test, type Page } from '@playwright/test';

const meal = (page: Page, i: number) => page.locator('.meal').nth(i);

async function logGrams(page: Page, query: string, result: RegExp, grams: string) {
  await meal(page, 1).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill(query);
  await page.locator('.result', { hasText: result }).first().click();
  await page.getByLabel('Mått', { exact: true }).selectOption('g');
  await page.getByLabel('Mängd', { exact: true }).fill(grams);
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(page.getByRole('button', { name: /Idag|Igår|\d/ }).first()).toBeVisible();
}

test('7-day averages, gaps, top sources and streak', async ({ page }) => {
  await page.goto('./');
  // Yesterday: oats; today: oats + bread.
  await page.getByRole('button', { name: 'Föregående dag' }).click();
  await logGrams(page, 'havregryn', /^Havregryn fullkorn/, '100');
  await page.getByRole('button', { name: 'Nästa dag' }).click();
  await logGrams(page, 'havregryn', /^Havregryn fullkorn/, '100');
  await logGrams(page, 'rågsikt', /^Bröd rågsikt fibrer ca 4%/, '80');

  await page.getByRole('button', { name: 'Näringsämnen', exact: true }).click();
  await expect(page.getByText('Du har loggat 2 dagar i rad.')).toBeVisible();

  // 7 days: average over the 2 logged days (not 7).
  await page.getByRole('button', { name: '7 dagar' }).click();
  await expect(page.getByText(/2 av 7 dagar har något loggat/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Att tänka på' })).toBeVisible();
  await expect(page.locator('.card', { hasText: 'Att tänka på' })).toContainText(/Under 70 % av målet.*Vitamin C/);

  // Tap a nutrient: its top sources over the period.
  await page.locator('.group summary', { hasText: 'Kolhydrater' }).click(); // groups fold away (M43)
  await page.locator('.bar-btn', { hasText: 'Fibrer' }).click();
  await expect(page.getByRole('heading', { name: 'Fibrer', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Största källor' })).toBeVisible();
  await expect(page.getByRole('dialog')).not.toContainText(/\d{4}-\d\d-\d\d/); // days in words, not raw dates
  // Nutrient detail: target and the richest foods in the database.
  // No profile (M65): the standard target covers women and men (men's 35 g).
  await expect(page.getByRole('dialog')).toContainText('Mål: ≥ 35 g');
  await expect(page.getByRole('heading', { name: 'Rikast i livsmedelsdatabasen' })).toBeVisible();
  await expect(page.getByRole('dialog').locator('.entries').last().locator('.entry')).toHaveCount(10);
  const rows = page.locator('.contrib');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Havregryn fullkorn'); // 20 g fibre from 200 g oats

  // One of the richest, never logged: it opens, and asks for the meal since no search was used (M78 review).
  const rich = page.getByRole('dialog').locator('.entries').last().locator('.entry').first();
  await rich.click();
  const meals = page.getByLabel('Måltid');
  await meals.selectOption('dinner');
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await expect(meal(page, 2).locator('.entry')).toHaveCount(1);
});
