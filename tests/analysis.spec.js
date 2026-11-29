import { test, expect, seed, demoState, gotoApp, json, isProject } from './helpers/fixtures.js';

const ENDPOINT = 'https://llm.example.test/v1/chat/completions';
const KEY = 'sk-qa-0000000000000000';
const NAMES = ['Alex', 'Robin', 'Kim', 'Jordan'];

test.beforeEach(async ({}, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-portrait'), 'desktop, iPad landscape and phone cover the analysis tab');
});

test('without a key: engine analysis and an AI placeholder, nothing sent', async ({ page, context }) => {
  const sent = [];
  await context.route(ENDPOINT, (route) => { sent.push(route.request().url()); return route.abort(); });
  await seed(page, demoState());
  await gotoApp(page, '#/plan/analysis');
  const engine = page.locator('.pl-engine');
  await expect(engine).toBeVisible();
  await expect(engine.locator('h2, h3').first()).toBeVisible();
  await expect(engine).toContainText(/\d/);
  const ai = page.locator('.pl-ai');
  await expect(ai.locator('.ai-placeholder')).toBeVisible();
  await expect(ai).toContainText('AI analysis is off');
  await expect(ai.locator('#ai-setup-plan')).toHaveAttribute('href', '#/settings/ai');
  await expect(ai.locator('#ai-send-plan')).toHaveCount(0);
  expect(sent).toHaveLength(0);
});

test('with a mocked OpenAI-compatible endpoint: redacted preview, exact payload, labeled reply', async ({ page, context }) => {
  const requests = [];
  await context.route(ENDPOINT, async (route) => {
    const req = route.request();
    requests.push({ body: req.postDataJSON(), auth: req.headers().authorization });
    return json(route, {
      id: 'cmpl-qa', model: 'qa-model',
      choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '## Summary\nWater covers the household for several days.\n\n- Add a second water canister\n- Practise the plan once' } }],
    });
  });
  await seed(page, demoState({ ai: { provider: 'openai', endpoint: ENDPOINT, model: 'qa-model' } }), { keys: { aiKey: KEY } });
  await gotoApp(page, '#/plan/analysis');

  await expect(page.locator('.pl-engine')).toBeVisible();
  const panel = page.locator('.ai-panel');
  await expect(panel.locator('.ai-config')).toContainText('llm.example.test');
  for (const id of ['names', 'coords', 'contacts']) await expect(page.locator(`#ai-plan-redact-${id}`)).toBeChecked();

  await page.locator('#ai-send-plan').click();
  const dlg = page.locator('dialog.modal[open]');
  await expect(dlg.locator('.modal-title')).toHaveText('What will be sent');
  await expect(dlg.locator('.ai-host').first()).toHaveText('llm.example.test');
  const preview = await dlg.locator('pre.ai-preview-json').first().textContent();
  for (const name of NAMES) expect(preview).not.toContain(name);
  expect(preview).not.toContain('Demo city');
  expect(preview).not.toContain('48.137');
  expect(preview).not.toContain('11.575');
  expect(preview).not.toContain('+49');
  expect(preview).not.toContain(KEY);
  const payload = JSON.parse(preview);
  expect(payload.app).toBe('prepper');
  const coords = [];
  JSON.stringify(payload, (k, v) => { if (['lat', 'lon'].includes(k) && typeof v === 'number') coords.push(v); return v; });
  for (const c of coords) expect(Math.round(c * 10) / 10).toBe(c);
  expect(requests).toHaveLength(0);

  await dlg.getByRole('button', { name: 'Send to llm.example.test' }).click();
  const result = panel.locator('.ai-result');
  await expect(result).toBeVisible();
  expect(requests).toHaveLength(1);
  const user = requests[0].body.messages.find((m) => m.role === 'user');
  expect(user.content).toBe(preview);
  expect(requests[0].body.model).toBe('qa-model');
  expect(requests[0].auth).toBe(`Bearer ${KEY}`);
  expect(JSON.stringify(requests[0].body)).not.toContain(KEY);

  await expect(result.locator('.ai-result-head .status')).toContainText('AI-generated');
  await expect(result).toContainText('Water covers the household for several days.');
  await expect(result.locator('.ai-text-list li')).toHaveCount(2);
  await expect(result.locator('.ai-host')).toHaveText('llm.example.test');
});

test('cancel in the preview sends nothing', async ({ page, context }) => {
  const requests = [];
  await context.route(ENDPOINT, (route) => { requests.push(1); return route.abort(); });
  await seed(page, demoState({ ai: { provider: 'openai', endpoint: ENDPOINT, model: 'qa-model' } }), { keys: { aiKey: KEY } });
  await gotoApp(page, '#/plan/analysis');
  await page.locator('#ai-send-plan').click();
  await page.locator('dialog.modal[open]').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('dialog.modal[open]')).toHaveCount(0);
  await expect(page.locator('.ai-result')).toHaveCount(0);
  expect(requests).toHaveLength(0);
});
