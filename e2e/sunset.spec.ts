import { expect, test, type Page } from '@playwright/test';

// M89: the day's energy as a sunset, and when meals were eaten.
test.use({ timezoneId: 'Europe/Stockholm' });
const meal = (page: Page, i: number) => page.locator('.meal').nth(i);
/** The sun's centre over the horizon and how far across it is, 0–1 of the drawing. */
const sun = (page: Page) =>
  page.locator('.sun').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const box = el.closest('svg')!.getBoundingClientRect();
    return { up: (box.bottom - (r.top + r.height / 2)) / box.height, across: (r.left + r.width / 2 - box.left) / box.width };
  });

async function log(page: Page, i: number, grams: string) {
  await meal(page, i).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.getByRole('dialog').locator('.result', { hasText: 'Havregryn fullkorn' }).first().click();
  await page.getByLabel('Mått', { exact: true }).selectOption('g');
  await page.getByLabel('Mängd', { exact: true }).fill(grams);
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('the sun rises at 0 kcal, stands high halfway and has set at the target', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  let s = await sun(page);
  expect(s.up).toBeCloseTo(0, 1);
  expect(s.across).toBeLessThan(0.12);
  await log(page, 0, '267'); // half of 2 000 kcal
  s = await sun(page);
  expect(s.up).toBeGreaterThan(0.7);
  expect(s.across).toBeCloseTo(0.5, 1);
  // At its highest, the glow still fades out below the header (review of #133).
  for (const width of [277, 360, 412, 460, 900]) {
    await page.setViewportSize({ width, height: 700 });
    const cut = await page.evaluate(() => document.querySelector('.sky')!.getBoundingClientRect().top - document.querySelector('.sky .turn')!.getBoundingClientRect().top);
    expect(cut, `${width}: glow cut off`).toBeLessThanOrEqual(0.5);
  }
  await log(page, 1, '400'); // past it
  s = await sun(page);
  expect(s.up).toBeCloseTo(0, 1);
  expect(s.across).toBeGreaterThan(0.88);
});

test('a meal says when it was eaten; an empty one when it usually is', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+02:00`);
  await page.clock.setFixedTime(at('2026-10-12', '07:42'));
  await page.goto('./');
  const entries = ['2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09'].map((date, i) => ({
    id: date, date, meal: 'dinner', foodRef: 'slv:702', grams: 40 + i * 30, createdAt: at(date, `18:3${i}`).getTime(),
  }));
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
  const reloaded = page.waitForEvent('load');
  await page.getByLabel('Importera säkerhetskopia').setInputFiles({
    name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'iron-log-backup', version: 1, entries })),
  });
  await reloaded;
  await expect(meal(page, 2).locator('.meal-title')).toContainText('brukar bli runt 18:30');
  await expect(meal(page, 1).locator('.meal-title')).toHaveText('Lunch'); // no history: nothing said
  await log(page, 0, '100');
  await expect(meal(page, 0).locator('.meal-title')).toContainText('07:42 · 375 kcal');
});

test('no sideways scrolling, and the number clears the sun, on small and wide screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await log(page, 0, '300');
  for (const width of [277, 320, 360, 412, 900]) {
    await page.setViewportSize({ width, height: 700 });
    const m = await page.evaluate(() => {
      const s = document.querySelector('.sun')!.getBoundingClientRect();
      const n = document.querySelector('.hero-num')!.getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth - innerWidth, gap: n.top + n.height * 0.14 - s.bottom }; // digits start a little into the line
    });
    expect(m.wide, `${width}`).toBeLessThanOrEqual(0);
    expect(m.gap, `${width}: from the sun to the digits`).toBeGreaterThanOrEqual(0);
  }
});
