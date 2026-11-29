import { test, expect, seed, demoState, gotoApp, isProject } from './helpers/fixtures.js';

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-portrait'), 'desktop, iPad landscape and phone cover the score page');
  // Very little water so that adding some clearly moves the score.
  await seed(page, demoState({
    inventory: { items: demoState().inventory.items.map((i) => (i.category === 'water' ? { ...i, quantity: 2 } : i)) },
  }));
});

const scoreValue = async (page) => Number(await page.locator('.pl-ring .ring-value').textContent());

test('adding water raises the score', async ({ page }) => {
  await gotoApp(page, '#/plan/score');
  await expect(page.locator('.pl-ring .ring-value')).toHaveText(/^\d+$/);
  const before = await scoreValue(page);
  const waterBefore = await page.locator('.acc[data-sub="water"] .acc-badge').textContent();

  await gotoApp(page, '#/inventory/items');
  await page.locator('#inv-add').click();
  const form = page.locator('dialog.modal[open]');
  await form.getByLabel(/^Name/).fill('Water canister 10 L');
  await form.getByLabel('Category').selectOption('water');
  await form.getByLabel(/^Quantity/).fill('6');
  await form.getByLabel(/^Unit/).selectOption('pcs');
  await form.getByLabel('Litres per unit').fill('10');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form).toHaveCount(0);

  await gotoApp(page, '#/plan/score');
  await expect.poll(() => scoreValue(page)).toBeGreaterThan(before);
  await expect(page.locator('.acc[data-sub="water"] .acc-badge')).not.toHaveText(waterBefore);
});

test('tips are ordered by impact and the calculation is explained', async ({ page }) => {
  await gotoApp(page, '#/plan/score');
  const impacts = page.locator('.block', { hasText: 'Next steps' }).first().locator('.pl-tips > .pl-tip .pl-impact');
  await expect(impacts.first()).toBeVisible();
  const values = (await impacts.allTextContents()).map((s) => Number(s.replace(/[^\d]/g, '')));
  expect(values.length).toBeGreaterThan(1);
  for (let i = 1; i < values.length; i += 1) expect(values[i]).toBeLessThanOrEqual(values[i - 1]);

  const how = page.locator('#pl-how-score-btn');
  await expect(how).toBeVisible();
  await how.click();
  await expect(page.locator('#pl-how-score-panel')).toBeVisible();
  await expect(page.locator('#pl-how-score-panel .pl-weights tbody tr').first()).toBeVisible();
  await expect(page.locator('#pl-how-score-panel .how-formula li')).toHaveCount(4);
});

test('no nested accordions in Plan > Score', async ({ page }) => {
  await gotoApp(page, '#/plan/score');
  const panel = page.locator('main .tabpanel, main .panel').first();
  const buttons = panel.locator('.acc-btn[aria-expanded="false"]');
  for (let guard = 0; guard < 30 && (await buttons.count()) > 0; guard += 1) await buttons.first().click();
  expect(await panel.locator('.acc').count()).toBeGreaterThan(3);
  expect(await panel.locator('.acc .acc').count()).toBe(0);
  // Each area explains its own calculation with a static block instead of a nested accordion.
  await expect(panel.locator('.acc[data-sub="water"] .how-static')).toHaveCount(1);
});
