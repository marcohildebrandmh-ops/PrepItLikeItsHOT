import { test, expect, seed, freshState, gotoApp, acceptDisclaimer, allowConsent, stateOf, json, isProject } from './helpers/fixtures.js';

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape'), 'covered by desktop, portrait and phone');
  await seed(page, freshState());
});

test('disclaimer is mandatory: no Escape, no proceeding without the checkbox', async ({ page }) => {
  await gotoApp(page);
  const dlg = page.locator('dialog.onb[open]');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('#onb-title')).toHaveText(/./);
  const accept = dlg.locator('[data-k="accept"]');
  await expect(accept).toBeDisabled();
  await expect(dlg.locator('.onb-close')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(dlg).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dlg).toBeVisible();

  await dlg.locator('#onb-accept').check();
  await expect(accept).toBeEnabled();
  await dlg.locator('#onb-accept').uncheck();
  await expect(accept).toBeDisabled();

  await acceptDisclaimer(page);
  await expect(dlg.locator('.onb-step')).toHaveCount(4);
  expect((await stateOf(page)).settings.disclaimerAcceptedAt).toBeTruthy();
});

test('all four steps can be skipped and the flow ends on Home', async ({ page }) => {
  await gotoApp(page);
  await acceptDisclaimer(page);
  const dlg = page.locator('dialog.onb[open]');
  for (let i = 1; i <= 4; i += 1) {
    await expect(dlg.locator('.onb-step.is-current .onb-step-num')).toHaveText(String(i));
    await dlg.locator('[data-k="skip"]').click();
  }
  await expect(page.locator('dialog.onb')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/home$/);
  await expect(page.locator('main h1')).toHaveCount(1);
  await expect(page.locator('.nav-link[aria-current="page"]')).toHaveAttribute('data-section', 'home');
  const s = await stateOf(page);
  expect(s.settings.onboardingDone).toBe(true);
  expect(s.inventory.items).toHaveLength(0);
});

test('language step switches the UI, location step uses Nominatim after consent', async ({ page }) => {
  const queries = [];
  await page.route('https://nominatim.openstreetmap.org/search**', (route) => {
    queries.push(new URL(route.request().url()));
    return json(route, [
      { lat: '48.1372', lon: '11.5756', display_name: 'Demo city, Example district', address: { country_code: 'de' } },
      { lat: '48.2000', lon: '11.6000', display_name: 'Demo city North, Example district', address: { country_code: 'de' } },
    ]);
  });
  await gotoApp(page);
  await acceptDisclaimer(page);
  const dlg = page.locator('dialog.onb[open]');

  const titleEn = await dlg.locator('#onb-title').textContent();
  await dlg.locator('#onb-region-lang').selectOption('de');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(dlg.locator('#onb-title')).not.toHaveText(titleEn);
  await expect(page.locator('.nav-link[data-section="inventory"] .nav-label')).toHaveText('Vorräte');
  await dlg.locator('#onb-region-lang').selectOption('en');
  await expect(dlg.locator('#onb-title')).toHaveText(titleEn);

  await dlg.locator('#onb-country').selectOption('DE');
  await dlg.locator('[data-k="next"]').click();
  await dlg.locator('[data-k="adults-plus"]').click();
  await expect(dlg.locator('#onb-c-adults-v')).toHaveText('2');
  await dlg.locator('[data-k="next"]').click();

  await dlg.locator('#onb-place').fill('Demo city');
  await dlg.locator('[data-k="search"]').click();
  expect(queries).toHaveLength(0);
  await allowConsent(page, 'OpenStreetMap Nominatim');
  const results = dlg.locator('.onb-result');
  await expect(results).toHaveCount(2);
  expect(queries).toHaveLength(1);
  expect(queries[0].searchParams.get('q')).toBe('Demo city');
  await results.first().locator('input').check();
  await expect(dlg.locator('.onb-msg.is-ok')).toContainText('Demo city');
  await dlg.locator('[data-k="next"]').click();

  await dlg.locator('[data-k="preset-water12"]').click();
  await dlg.locator('[data-k="next"]').click();
  await expect(page.locator('dialog.onb')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/home$/);

  const s = await stateOf(page);
  expect(s.settings.country).toBe('DE');
  expect(s.household.members).toHaveLength(2);
  expect(s.location.saved).toMatchObject({ lat: 48.14, lon: 11.58, countryCode: 'DE' });
  expect(s.consent.nominatim).toBeTruthy();
  expect(s.inventory.items.map((i) => i.category)).toEqual(['water']);
});
