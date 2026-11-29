import { test, expect, seed, demoState, gotoApp, allowConsent, isProject } from './helpers/fixtures.js';
import { mockOverpass } from './helpers/mocks.js';

// The offline reload needs the app shell from the service worker.
test.use({ serviceWorkers: 'allow' });

test.beforeEach(async ({}, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape'), 'desktop, iPad portrait and phone cover the military list');
});

const distances = async (rows) => (await rows.locator('.infra-km').allTextContents()).map((s) => Number(s.replace(/[^\d.,]/g, '').replace(',', '.')));

test('military sites load after Overpass consent, sorted with distance, compass and notes; cached list works offline', async ({ page, context }) => {
  const calls = [];
  await seed(page, demoState());
  await mockOverpass(context, calls);
  await gotoApp(page, '#/map/layers/military');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker?.ready) && !!navigator.serviceWorker.controller, null, { timeout: 15000 });

  const view = page.locator('.infra-mil');
  await expect(view).toBeVisible();
  await expect(view.locator('.infra-note-strong')).toContainText('not shelters');
  await expect(view.locator('.infra-notes')).toContainText('OpenStreetMap is incomplete');

  const load = page.locator('#infra-mil-load');
  await expect(load).toBeVisible();
  await expect(load).toHaveText(/Load publicly mapped military sites/);
  await load.click();
  expect(calls).toHaveLength(0);
  await allowConsent(page, 'overpass-api.de');

  const rows = page.locator('#infra-mil-rows > li');
  await expect(rows).toHaveCount(4);
  expect(calls).toEqual(['military']);
  await expect(rows.nth(0).locator('.infra-row-title')).toHaveText('Example Barracks North');
  await expect(rows.nth(0).locator('.infra-row-sub')).toContainText('Barracks');
  await expect(rows.nth(0).locator('.infra-row-sub')).toContainText('Example Defence Agency');
  await expect(rows.nth(0).locator('.infra-dir')).toHaveText('NE');
  await expect(rows.nth(2).locator('.infra-dir')).toHaveText('W');
  await expect(rows.nth(3).locator('.infra-dir')).toHaveText('S');
  await expect(rows.nth(3).locator('.infra-row-title')).toHaveClass(/is-unnamed/);
  const km = await distances(rows);
  expect(km).toEqual([...km].sort((a, b) => a - b));
  expect(km[0]).toBeGreaterThan(5);
  expect(km[3]).toBeLessThan(25);
  await expect(page.locator('#infra-mil-rows')).not.toContainText('Old bunker');
  await expect(page.locator('#infra-mil-rows')).not.toContainText('Far Example Base');
  await expect(view.locator('.infra-status')).toContainText('4 sites within');

  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('html.is-booted');
  await expect(page.locator('#infra-mil-rows > li')).toHaveCount(4);
  await expect(page.locator('.infra-mil .infra-status')).toContainText(/Offline\. Showing the list saved \S+/);
  await expect(page.locator('#infra-mil-load')).toBeDisabled();
  expect(calls).toEqual(['military']);
  await context.setOffline(false);
});
