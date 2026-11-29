import { test, expect, seed, demoState, gotoApp, allowConsent, stateOf, isProject } from './helpers/fixtures.js';
import { mockOverpass, mockOpenMeteo, mockUsgs, mockTiles, CONSENT_ALL_OVERPASS } from './helpers/mocks.js';

test.beforeEach(async ({ page, context }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-portrait'), 'desktop, iPad landscape and phone cover the risk views');
  await seed(page, demoState({ consent: { ...CONSENT_ALL_OVERPASS } }));
  await mockOverpass(context);
  await mockOpenMeteo(context);
  await mockUsgs(context);
});

test('resilience index renders bands from mocked sources and re-weights per scenario', async ({ page }) => {
  await gotoApp(page, '#/map/index');
  await expect(page.locator('.risk-note-strong').first()).toContainText('not a prediction');
  await expect(page.locator('.risk-locrow')).toContainText('Demo city');

  await page.locator('#risk-analyze').click();
  await allowConsent(page, 'Open-Meteo');
  await allowConsent(page, 'USGS');

  const overall = page.locator('.risk-overall');
  await expect(overall).toHaveAttribute('data-band', /^(low|moderate|elevated|high)$/, { timeout: 15000 });
  await expect(overall.locator('.risk-overall-band')).toContainText('exposure');
  await expect(overall).toContainText('Resilience index');
  await expect(page.locator('#risk-results .risk-subs .acc')).not.toHaveCount(0);
  const chips = page.locator('#risk-results .risk-subs .acc-badge');
  expect(await chips.count()).toBeGreaterThan(2);
  await expect(page.locator('#risk-analyze')).toBeEnabled();

  const general = { score: await overall.getAttribute('data-score'), kicker: await overall.locator('.kicker').textContent() };
  expect(general.kicker).toContain('General');

  await page.locator('label[for="risk-index-sc-flood"]').click();
  await expect(page.locator('.risk-overall .kicker')).toContainText('Flood');
  await expect(page.locator('.risk-overall')).not.toHaveAttribute('data-score', general.score);
  expect((await stateOf(page)).resilience.scenario).toBe('flood');
  const flood = await page.evaluate(() => {
    const s = P.use('store').get().location.saved;
    return P.use('resilience').cached(s.lat, s.lon, 'flood');
  });
  const generalResult = await page.evaluate(() => {
    const s = P.use('store').get().location.saved;
    return P.use('resilience').cached(s.lat, s.lon, 'general');
  });
  expect(flood.weights).not.toEqual(generalResult.weights);
});

test('blast rings are drawn on mocked tiles after a click on the map', async ({ page, context }) => {
  const tiles = [];
  context.on('request', (r) => { if (r.url().includes('tile.openstreetmap.org')) tiles.push(r.url()); });
  await mockTiles(page);

  await gotoApp(page, '#/map/map');
  await page.locator('#map-load').click();
  await allowConsent(page, 'OpenStreetMap Foundation');
  await expect(page.locator('#map-canvas.leaflet-container')).toBeVisible();

  await gotoApp(page, '#/map/blast');
  await expect(page.locator('.risk-blast .risk-note-strong')).toContainText('not a prediction');
  const map = page.locator('#risk-blast-map.leaflet-container');
  await expect(map).toBeVisible();
  await expect(map.locator('img.leaflet-tile-loaded').first()).toBeVisible();
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.every((u) => u.startsWith('https://tile.openstreetmap.org/'))).toBe(true);

  await expect(map.locator('path[class*="risk-ring-"]')).toHaveCount(0);
  await map.scrollIntoViewIfNeeded();
  await map.click();
  await expect(map.locator('path[class*="risk-ring-"]')).not.toHaveCount(0);
  expect(await map.locator('path[class*="risk-ring-"]').count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator('.risk-blast')).not.toContainText('No ground zero');
  await expect(page.locator('.risk-legend-km').first()).toHaveText(/\d/);
});
