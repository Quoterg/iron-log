import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const meal = (page: Page, i: number) => page.locator('.meal').nth(i);
const rows = (page: Page, i: number) => meal(page, i).locator('.entry');
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Markera flera' });
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** A real finger: down, maybe moved, up. */
async function finger(page: Page, el: Locator, ms: number, dy = 0) {
  const b = (await el.boundingBox())!;
  const [x, y] = [b.x + b.width / 3, b.y + b.height / 2];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  if (dy) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy }] });
  await page.waitForTimeout(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  const entries = [
    { id: 'b1', date: today(), meal: 'breakfast', foodRef: 'slv:702', grams: 60, createdAt: 1 },
    { id: 'b2', date: today(), meal: 'breakfast', foodRef: 'slv:553', grams: 120, createdAt: 2 },
    { id: 'b3', date: today(), meal: 'breakfast', foodRef: 'slv:565', grams: 75, createdAt: 3 },
    { id: 'l1', date: today(), meal: 'lunch', foodRef: 'slv:702', grams: 80, createdAt: 4 },
  ];
  page.on('dialog', (d) => void d.accept());
  await tab(page, 'Inställningar');
  await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
  const reloaded = page.waitForEvent('load', { timeout: 15_000 });
  await page.getByLabel('Importera säkerhetskopia').setInputFiles({
    name: 'h.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'iron-log-backup', version: 1, entries })),
  });
  await reloaded;
  await tab(page, 'Dagbok');
  await expect(rows(page, 0)).toHaveCount(3);
});

test('holding a logged food marks it, taps mark more, and they are deleted together, undoable (M88)', async ({ page }) => {
  await finger(page, rows(page, 0).nth(0), 700);
  await expect(bar(page)).toContainText('1 markerade');
  await expect(page.locator('.sheet')).toHaveCount(0); // letting go is not a tap
  await expect(rows(page, 0).nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('nav.tabs')).toBeHidden();

  await rows(page, 0).nth(2).tap();
  await expect(bar(page)).toContainText('2 markerade');
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([]);
  await bar(page).getByRole('button', { name: 'Ta bort' }).click();
  await expect(rows(page, 0)).toHaveCount(1);
  await expect(rows(page, 1)).toHaveCount(1);
  await expect(bar(page)).toHaveCount(0);
  await expect(page.locator('nav.tabs')).toBeVisible();
  await expect(page.locator('.toast')).toContainText('2 livsmedel togs bort');
  await page.locator('.toast').getByRole('button', { name: 'Ångra' }).click();
  await expect(rows(page, 0)).toHaveCount(3);
});

test('marking ends with back, the ×, unmarking the last one, or opening something; a tap then opens the food again (M88)', async ({ page }) => {
  const first = rows(page, 0).nth(0);
  await finger(page, first, 700);
  await expect(bar(page)).toBeVisible();
  await page.goBack();
  await expect(bar(page)).toHaveCount(0);
  await expect(rows(page, 0)).toHaveCount(3);

  await finger(page, first, 700);
  await bar(page).getByRole('button', { name: 'Avbryt' }).click();
  await expect(bar(page)).toHaveCount(0);

  await finger(page, first, 700);
  await first.tap();
  await expect(bar(page)).toHaveCount(0);

  // Opened from marking: one back closes it, and the diary isn't marking any more.
  await finger(page, first, 700);
  await page.getByRole('button', { name: 'Lägg till: Lunch' }).click();
  await expect(page.locator('.sheet')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(bar(page)).toHaveCount(0);

  await first.tap();
  await expect(page.locator('.sheet')).toBeVisible();
});

test('a finger that scrolls marks nothing; the meal menu marks without holding (M88)', async ({ page }) => {
  await finger(page, rows(page, 0).nth(1), 700, -60);
  await expect(bar(page)).toHaveCount(0);
  await meal(page, 0).getByRole('button', { name: /^Fler val för/ }).click();
  await meal(page, 0).getByRole('button', { name: 'Markera flera' }).click();
  await expect(bar(page).getByRole('button', { name: 'Ta bort' })).toBeDisabled();
  await rows(page, 0).nth(1).click();
  await bar(page).getByRole('button', { name: 'Ta bort' }).click();
  await expect(rows(page, 0)).toHaveCount(2);
  await page.reload();
  await expect(rows(page, 0)).toHaveCount(2);
});
