import { expect, test, type Page } from '@playwright/test';

// Small, old phones: no screen may be wider than the viewport (otherwise the browser zooms the
// whole page out and controls overlap). Moto G4 = 360 px CSS width.
async function expectNoHorizontalOverflow(page: Page, where: string) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `${where}: page is ${scroll}px wide in a ${width}px viewport`).toBeLessThanOrEqual(width);
}

test('no screen overflows a 360 px phone', async ({ page }) => {
  await page.goto('./');
  await expectNoHorizontalOverflow(page, 'diary');

  await page.getByRole('button', { name: 'Näringsämnen', exact: true }).click();
  await expectNoHorizontalOverflow(page, 'nutrients');

  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Profil & mål' }).click();
  await page.getByLabel('Kön').selectOption('female'); // life stage needs a sex (M65)
  await page.getByLabel('Livssituation').selectOption('lactating');
  await expectNoHorizontalOverflow(page, 'settings: Profil & mål');
  await page.getByRole('button', { name: /^(Tillbaka|Back)/ }).click();
  await expectNoHorizontalOverflow(page, 'settings');
  // Every Settings page (M44).
  for (const name of ['Energimål', 'Funktioner', 'Utseende, data & om', 'Mina livsmedel, recept & måltider']) {
    await page.locator('.settings-menu .entry', { hasText: name }).click();
    await expect(page.locator('.page-head')).toContainText(name);
    await expectNoHorizontalOverflow(page, `settings: ${name}`);
    if (name !== 'Mina livsmedel, recept & måltider') await page.getByRole('button', { name: /^(Tillbaka|Back)/ }).click();
  }

  await page.getByRole('button', { name: '+ Skapa recept' }).click();
  await expectNoHorizontalOverflow(page, 'recipe editor');
  await page.goBack();

  await page.getByRole('button', { name: /Skapa eget livsmedel/ }).click();
  await page.getByRole('button', { name: 'Visa alla näringsämnen' }).click();
  await expectNoHorizontalOverflow(page, 'custom food editor');
  await page.goBack();

  await page.getByRole('button', { name: 'Näringsämnen', exact: true }).click();
  await page.getByRole('button', { name: 'Anpassa mål' }).click();
  await page.getByLabel('Förval').selectOption('custom');
  await expectNoHorizontalOverflow(page, 'target editor');
  await page.goBack();

  await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
  await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
  await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
  await page.locator('.result').first().click();
  await page.getByRole('button', { name: '+ Eget mått' }).click();
  await expectNoHorizontalOverflow(page, 'food detail');
});

// A small phone, and a 360 px one with Android's text at 130 % (the browser zooms the page: 277 px).
for (const width of [320, 277]) {
  test(`tab bar, period and meal choices stay on one line at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.goto('./');
    // One row: every choice has the same top, and no word is broken over two lines.
    const oneLine = async (where: string, buttons: string) => {
      const list = page.locator(buttons);
      await expect(list.first(), where).toBeVisible();
      const found = await list.evaluateAll((all) =>
        all.map((b) => {
          const text = [...b.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())[0];
          const range = document.createRange();
          if (text) range.selectNodeContents(text);
          return { top: Math.round(b.getBoundingClientRect().top), lines: text ? range.getClientRects().length : 1 };
        }),
      );
      expect(new Set(found.map((f) => f.top)).size, `${where}: rows`).toBe(1);
      expect(Math.max(...found.map((f) => f.lines)), `${where}: lines in a label`).toBe(1);
      await expectNoHorizontalOverflow(page, where);
    };
    await oneLine('tab bar', 'nav.tabs button:not(.add)');
    // The macros keep their size (who enlarges the text wants them larger, review #127); they wrap instead.
    const macros = await page.locator('.macros .macro').evaluateAll((all) =>
      all.map((m) => {
        const lbl = m.querySelector('.macro-lbl')!;
        const size = (e: Element) => parseFloat(getComputedStyle(e).fontSize);
        return { top: Math.round(m.getBoundingClientRect().top), left: m.getBoundingClientRect().left, right: lbl.getBoundingClientRect().left + lbl.scrollWidth, val: size(m.querySelector('.macro-val')!), lbl: size(lbl) };
      }),
    );
    expect(macros.length).toBe(4); // and the energy eaten (M89)
    macros.forEach((m, i) => {
      expect(m.val).toBeCloseTo(16.8, 1);
      expect(m.lbl).toBeCloseTo(12.8, 1);
      if (i && m.top === macros[i - 1].top) expect(m.left, 'a macro starts after the one before it').toBeGreaterThanOrEqual(macros[i - 1].right);
    });
    await page.getByRole('button', { name: 'Näringsämnen', exact: true }).click();
    await oneLine('period (Näring)', '.chips[role=group] .chip');
    await page.getByRole('button', { name: 'Kropp', exact: true }).click();
    await page.getByLabel(/Vikt/).first().fill('80');
    await page.getByRole('button', { name: 'Spara' }).click();
    await oneLine('period (Kropp)', '.chips[role=group] .chip');
    await page.getByRole('button', { name: 'Dagbok', exact: true }).click();
    await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
    await oneLine('meal', '.meal-row .chip');
    // A food's page scrolls in its own layer, so the check above doesn't see what runs off it (M88).
    await page.getByPlaceholder(/Sök livsmedel/).fill('mellanmjölk');
    await page.locator('.result').first().click();
    const measure = page.locator('.amount-row select');
    await measure.selectOption({ label: (await measure.locator('option', { hasText: 'dl' }).first().textContent())! });
    // Against the layer, not the screen: it may still be sliding in.
    const over = await measure.evaluate((e) => e.getBoundingClientRect().right - e.closest('.sheet')!.getBoundingClientRect().right);
    expect(over, 'the measure list ends on the page').toBeLessThanOrEqual(0);
  });
}

test('every checkbox and radio button has its size, beside its text (review #119)', async ({ page }) => {
  const check = async (where: string, n: number) => {
    const boxes = page.locator('input[type=checkbox]:visible, input[type=radio]:visible');
    await expect(boxes.first(), where).toBeVisible();
    const found = await boxes.evaluateAll((list) =>
      list.map((b) => {
        const r = b.getBoundingClientRect();
        const text = b.nextElementSibling?.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), gap: text ? text.left - r.right : 10, beside: !text || (text.top < r.bottom && text.bottom > r.top) };
      }),
    );
    expect(found.length, where).toBeGreaterThanOrEqual(n);
    for (const f of found) {
      expect(f, where).toMatchObject({ w: 22, h: 22, beside: true });
      expect(f.gap, where).toBeGreaterThanOrEqual(6);
    }
  };
  await page.goto('./');
  const meal = page.locator('.meal').first();
  for (const food of ['havregryn', 'mjölk']) {
    await meal.getByRole('button', { name: /Lägg till/ }).click();
    await page.getByPlaceholder(/Sök livsmedel/).fill(food);
    await page.locator('.result').first().click();
    await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Kopiera hela dagen' }).click();
  await check('copy the day', 2);
  await page.goBack();
  await meal.getByRole('button', { name: /^Fler val för/ }).click();
  await meal.getByRole('button', { name: 'Spara som måltid' }).click();
  await page.getByRole('button', { name: 'Spara', exact: true }).click();
  await page.locator('.meal').nth(1).getByRole('button', { name: /Lägg till/ }).click();
  await page.locator('.result').filter({ hasText: '2 livsmedel' }).click();
  await check('parts of a saved meal', 2);
  await page.goBack();
  await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
  await page.locator('.settings-menu .entry', { hasText: 'Energimål' }).click();
  await check('energy target', 3);
});
