import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Accessibility checks, kept as tests so regressions fail CI:
// - axe-core (WCAG 2.1 A/AA rules) on every screen and sheet, in light and dark mode — catches
//   contrast, names, labels, landmarks and ARIA misuse (not a substitute for a screen-reader pass);
// - 200 % text size (WCAG 1.4.4) without horizontal scrolling on a 360 px phone.
// One test per screen: failures name the screen, and no test runs near the timeout on a throttled CPU.

const audit = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = res.violations.map(
    (v) =>
      `${v.id} (${v.impact}, ${v.nodes.length}×): ${v.help}\n` +
      v.nodes
        .slice(0, 3)
        .map((n) => `  ${n.target.join(' ')} — ${n.failureSummary?.replace(/\s+/g, ' ')}`)
        .join('\n'),
  );
  expect(summary, summary.join('\n')).toEqual([]);
};

/** A local calendar date (the app's day), `n` days ago. */
const localDate = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const card = (page: Page, title: string) => page.locator('section.card', { has: page.getByRole('heading', { name: title, exact: true }) });
const dialog = (page: Page) => page.getByRole('dialog');

/** Every screen and sheet: how to open it, and what shows it has rendered. */
const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  'diary (empty, first run)': async (page) => {
    await expect(page.locator('.meal').first()).toBeVisible();
  },
  'food search': async (page) => {
    await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
    await page.getByPlaceholder(/Sök livsmedel/).fill('havregryn');
    await expect(page.locator('.result').first()).toBeVisible();
  },
  'food amount': async (page) => {
    await SCREENS['food search'](page);
    await page.locator('.result').first().click();
    await expect(page.getByLabel('Mängd')).toBeVisible();
  },
  'edit entry': async (page) => {
    await SCREENS['food amount'](page);
    await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
    await page.locator('.meal .entry').first().click();
    await expect(page.getByLabel('Måltid')).toBeVisible();
  },
  'diary with food cost': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Funktioner' }).click();
    await page.getByLabel('Visa uppskattade priser (typpriser)').check();
    await tab(page, 'Dagbok');
    await SCREENS['food amount'](page);
    await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
    await expect(page.locator('.day-cost')).toBeVisible();
  },
  'price editor (from the food screen)': async (page) => {
    await SCREENS['diary with food cost'](page);
    await page.locator('.meal .entry').first().click();
    await page.getByRole('button', { name: /^(Ändra|Lägg till pris)$/ }).click();
    await expect(page.getByLabel('Jämförpris')).toBeVisible();
  },
  'search with foods added': async (page) => {
    await page.getByRole('button', { name: 'Logga mat' }).click();
    await page.locator('.add-btn').first().click();
    await expect(page.locator('.done-bar')).toContainText('Tillagt: 1 livsmedel');
    await expect(page.locator('.toast')).toBeVisible();
  },
  'quick add': async (page) => {
    await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
    await page.getByRole('button', { name: '+ Snabblogga kcal' }).click();
    await dialog(page).getByRole('button', { name: 'Snabblogga kcal' }).click(); // shows the error too
    await expect(dialog(page).getByText(/Ange energin/)).toBeVisible();
  },
  'custom food editor': async (page) => {
    await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
    await page.getByPlaceholder(/Sök livsmedel/).fill('Min gröt');
    await page.getByRole('button', { name: /Skapa eget livsmedel/ }).click();
    await expect(page.getByLabel('Namn', { exact: true })).toBeVisible();
  },
  'barcode scan': async (page) => {
    await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
    await page.getByRole('button', { name: /Skanna streckkod/ }).click();
    await expect(page.getByLabel('Streckkod', { exact: true })).toBeVisible();
  },
  'Open Food Facts upload': async (page) => {
    await page.route('**/world.openfoodfacts.org/**', (route) => route.fulfill({ status: 404, json: { status: 0 } }));
    await SCREENS['barcode scan'](page);
    await page.getByLabel('Streckkod', { exact: true }).fill('7310865004710');
    await page.getByRole('button', { name: 'Sök', exact: true }).click();
    await page.getByRole('button', { name: 'Lägg till produkten på Open Food Facts' }).click();
    await expect(page.getByLabel('Lösenord')).toBeVisible();
  },
  'copy day': async (page) => {
    await SCREENS['edit entry'](page);
    await dialog(page).getByRole('button', { name: /^(Tillbaka|Back)/ }).click();
    await page.getByRole('button', { name: 'Kopiera hela dagen' }).click();
    await expect(dialog(page)).toBeVisible();
  },
  'save a meal': async (page) => {
    await SCREENS['edit entry'](page);
    await dialog(page).getByRole('button', { name: /^(Tillbaka|Back)/ }).click();
    await page.locator('.meal').first().getByRole('button', { name: /^Fler val för/ }).click();
    await page.locator('.meal').first().getByRole('button', { name: 'Spara som måltid' }).click();
    await expect(dialog(page).getByLabel('Namn', { exact: true })).not.toHaveValue('');
  },
  nutrients: async (page) => {
    await tab(page, 'Näringsämnen');
    await expect(page.getByRole('button', { name: 'Anpassa mål' })).toBeVisible();
  },
  'nutrient detail': async (page) => {
    await SCREENS.nutrients(page);
    await page.locator('.group summary', { hasText: 'Mineraler' }).click(); // groups fold away (M43)
    await page.locator('.bar-btn', { hasText: 'Järn' }).click();
    await expect(dialog(page).getByRole('heading', { name: 'Rikast i livsmedelsdatabasen' })).toBeVisible();
  },
  'targets editor': async (page) => {
    await SCREENS.nutrients(page);
    await page.getByRole('button', { name: 'Anpassa mål' }).click();
    await expect(dialog(page).locator('table.targets').first()).toBeVisible();
  },
  'body log with chart': async (page) => {
    await tab(page, 'Kropp');
    for (const [days, kg] of [[3, '80'], [1, '79,4']] as const) {
      await expect(page.getByLabel('Vikt (kg)', { exact: true })).toBeVisible();
      const more = page.getByRole('button', { name: 'Annat datum, fett eller midja' });
      if (await more.isVisible()) await more.click();
      await page.getByLabel('Datum').fill(localDate(days));
      await page.getByLabel('Vikt (kg)', { exact: true }).fill(kg);
      await page.getByRole('button', { name: 'Spara', exact: true }).click();
    }
    await expect(page.locator('main svg').first()).toBeVisible();
  },
  'settings (profile, sources, your data)': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
    await expect(page.getByLabel('Språk')).toBeVisible();
  },
  'settings overview': async (page) => {
    await tab(page, 'Inställningar');
    await expect(page.locator('.settings-menu .entry')).toHaveCount(5);
  },
  'settings: profile & goal': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Profil & mål' }).click();
    await page.getByRole('combobox', { name: 'Mål', exact: true }).selectOption('lose');
    await expect(page.getByRole('button', { name: /^Energimål:/ })).toBeVisible();
  },
  'settings: features, details open': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Funktioner' }).click();
    await page.getByLabel(/Föreslå frukt i säsong/).check();
    for (const more of await page.locator('.feature-more summary').all()) await more.click();
    await expect(page.getByRole('group', { name: 'Varifrån' })).toBeVisible();
  },
  'settings: library': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
    await expect(page.getByRole('button', { name: '+ Skapa recept' })).toBeVisible();
  },
  'nutrients, 7 days (empty)': async (page) => {
    await tab(page, 'Näringsämnen');
    await page.getByRole('button', { name: '7 dagar', exact: true }).click();
    await expect(page.getByText(/Inget loggat under perioden/)).toBeVisible();
  },
  'adaptive energy (on)': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Energimål' }).click();
    await page.getByLabel('Beräkna min förbrukning från vikt och intag').check();
    await expect(page.getByText(/Behöver mer underlag/)).toBeVisible();
  },
  'saved meal, pick parts': async (page) => {
    for (const food of ['havregryn', 'mjölk']) {
      await page.locator('.meal').first().getByRole('button', { name: /Lägg till/ }).click();
      await page.getByPlaceholder(/Sök livsmedel/).fill(food);
      await page.locator('.result').first().click();
      await page.getByRole('button', { name: 'Lägg till', exact: true }).click();
    }
    await page.locator('.meal').first().getByRole('button', { name: /^Fler val för/ }).click();
    await page.locator('.meal').first().getByRole('button', { name: 'Spara som måltid' }).click();
    await page.getByRole('button', { name: 'Spara', exact: true }).click();
    await page.locator('.meal').nth(1).getByRole('button', { name: /Lägg till/ }).click();
    await page.locator('.result').filter({ hasText: '2 livsmedel' }).click();
    await expect(page.getByRole('button', { name: /^Lägg till \d+ av \d+$/ })).toBeVisible();
  },
  'shopping list': async (page) => {
    await SCREENS['save a meal'](page);
    await page.getByRole('button', { name: 'Spara', exact: true }).click();
    await page.getByRole('button', { name: 'Inköpslista' }).click();
    await dialog(page).getByRole('button', { name: /^Lägg till: / }).first().click();
    await dialog(page).getByLabel('Lägg till en vara').fill('Tandkräm');
    await dialog(page).getByRole('button', { name: 'Lägg till', exact: true }).click();
    await dialog(page).locator('.shop-item').first().getByRole('checkbox').check();
    await expect(dialog(page).getByRole('heading', { name: 'Övrigt' })).toBeVisible();
  },
  "what's new": async (page) => {
    await tab(page, 'Inställningar');
    await page.getByRole('button', { name: 'Nyheter' }).click();
    await expect(dialog(page).getByRole('heading', { name: /^Nytt i / }).first()).toBeVisible();
  },
  'weekly check-in': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Funktioner' }).click();
    await page.getByLabel('Visa en kort avstämning av förra veckan i dagboken').check();
    await tab(page, 'Dagbok');
    await page.getByRole('button', { name: 'Visa', exact: true }).click();
    await expect(dialog(page).getByRole('button', { name: 'Klar' })).toBeVisible();
  },
  'sync sheet': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
    await page.getByRole('button', { name: 'Synka', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Skanna kod' })).toBeVisible();
  },
  'sync code (QR)': async (page) => {
    await SCREENS['sync sheet'](page);
    await page.getByRole('button', { name: 'Starta här (visa kod)' }).click();
    await expect(page.getByRole('img', { name: /QR-kod/ })).toBeVisible();
  },
  'activity sheet': async (page) => {
    await page.getByRole('button', { name: '+ Aktivitet' }).click();
    await expect(page.getByLabel('Minuter')).toBeVisible();
  },
  'supplement editor': async (page) => {
    await page.getByRole('button', { name: '+ Kosttillskott' }).click();
    await expect(page.getByLabel('Enhet', { exact: true })).toBeVisible();
  },
  'first start (welcome sheet)': async (page) => {
    await page.locator('.welcome').getByRole('button', { name: 'Kom igång' }).click();
    await expect(dialog(page).getByLabel('Ålder', { exact: true })).toBeVisible();
  },
  'first start, step 2': async (page) => {
    await SCREENS['first start (welcome sheet)'](page);
    await dialog(page).getByRole('button', { name: 'Nästa' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Klar' })).toBeVisible();
  },
  'recipe editor': async (page) => {
    await tab(page, 'Inställningar');
    await page.locator('.settings-menu .entry', { hasText: 'Mina livsmedel, recept & måltider' }).click();
    await page.getByRole('button', { name: /Skapa recept/ }).click();
    await expect(dialog(page)).toBeVisible();
  },
};
const PAGES = { 'privacy page': './privacy.html', 'about page': './about.html' };

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe, ${scheme} mode`, () => {
    test.use({ colorScheme: scheme });
    for (const [name, show] of Object.entries(SCREENS)) {
      test(name, async ({ page }) => {
        await page.goto('./');
        await show(page);
        await audit(page);
      });
    }
    for (const [name, url] of Object.entries(PAGES)) {
      test(name, async ({ page }) => {
        await page.goto(url);
        await audit(page);
      });
    }
  });
}

// Layout doesn't depend on the colour scheme: one pass, light mode.
test.describe('200 % text size, 360 px wide: no horizontal scrolling', () => {
  // The test injects its own style tag; the app's CSP (checked in csp.spec.ts) would rightly block it.
  test.use({ bypassCSP: true });
  // Compare with the device width: overflow makes mobile browsers zoom out (innerWidth grows too).
  const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - 360);
  // A wide font (DejaVu Sans, CI's default) so local runs catch what CI catches.
  const big = (page: Page) =>
    page.addStyleTag({ content: 'html { font-size: 200% !important; } * { font-family: "DejaVu Sans", sans-serif !important; }' });
  for (const [name, show] of Object.entries(SCREENS)) {
    test(name, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('./');
      await big(page);
      await show(page);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }
  for (const [name, url] of Object.entries(PAGES)) {
    test(name, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(url);
      await big(page);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }

  // The other language's strings at 200 % (Swedish only and English since M41c).
  for (const [code, tabs] of [['en', ['Nutrients', 'Body', 'Settings']]] as const) {
    test(`main screens in ${code}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('./');
      await page.getByRole('button', { name: 'Inställningar', exact: true }).click();
      await page.locator('.settings-menu .entry', { hasText: 'Utseende, data & om' }).click();
      await page.getByLabel('Språk').selectOption(code);
      await expect(page.getByRole('button', { name: tabs[2], exact: true })).toBeVisible();
      await big(page);
      for (const name of tabs) {
        await page.getByRole('button', { name, exact: true }).click();
        expect(await overflow(page), name).toBeLessThanOrEqual(0);
      }
    });
  }
});
