import { expect, test, type Page } from '@playwright/test';

// M79: the diary as last seen is shown before the app's code has loaded.
const meal = (page: Page, i: number) => page.locator('.meal').nth(i);

async function logOats(page: Page) {
  await page.goto('./');
  await meal(page, 0).getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.getByRole('dialog').locator('.result', { hasText: 'Havregryn fullkorn' }).first().click();
  await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  await expect(meal(page, 0).locator('.entry')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('iron-log-snap')?.includes('Havregryn'))).toBe(true);
}

/** Holds the app's code back until released, so only the snapshot can be on screen. */
async function holdCode(page: Page) {
  let release = () => {};
  const held = new Promise<void>((ok) => (release = ok));
  await page.context().route('**/assets/index-*.js', async (route) => {
    await held;
    await route.continue();
  });
  return release;
}
/** Every start from the network, so the code can be held back. */
const noWorker = (page: Page) =>
  page.evaluate(async () => {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
  });

test('the last diary is on screen before the code; a tap on it is done when the app is ready', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await logOats(page);
  const hero = await page.locator('.hero-num').innerText();
  const bar = () => page.locator('.summary .sun').evaluate((e) => (e as HTMLElement).style.cssText).catch(() => 'none');
  const width = await bar();
  await noWorker(page);
  const release = await holdCode(page);
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('.hero-num')).toHaveText(hero);
  await expect(meal(page, 0).locator('.entry')).toContainText('Havregryn fullkorn');
  expect(await bar()).toBe(width); // its styles too, under the strict policy
  expect(await page.evaluate(() => performance.getEntriesByName('il:render').length)).toBe(0);
  // Tapped before the app is there: opens as soon as it is.
  await meal(page, 1).getByRole('button', { name: /Lägg till/ }).click();
  release();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Lunch' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#app > div').first().locator('nav.tabs')).toHaveCount(1); // one app, not two
  expect(errors).toEqual([]);
  await page.context().unrouteAll();
});

test('another day shows no old food; deleting all data leaves nothing to show', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await logOats(page);
  await noWorker(page);
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('iron-log-snap') ?? 'null');
    if (s && sessionStorage.getItem('yesterday')) localStorage.setItem('iron-log-snap', JSON.stringify({ ...s, d: '2020-01-01' }));
  });
  await page.evaluate(() => sessionStorage.setItem('yesterday', '1'));
  const release = await holdCode(page);
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('nav.tabs')).toBeVisible(); // the frame
  await expect(page.locator('.entry')).toHaveCount(0);
  release();
  await expect(page.locator('.entry')).toHaveCount(1); // today's own data, from the app
  await page.context().unrouteAll();

  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
  // Read as the next page starts, before the app can write a new one.
  await page.addInitScript(() => void ((window as unknown as { kept: unknown }).kept = localStorage.getItem('iron-log-snap') ?? localStorage.getItem('iron-log-start-foods')));
  const loaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Radera all data' }).click();
  await loaded;
  expect(await page.evaluate(() => (window as unknown as { kept: unknown }).kept)).toBeNull();
});

test('a supplement ticked before the app is there is logged when it is (review #117)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 }); // only the first screen is kept, and the card is below it on a short one
  await logOats(page);
  await page.evaluate(async () => {
    const req = indexedDB.open('iron-log');
    const db: IDBDatabase = await new Promise((ok, err) => ((req.onsuccess = () => ok(req.result)), (req.onerror = err)));
    const tx = db.transaction('customFoods', 'readwrite');
    tx.objectStore('customFoods').put({ ref: 'custom:d', sv: 'D-vitamin', en: null, per100g: [], createdAt: 1, updatedAt: 1, supplement: { unit: 'tablett', perDay: 1 } });
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
  await page.reload();
  const box = page.locator('.supp-check');
  await expect(box).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('iron-log-snap')?.includes('supp-check'))).toBe(true);
  await noWorker(page);
  const release = await holdCode(page);
  await page.reload({ waitUntil: 'commit' });
  await expect(box).toBeVisible();
  await box.click();
  await expect(box).not.toBeChecked(); // nothing is logged yet, so nothing says so
  release();
  await expect(box).toBeChecked();
  await page.context().unrouteAll();
});

test('marking foods is not kept for the next start; what is deleted is (review of M88)', async ({ page }) => {
  await logOats(page);
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('iron-log-snap')!).h as string);
  await meal(page, 0).getByRole('button', { name: /^Fler val för/ }).click();
  await meal(page, 0).getByRole('button', { name: 'Markera flera' }).click();
  await meal(page, 0).locator('.entry').click();
  await expect(page.locator('.mark-bar')).toContainText('1 markerade');
  await page.waitForTimeout(1500); // it is saved a second after a change
  await page.evaluate(() => dispatchEvent(new Event('pagehide'))); // and when the app is left
  expect(await kept()).not.toContain('mark-bar');
  expect(await kept()).toContain('Havregryn');
  await page.locator('.mark-bar').getByRole('button', { name: 'Ta bort' }).click();
  await expect.poll(kept).not.toContain('Havregryn');
  expect(await kept()).toContain('class="tabs"');
});
