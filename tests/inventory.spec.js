import { test, expect, seed, demoState, gotoApp, allowConsent, stateOf, json, isProject } from './helpers/fixtures.js';

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape', 'ipad-portrait'), 'desktop and phone cover the inventory flows');
  await seed(page, demoState());
});

const modal = (page) => page.locator('dialog.modal[open]');

test('add an item by hand, edit it and delete it', async ({ page }) => {
  await gotoApp(page, '#/inventory/items');
  const before = (await stateOf(page)).inventory.items.length;

  await page.locator('#inv-add').click();
  const form = modal(page);
  await expect(form.locator('.modal-title')).toHaveText('Add item');
  await form.getByLabel(/^Name/).fill('Canned soup (test)');
  await form.getByLabel('Category').selectOption('food');
  await form.getByLabel(/^Quantity/).fill('4');
  await form.getByLabel('Energy per unit').fill('250');
  await form.getByLabel('Storage place').fill('Pantry');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(modal(page)).toHaveCount(0);

  const row = page.locator('.inv-row', { hasText: 'Canned soup (test)' });
  await expect(row).toHaveCount(1);
  await expect(row.locator('.inv-qty-val')).toContainText('4');
  let items = (await stateOf(page)).inventory.items;
  expect(items).toHaveLength(before + 1);
  expect(items.find((i) => i.name === 'Canned soup (test)')).toMatchObject({ category: 'food', quantity: 4, kcalPerUnit: 250, location: 'Pantry' });

  await row.getByRole('button', { name: 'Edit Canned soup (test)' }).click();
  await expect(modal(page).locator('.modal-title')).toHaveText('Edit item');
  await modal(page).getByLabel(/^Quantity/).fill('9');
  await modal(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(row.locator('.inv-qty-val')).toContainText('9');
  items = (await stateOf(page)).inventory.items;
  expect(items.find((i) => i.name === 'Canned soup (test)').quantity).toBe(9);

  await row.getByRole('button', { name: 'Delete Canned soup (test)' }).click();
  const confirm = modal(page);
  await expect(confirm).toContainText('Canned soup (test)');
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.inv-row', { hasText: 'Canned soup (test)' })).toHaveCount(0);
  expect((await stateOf(page)).inventory.items).toHaveLength(before);
});

test('form validation keeps the dialog open without a name', async ({ page }) => {
  await gotoApp(page, '#/inventory/items');
  await page.locator('#inv-add').click();
  await modal(page).getByRole('button', { name: 'Add', exact: true }).click();
  await expect(modal(page)).toHaveCount(1);
  await expect(modal(page).getByLabel(/^Name/)).toHaveAttribute('aria-invalid', 'true');
});

test('expiry warnings group expired and soon-expiring items', async ({ page }) => {
  await gotoApp(page, '#/inventory/expiry');
  const expired = page.locator('.inv-row-exp', { hasText: 'Oat flakes' });
  await expect(expired.locator('.status')).toHaveClass(/status-critical/);
  await expect(expired).toContainText('4 days ago');
  await expect(page.locator('.inv-row-exp', { hasText: 'Canned beans' }).locator('.status')).toHaveClass(/status-warning/);
  await expect(page.locator('.inv-row-exp', { hasText: 'First aid kit' }).locator('.status')).toHaveClass(/status-watch/);
  await expect(page.locator('.inv-row-exp', { hasText: 'Rice' })).toHaveCount(0);

  await gotoApp(page, '#/inventory/overview');
  const kpi = page.locator('.inv-kpis .kpi', { hasText: 'Expiring' });
  await expect(kpi).toContainText('1 expired');

  await gotoApp(page, '#/inventory/items');
  await expect(page.locator('.inv-row', { hasText: 'Oat flakes' }).locator('.status-critical')).toBeVisible();
});

test('scan tab falls back to the bundled decoder without BarcodeDetector', async ({ page }) => {
  await page.addInitScript(() => {
    delete window.BarcodeDetector;
  });
  await gotoApp(page, '#/inventory/scan');
  const panel = page.locator('[data-engine]');
  await expect(panel).toHaveAttribute('data-engine', 'zxing');
  await expect(page.locator('.inv-engine')).toContainText('bundled ZXing');
  await expect(page.locator('.inv-scan-status')).not.toHaveText(/Preparing/i);
  await expect(page.locator('#inv-code')).toBeEditable();
});

test('manual barcode looks up Open Food Facts after consent and prefills the form', async ({ page }) => {
  const code = '2000000123455';
  const hits = [];
  await page.route('https://world.openfoodfacts.org/api/v2/product/**', (route) => {
    hits.push(route.request().url());
    return json(route, {
      status: 1,
      code,
      product: {
        product_name: 'Lentil stew',
        brands: 'Example Pantry',
        quantity: '400 g',
        nutriments: { 'energy-kcal_100g': 90 },
        categories_tags: ['en:meals', 'en:canned-foods'],
      },
    });
  });
  await gotoApp(page, '#/inventory/scan');
  await page.locator('#inv-code').fill(code);
  await page.locator('#inv-code-go').click();
  expect(hits).toHaveLength(0);
  await allowConsent(page, 'Open Food Facts');

  const result = page.locator('#inv-scan-result');
  await expect(result).toContainText('Found in Open Food Facts');
  await expect(result).toContainText('Lentil stew');
  expect(hits).toHaveLength(1);
  expect(hits[0]).toContain(`/product/${code}.json`);

  // A hit opens the prefilled form directly; the result keeps a button to reopen it.
  await expect(result.locator('#inv-scan-add')).toBeAttached();
  const form = modal(page);
  await expect(form.getByLabel(/^Name/)).toHaveValue('Lentil stew (Example Pantry)');
  await expect(form.getByLabel('Category')).toHaveValue('food');
  await expect(form.getByLabel('Energy per unit')).toHaveValue('360');
  await expect(form.getByLabel('Barcode')).toHaveValue(code);
  await expect(form.locator('.inv-derivation')).toContainText('360');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(modal(page)).toHaveCount(0);
  const added = (await stateOf(page)).inventory.items.find((i) => i.barcode === code);
  expect(added).toMatchObject({ name: 'Lentil stew (Example Pantry)', kcalPerUnit: 360, category: 'food' });
});
