// Design switch: Editorial (light) and Defcon (dark). Tokens, persistence, system preference, map tiles.
import { test, expect, seed, demoState, gotoApp, flushState } from './helpers/fixtures.js';
import { mockTiles } from './helpers/mocks.js';

const token = (page, name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);

test('switching to Defcon applies dark tokens at once and survives a reload', async ({ page }) => {
  await seed(page, demoState());
  await gotoApp(page, '#/settings/general');
  expect(await theme(page)).toBe('editorial');
  const lightBg = await token(page, '--bg');

  await page.locator('#settings-theme').selectOption('defcon');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'defcon');
  const darkBg = await token(page, '--bg');
  expect(darkBg).not.toBe(lightBg);
  expect(await token(page, '--ink')).not.toBe('#15130F');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', darkBg);
  await expect(page.locator('#toasts')).toContainText('Defcon');
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bodyBg).not.toBe('rgb(247, 245, 240)');

  await flushState(page);
  /* the design must already be set when the document is parsed, before the app boots */
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      window.__themeAtParse = document.documentElement.dataset.theme;
    }, { once: true });
  });
  await page.reload();
  await page.waitForSelector('html.is-booted');
  expect(await page.evaluate(() => window.__themeAtParse)).toBe('defcon');
  expect(await theme(page)).toBe('defcon');
  await expect(page.locator('#settings-theme')).toHaveValue('defcon');

  await page.locator('#settings-theme').selectOption('editorial');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'editorial');
  expect(await token(page, '--bg')).toBe(lightBg);
});

test('follow system uses Defcon in dark mode and Editorial in light mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await seed(page, demoState({ settings: { theme: 'system' } }));
  await gotoApp(page, '#/home');
  expect(await theme(page)).toBe('defcon');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'editorial');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'defcon');
});

test('map tiles are darkened in Defcon only and overlays redraw on a switch', async ({ page }) => {
  await mockTiles(page);
  await seed(page, demoState({ settings: { theme: 'defcon' }, consent: { 'osm-tiles': '2026-11-01T09:00:00.000Z' } }));
  await gotoApp(page, '#/map/map');
  const pane = page.locator('#map-canvas .leaflet-tile-pane');
  await expect(page.locator('#map-canvas img.leaflet-tile-loaded').first()).toBeVisible();
  expect(await pane.evaluate((el) => getComputedStyle(el).filter)).toContain('invert');

  const events = await page.evaluate(() => {
    const seen = [];
    P.use('events').on('theme:change', (e) => seen.push(e.theme));
    P.use('store').update((s) => { s.settings.theme = 'editorial'; });
    return seen;
  });
  expect(events).toEqual(['editorial']);
  expect(await pane.evaluate((el) => getComputedStyle(el).filter)).toBe('none');
});

test('print always uses the light design', async ({ page }) => {
  await seed(page, demoState({ settings: { theme: 'defcon' } }));
  await gotoApp(page, '#/home');
  await page.emulateMedia({ media: 'print' });
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(255, 255, 255)');
  await page.emulateMedia({ media: 'screen' });
});

test('no shared-hosting warning on an own origin; About names where data stays', async ({ page }) => {
  await seed(page, demoState());
  await gotoApp(page, '#/settings/keys');
  await expect(page.locator('.origin-note')).toHaveCount(0);
  await gotoApp(page, '#/settings/about');
  await expect(page.locator('main')).toContainText("Data stays in this browser's storage for this site.");
  await expect(page.locator('main')).not.toContainText('localhost:');
});
