import { readFile } from 'node:fs/promises';
import { test, expect, seed, demoState, gotoApp, stateOf, flushState, isProject } from './helpers/fixtures.js';

test.use({ serviceWorkers: 'allow' });

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape'), 'desktop, iPad portrait and phone cover the offline app');
  await seed(page, demoState());
});

async function controlled(page) {
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker?.ready;
    return !!reg?.active && !!navigator.serviceWorker.controller;
  }, null, { timeout: 15000 });
}

test('service worker registers and controls the page', async ({ page }) => {
  await gotoApp(page);
  await controlled(page);
  const info = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const names = await caches.keys();
    const shell = names.find((n) => n.startsWith('prepper-shell-'));
    const keys = shell ? (await (await caches.open(shell)).keys()).map((r) => new URL(r.url).pathname) : [];
    return { scope: reg.scope, script: reg.active.scriptURL, shell, keys };
  });
  expect(info.script).toMatch(/\/sw\.js$/);
  expect(info.scope).toBe('http://localhost:4173/');
  expect(info.shell).toBeTruthy();
  expect(info.keys).toEqual(expect.arrayContaining(['/index.html', '/manifest.webmanifest']));
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifest).toMatch(/manifest\.webmanifest$/);
});

test('offline reload renders the app, an item can be added and a backup exported', async ({ page, context }, testInfo) => {
  await gotoApp(page, '#/inventory/items');
  await controlled(page);
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('html.is-booted');
  await expect(page.locator('main h1')).toHaveText('Supplies and stock');
  await expect(page.locator('.nav-link')).toHaveCount(6);
  await expect(page.locator('.pwa-offline')).toBeVisible();
  await expect(page.locator('.offline-pill')).not.toHaveAttribute('hidden', '');
  await expect(page.locator('.inv-row', { hasText: 'Rice' })).toBeVisible();

  await page.locator('#inv-add').click();
  const form = page.locator('dialog.modal[open]');
  await form.getByLabel(/^Name/).fill('Candles (offline)');
  await form.getByLabel('Category').selectOption('light');
  await form.getByLabel(/^Quantity/).fill('10');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.inv-row', { hasText: 'Candles (offline)' })).toBeVisible();
  await flushState(page);

  await page.reload();
  await page.waitForSelector('html.is-booted');
  await expect(page.locator('.inv-row', { hasText: 'Candles (offline)' })).toBeVisible();

  await gotoApp(page, '#/settings/data');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#settings-export').click()]);
  const path = testInfo.outputPath('offline-backup.json');
  await download.saveAs(path);
  const backup = JSON.parse(await readFile(path, 'utf8'));
  expect(backup.app).toBe('prepper');
  expect(backup.data.inventory.items.some((i) => i.name === 'Candles (offline)')).toBe(true);
  expect((await stateOf(page)).inventory.items.length).toBe(backup.data.inventory.items.length);
  await context.setOffline(false);
});
