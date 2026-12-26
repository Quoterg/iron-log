import { expect, test, type Page } from '@playwright/test';

// M80: the app moves and answers as an Android app does.
const tab = (page: Page, name: string) => page.locator('nav.tabs').getByRole('button', { name, exact: true });
const heading = (page: Page) => page.locator('header.top h1');
const depth = (page: Page) => page.evaluate(() => history.state as { depth: number; tab?: boolean });

test('back: from a sheet to its tab, from a tab to the diary, and the diary is the first step', async ({ page }) => {
  await page.goto('./');
  await tab(page, 'Kropp').click();
  await expect(heading(page)).toHaveText('Kropp');
  await tab(page, 'Inställningar').click(); // tab to tab: no extra step
  await page.locator('.settings-menu .entry', { hasText: 'Profil & mål' }).click();
  await expect(page.locator('.page-head h2')).toHaveText('Profil & mål');
  await page.goBack();
  await expect(page.locator('.settings-menu')).toBeVisible();
  await tab(page, 'Logga mat').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Inställningar');
  await page.goBack();
  await expect(page.locator('.meal').first()).toBeVisible();
  expect(await depth(page)).toEqual({ depth: 0 }); // the next back leaves the app
});

test('quick taps while the history catches up end where the last tap says', async ({ page }) => {
  await page.goto('./');
  await tab(page, 'Inställningar').click();
  await page.locator('.settings-menu .entry', { hasText: 'Profil & mål' }).click();
  await expect(page.locator('.page-head')).toBeVisible();
  // All in one go, faster than any finger: the diary, then a sheet.
  await page.evaluate(() => {
    const tabs = document.querySelectorAll<HTMLElement>('nav.tabs button');
    tabs[0].click();
    tabs[2].click();
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => depth(page)).toEqual({ depth: 1, tab: false });
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.meal').first()).toBeVisible();
  await expect.poll(() => depth(page)).toEqual({ depth: 0 });
  // The diary and at once another tab.
  await tab(page, 'Kropp').click();
  await page.evaluate(() => {
    const tabs = document.querySelectorAll<HTMLElement>('nav.tabs button');
    tabs[0].click();
    tabs[4].click();
  });
  await expect(heading(page)).toHaveText('Inställningar');
  await expect.poll(async () => (await depth(page)).tab).toBe(true);
  await page.goBack();
  await expect(page.locator('.meal').first()).toBeVisible();
});

test('each tab keeps its own place; the tab shown goes to its top', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.meal').first()).toBeVisible();
  await page.evaluate(() => scrollTo(0, 200));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  const y = await page.evaluate(() => scrollY);
  await tab(page, 'Inställningar').click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await tab(page, 'Dagbok').click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  await tab(page, 'Dagbok').click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test('a swipe changes the day; scrolling, the edges and short moves do not', async ({ page }) => {
  await page.goto('./');
  const day = page.locator('.datenav .date');
  await expect(day).toHaveText('Idag');
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x1: number, y1: number, x2: number, y2: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y: y2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await swipe(5, 300, 200, 300); // Android's own back gesture
  await swipe(150, 300, 190, 300);
  await swipe(150, 300, 240, 420);
  await expect(day).toHaveText('Idag');
  await swipe(120, 300, 280, 305);
  await expect(day).toHaveText('Igår');
  await swipe(280, 300, 120, 305);
  await expect(day).toHaveText('Idag');
});
