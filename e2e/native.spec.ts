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

test('a tab never opens at another page\'s place (review #118)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 420 });
  // A slow phone: the step back lands after the new tab is drawn.
  await page.addInitScript(() => {
    const go = history.go.bind(history);
    history.go = (n) => void setTimeout(() => go(n), 100);
  });
  await page.goto('./');
  // Not Playwright's click, which first scrolls the list itself.
  const tapLast = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.settings-menu .entry')].pop()!.click());
  await tab(page, 'Inställningar').click();
  await expect(page.locator('.settings-menu')).toBeVisible();
  await page.evaluate(() => scrollTo(0, 150));
  await page.waitForTimeout(300); // the browser notes the place
  expect(await page.evaluate(() => scrollY)).toBe(150);
  await tapLast();
  await expect(page.locator('.page-head')).toBeVisible();
  await page.waitForTimeout(300);
  await tab(page, 'Näringsämnen').click();
  await expect(page.getByRole('button', { name: '7 dagar' })).toBeVisible();
  await page.waitForTimeout(300); // what the browser would restore comes late
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // Back from a page: the list as it was left.
  await tab(page, 'Inställningar').click();
  await expect(page.locator('.settings-menu')).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(150); // the list as it was left, a frame later
  await page.evaluate(() => scrollTo(0, 120));
  await tapLast();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(120);
  // Closing a sheet doesn't move what is under it.
  await tab(page, 'Logga mat').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(120);
});

test('a double tap goes one step back (review #118)', async ({ page }) => {
  await page.goto('./');
  await tab(page, 'Inställningar').click();
  await page.locator('.settings-menu .entry').first().click();
  await expect(page.locator('.page-head')).toBeVisible();
  const twice = (selector: string) => page.evaluate((s) => { const b = document.querySelector<HTMLElement>(s)!; b.click(); b.click(); }, selector);
  await twice('nav.tabs button:last-child');
  await expect(page.locator('.settings-menu')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(heading(page)).toHaveText('Inställningar');
  await tab(page, 'Logga mat').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await twice('.sheet-head .btn');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(heading(page)).toHaveText('Inställningar');
  // Closing, and at once another tab.
  await page.locator('.settings-menu .entry').first().click();
  await expect(page.locator('.page-head')).toBeVisible();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.page-head .btn')!.click();
    document.querySelector<HTMLElement>('nav.tabs button')!.click();
  });
  await expect(page.locator('.meal').first()).toBeVisible();
  await expect.poll(() => depth(page)).toEqual({ depth: 0 });
});

test('after a reload on a tab, the first back leaves the app (review #118)', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('./');
  await tab(page, 'Inställningar').click();
  await page.locator('.settings-menu .entry').first().click();
  await expect(page.locator('.page-head')).toBeVisible();
  await page.reload();
  await expect(page.locator('.meal').first()).toBeVisible();
  await expect.poll(() => depth(page)).toEqual({ depth: 0 });
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});

test('a reload just as a sheet opens never leaves the app (M80 fix)', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.meal').first()).toBeVisible();
  // What the browser is left with then: the app's first step, with the sheet's state.
  await page.evaluate(() => history.replaceState({ depth: 1, tab: false }, ''));
  await page.reload();
  await expect(page.locator('.meal').first()).toBeVisible();
  await page.waitForTimeout(500); // a step back would have landed
  expect(page.url()).toContain('localhost');
  await expect(page.locator('.meal').first()).toBeVisible();
  // And its steps work as after any start.
  await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('"Idag" opens the calendar; on another day the heading goes back to today (M86)', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const w = window as unknown as { opened: number };
    w.opened = 0;
    HTMLInputElement.prototype.showPicker = () => void w.opened++;
  });
  const opened = () => page.evaluate(() => (window as unknown as { opened: number }).opened);
  const day = page.locator('.datenav .date');
  const height = () => day.evaluate((e) => e.getBoundingClientRect().height);
  const today = await height();
  await day.click();
  expect(await opened()).toBe(1);
  const pick = page.locator('.datenav input[type=date]');
  await pick.fill('2024-03-05');
  await expect(day).toHaveText(/^tis 5 mars 2024$/);
  expect(today, 'the arrow is beside the word').toBe(await height());
  await day.click(); // back to today, no calendar
  await expect(day).toHaveText('Idag');
  expect(await opened()).toBe(1);
  await pick.fill('2024-03-05');
  await day.click();
  await expect(day).toHaveText('Idag');
  await pick.fill(''); // "Rensa" in the calendar: nothing happens
  await expect(day).toHaveText('Idag');
});

test('left open past midnight, a tap on the heading goes to the new day (review #129)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T23:58:00'));
  await page.goto('./');
  const day = page.locator('.datenav .date');
  await expect(day).toHaveText('Idag');
  await page.evaluate(() => {
    HTMLInputElement.prototype.showPicker = () => void (document.title = 'calendar');
  });
  await page.clock.setFixedTime(new Date('2026-12-17T00:02:00'));
  await day.click();
  await page.getByRole('button', { name: 'Föregående dag' }).click();
  await expect(day).toHaveText('Igår'); // one day back from the 17th, not from the 16th
  expect(await page.title()).not.toBe('calendar');
});
