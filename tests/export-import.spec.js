import { readFile } from 'node:fs/promises';
import { test, expect, seed, demoState, gotoApp, stateOf, isProject } from './helpers/fixtures.js';

const AI_ENDPOINT = 'https://llm.example.test/v1/chat/completions';

const withPrivacySettings = () => demoState({
  consent: { nominatim: '2026-01-01T00:00:00.000Z', 'osm-tiles': '2026-01-01T00:00:00.000Z' },
  ai: { provider: 'openai', endpoint: AI_ENDPOINT, model: 'qa-model', redact: { names: false, coords: false, contacts: true, selfProtection: true } },
  selfProtection: { enabled: true, capable: true, members: 1, weight: 0.03, includeInAI: true, includeInExport: false },
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-landscape', 'ipad-portrait'), 'storage logic is viewport independent');
});

async function exportBackup(page, testInfo, name) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#settings-export').click()]);
  expect(download.suggestedFilename()).toMatch(/^prepper-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = testInfo.outputPath(name);
  await download.saveAs(path);
  return { path, json: JSON.parse(await readFile(path, 'utf8')) };
}

async function resetAll(page) {
  await page.locator('#settings-reset').click();
  await page.locator('dialog.modal[open]').getByRole('button', { name: 'Continue' }).click();
  await page.locator('dialog.modal[open]').getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.locator('.toast', { hasText: 'All data deleted.' })).toBeVisible();
}

async function importFile(page, path) {
  await page.locator('#settings-import-file').setInputFiles(path);
  const dlg = page.locator('dialog.modal[open]');
  await expect(dlg.locator('.modal-title')).toHaveText('Replace current data?');
  await dlg.getByRole('button', { name: 'Replace and import' }).click();
  await expect(page.locator('.toast', { hasText: 'Backup restored.' })).toBeVisible();
}

const comparable = (s) => {
  const c = JSON.parse(JSON.stringify(s));
  delete c.updatedAt;
  return c;
};

test('export, reset and import restore the same state, with privacy settings sanitized', async ({ page }, testInfo) => {
  await seed(page, withPrivacySettings(), { keys: { aiKey: 'sk-qa-secret-000000' } });
  await gotoApp(page, '#/settings/data');
  const original = await stateOf(page);

  const { path, json } = await exportBackup(page, testInfo, 'backup.json');
  expect(json).toMatchObject({ app: 'prepper', schemaVersion: 1 });
  expect(json.exportedAt).toBeTruthy();
  expect(json.data).not.toHaveProperty('selfProtection');
  expect(JSON.stringify(json)).not.toContain('sk-qa-secret');
  expect(comparable(json.data)).toEqual(comparable({ ...original, selfProtection: undefined }));

  await resetAll(page);
  const wiped = await stateOf(page);
  expect(wiped.inventory.items).toHaveLength(0);
  expect(wiped.household.members).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem('prepper.keys'))).toBeNull();

  await importFile(page, path);
  const restored = await stateOf(page);
  const defaults = await page.evaluate(() => P.use('store').defaults());

  const expected = comparable(json.data);
  expected.consent = {};
  expected.ai.redact = { names: true, coords: true, contacts: true, selfProtection: true };
  expected.ai.endpoint = '';
  expected.ai.model = '';
  expected.selfProtection = defaults.selfProtection;
  expect(comparable(restored)).toEqual(expected);

  await page.reload();
  await page.waitForSelector('html.is-booted');
  expect(comparable(await stateOf(page))).toEqual(expected);
});

test('self-protection is exported only when opted in and never re-enabled for AI on import', async ({ page }, testInfo) => {
  await seed(page, withPrivacySettings());
  await gotoApp(page, '#/settings/data');
  const plain = await exportBackup(page, testInfo, 'plain.json');
  expect(plain.json.data).not.toHaveProperty('selfProtection');

  await page.locator('#settings-export-sp').check();
  const opted = await exportBackup(page, testInfo, 'with-sp.json');
  expect(opted.json.data.selfProtection).toMatchObject({ enabled: true, capable: true, members: 1, includeInAI: true });

  await importFile(page, opted.path);
  const s = await stateOf(page);
  expect(s.selfProtection).toMatchObject({ enabled: true, capable: true, members: 1, includeInAI: false, includeInExport: false });
  expect(s.consent).toEqual({});
});

test('oversize and foreign files are rejected without touching the data', async ({ page }) => {
  await seed(page, demoState());
  await gotoApp(page, '#/settings/data');
  const before = comparable(await stateOf(page));

  const big = Buffer.alloc(5 * 1000 * 1000 + 10, 0x20);
  await page.locator('#settings-import-file').setInputFiles({ name: 'huge.json', mimeType: 'application/json', buffer: big });
  await expect(page.locator('.toast-critical')).toContainText('larger than');
  await expect(page.locator('dialog.modal[open]')).toHaveCount(0);

  await page.locator('#settings-import-file').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other","data":{}}') });
  await expect(page.locator('.toast-critical', { hasText: 'not a PREPPER backup' })).toBeVisible();

  await page.locator('#settings-import-file').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{not json') });
  await expect(page.locator('.toast-critical', { hasText: 'not valid JSON' })).toBeVisible();

  expect(comparable(await stateOf(page))).toEqual(before);
});
