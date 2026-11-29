import { test, expect, seed, demoState, gotoApp, stateOf, isProject } from './helpers/fixtures.js';

const emptyHeating = {
  appliances: [], fuels: [], chimneyInspected: null, coDetector: false, smokeDetector: false, extinguisher: false, fireBlanket: false, heatedRooms: 1,
};

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape'), 'desktop, iPad portrait and phone cover the heating page');
  await seed(page, demoState({ heating: emptyHeating }));
});

test('wood stove plus firewood shows heat days', async ({ page }) => {
  await gotoApp(page, '#/inventory/heating');
  const heatKpi = page.locator('.heat-kpis .kpi').first();
  await expect(heatKpi.locator('.kpi-value')).toHaveText('–');

  await page.locator('label[for="heat-app-wood_stove"]').click();
  await expect(page.locator('#heat-app-wood_stove')).toBeChecked();
  await page.locator('#heat-fuel-add').click();
  const fuel = page.locator('.heat-fuel').first();
  await expect(fuel.getByLabel('Fuel', { exact: false }).first()).toHaveValue('wood');
  await fuel.locator('input[type="number"]').fill('400');

  const heatDays = async () => Number((await heatKpi.locator('.kpi-value').textContent()).replace(/[^\d.]/g, ''));
  await expect(heatKpi.locator('.kpi-value')).toHaveText(/≈\s*\d/);
  await expect.poll(heatDays).toBeGreaterThan(0);
  const days = await heatDays();
  await expect(heatKpi.locator('.kpi-unit')).toHaveText(/days?/);

  const s = await stateOf(page);
  expect(s.heating.appliances).toContain('wood_stove');
  expect(s.heating.fuels[0]).toMatchObject({ type: 'wood', amount: 400 });

  // More fuel, more days.
  await fuel.locator('input[type="number"]').fill('800');
  await expect.poll(heatDays).toBeGreaterThan(days);
});

test('a combustion appliance without CO alarm raises a critical warning', async ({ page }) => {
  await gotoApp(page, '#/inventory/heating');
  await expect(page.locator('[data-warn="noCo"]')).toHaveCount(0);
  await page.locator('label[for="heat-app-wood_stove"]').click();

  const warn = page.locator('[data-warn="noCo"]');
  await expect(warn).toBeVisible();
  await expect(warn.locator('.status')).toHaveClass(/status-critical/);
  await expect(warn).toContainText('carbon monoxide');
  await expect(page.locator('.heat-warning').first()).toHaveAttribute('data-warn', 'noCo');

  await page.locator('#heat-coDetector').check();
  await expect(page.locator('[data-warn="noCo"]')).toHaveCount(0);
});
