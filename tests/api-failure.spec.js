import { test, expect, seed, demoState, gotoApp, allowConsent, isProject } from './helpers/fixtures.js';

const FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/**';

const CASES = [
  {
    name: 'HTTP 500',
    handler: (route) => route.fulfill({ status: 500, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: 'Internal Server Error' }),
    message: /HTTP 500/,
  },
  {
    name: 'HTTP 429 rate limit',
    handler: (route) => route.fulfill({ status: 429, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*', 'retry-after': '120' }, body: 'Too Many Requests' }),
    message: /Too many requests/,
  },
  {
    name: 'blocked request (CORS)',
    handler: (route) => route.abort('failed'),
    message: /CORS/,
  },
];

test.beforeEach(async ({}, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape', 'ipad-portrait'), 'error rendering is viewport independent; desktop and phone run it');
});

for (const c of CASES) {
  test(`a layer shows a clear message for ${c.name}`, async ({ page, context }) => {
    let hits = 0;
    await context.route(FEED, (route) => { hits += 1; return c.handler(route); });
    await seed(page, demoState());
    await gotoApp(page, '#/map/layers');

    const row = page.locator('.lt-row[data-layer="quakes-world"]');
    await row.scrollIntoViewIfNeeded();
    await row.locator('label.lt-name').click();
    await allowConsent(page, 'USGS');
    await expect.poll(() => hits).toBeGreaterThan(0);

    await expect(row.locator('.lt-meta .status')).toHaveClass(/status-warning/);
    await expect(row.locator('.lt-meta')).toContainText('could not load');
    await row.locator('.lt-more').click();
    const error = row.locator('.lt-error');
    await expect(error).toBeVisible();
    await expect(error).toContainText(c.message);
    await expect(page.locator('.lt-row[data-layer="quakes-world"] input[role="switch"]')).toBeChecked();
  });
}
