import { readFileSync } from 'node:fs';
import { test, expect, seed, demoState, gotoApp, isProject } from './helpers/fixtures.js';

const LANGS = ['en', 'de', 'fr', 'es'];
const SECTIONS = ['home', 'plan', 'inventory', 'map', 'guides', 'news'];
const strings = (lang, ns) => JSON.parse(readFileSync(new URL(`../src/i18n/${lang}/${ns}.json`, import.meta.url), 'utf8'));
const NAMESPACES = ['common', 'shell', 'settings', 'engine', 'plan', 'inventory', 'heating', 'ai', 'news', 'map', 'layers', 'infra', 'risk', 'guides', 'scenarios', 'pwa', 'home', 'onboarding'];
const RAW_KEY = new RegExp(`\\b(${NAMESPACES.join('|')})\\.[a-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+\\b`);
// {url} is shown on purpose: it documents the CORS proxy template.
const PLACEHOLDER = /\{(?!url\})[a-z][A-Za-z]*\}/;

const ROUTES = [
  '#/home', '#/plan/household', '#/plan/score', '#/plan/family', '#/plan/analysis',
  '#/inventory/overview', '#/inventory/items', '#/inventory/scan', '#/inventory/heating', '#/inventory/expiry',
  '#/map/map', '#/map/index', '#/map/compare', '#/map/blast', '#/map/layers',
  '#/guides/scenarios', '#/guides/checklists', '#/guides/sources', '#/guides/printables',
  '#/news/all', '#/news/alerts', '#/settings/general', '#/settings/keys', '#/settings/ai', '#/settings/data', '#/settings/about',
];

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(isProject(testInfo, 'ipad-portrait', 'phone'), 'language logic is viewport independent; desktop and iPad landscape run it');
  await seed(page, demoState());
});

test('switching en/de/fr/es changes nav labels and headings', async ({ page }) => {
  await gotoApp(page, '#/inventory/overview');
  for (const lang of [...LANGS.slice(1), 'en']) {
    await page.locator('#lang-select, .lang-select').first().selectOption(lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    const shell = strings(lang, 'shell');
    await expect(page.locator('.nav-link .nav-label')).toHaveText(SECTIONS.map((s) => shell.nav[s]));
    await expect(page.locator('main h1')).toHaveText(strings(lang, 'inventory').title);
    await expect(page.getByRole('tab', { name: strings(lang, 'inventory').tabs.heating })).toBeVisible();
  }
  for (const lang of ['de', 'fr', 'es']) {
    await page.locator('.lang-select').selectOption(lang);
    for (const [section, ns] of [['plan', 'plan'], ['news', 'news'], ['settings', 'settings']]) {
      await gotoApp(page, `#/${section}`);
      await expect(page.locator('main h1')).toHaveText(strings(lang, ns).title);
    }
  }
  await page.locator('.lang-select').selectOption('en');
  await gotoApp(page, '#/news');
  await expect(page.locator('main h1')).toHaveText(strings('en', 'news').title);
});

for (const lang of LANGS) {
  test(`no raw i18n keys or unfilled placeholders on main routes (${lang})`, async ({ page }) => {
    await seed(page, demoState({ settings: { lang } }));
    const problems = [];
    for (const route of ROUTES) {
      await gotoApp(page, route);
      await page.waitForTimeout(120);
      const text = await page.evaluate(() => document.body.innerText);
      const raw = text.match(RAW_KEY);
      const ph = text.match(PLACEHOLDER);
      if (raw) problems.push(`${route}: raw key "${raw[0]}"`);
      if (ph) problems.push(`${route}: placeholder "${ph[0]}"`);
      expect(await page.locator('html').getAttribute('lang')).toBe(lang);
    }
    expect(problems).toEqual([]);
  });
}
