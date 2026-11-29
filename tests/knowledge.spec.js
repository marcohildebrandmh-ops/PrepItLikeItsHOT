import { readFileSync } from 'node:fs';
import { test, expect, seed, demoState, gotoApp, isProject } from './helpers/fixtures.js';

const data = JSON.parse(readFileSync(new URL('../src/data/knowledge.json', import.meta.url), 'utf8'));
const media = JSON.parse(readFileSync(new URL('../src/data/knowledge-media.json', import.meta.url), 'utf8'));
const strings = (lang) => JSON.parse(readFileSync(new URL(`../src/i18n/${lang}/knowledge.json`, import.meta.url), 'utf8'));
const LANGS = ['en', 'de', 'fr', 'es'];

test.describe('knowledge data', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(!isProject(testInfo, 'chromium-desktop'), 'data checks are viewport independent');
  });

  test('every article has text in four languages, an illustration with alt text and credited sources', async () => {
    expect(data.articles.length).toBeGreaterThanOrEqual(24);
    const problems = [];
    for (const a of data.articles) {
      if (!a.media.length) problems.push(`${a.id}: no illustration`);
      if (!a.sources.length) problems.push(`${a.id}: no sources`);
      for (const s of a.sources) {
        const src = data.sources[s];
        if (!src?.url?.startsWith('https://') || !src.license || !src.retrieved) problems.push(`${a.id}: incomplete source ${s}`);
      }
      for (const lang of LANGS) {
        const text = strings(lang).a[a.id];
        if (!text?.t || !text?.i) problems.push(`${a.id}/${lang}: missing title or intro`);
        if (Object.keys(text?.s || {}).length !== a.steps) problems.push(`${a.id}/${lang}: step count`);
        if (Object.keys(text?.w || {}).length !== a.warnings.length) problems.push(`${a.id}/${lang}: warning count`);
      }
      for (const m of a.media) {
        const entry = media[m];
        if (!entry) problems.push(`${a.id}: unknown media ${m}`);
        else {
          for (const lang of LANGS) if (!entry.alt?.[lang]) problems.push(`${m}: alt ${lang}`);
          if (entry.kind === 'webp' && !(entry.credit?.author && entry.credit?.license && entry.credit?.sourceUrl)) problems.push(`${m}: credit`);
          if (entry.kind === 'svg' && /<script|foreignObject|\son[a-z]+=|style=/i.test(entry.data)) problems.push(`${m}: unsafe svg`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

test.describe('knowledge tab', () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, demoState());
  });

  test('tab renders categories and articles; deep link opens an article with steps, warnings and sources', async ({ page }) => {
    await gotoApp(page, '#/guides/knowledge');
    await expect(page.getByRole('tab', { name: 'Knowledge' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.k-cat')).toHaveCount(data.categories.length);
    await expect(page.locator('.k-acc')).toHaveCount(data.articles.length);

    await page.locator('.k-chip[data-cat="firstaid"]').click();
    await expect(page.locator('.k-acc')).toHaveCount(data.articles.filter((a) => a.cat === 'firstaid').length);
    await page.locator('.k-chip[data-cat="all"]').click();

    await gotoApp(page, '#/guides/knowledge/water-boil');
    const acc = page.locator('.k-acc[data-article="water-boil"]');
    await expect(acc).toHaveAttribute('data-open', 'true');
    await expect(acc.locator('.acc-title')).toHaveText('Boil water to make it safe');
    await expect(acc.locator('.k-step')).toHaveCount(5);
    await expect(acc.locator('.k-warn .status')).toHaveCount(2);
    await expect(acc.locator('.k-src a').first()).toHaveAttribute('rel', /noopener/);
    await expect(acc.locator('svg.k-svg[role="img"]')).toHaveAttribute('aria-label', /rolling boil/);

    // Opening another article updates the address for sharing.
    await page.locator('.k-acc[data-article="cpr"] .acc-btn').click();
    await expect(page).toHaveURL(/#\/guides\/knowledge\/cpr$/);
  });

  test('photos have alt text and visible credits; the credits list aggregates them', async ({ page }) => {
    await gotoApp(page, '#/guides/knowledge/knot-bends');
    const acc = page.locator('.k-acc[data-article="knot-bends"]');
    const img = acc.locator('img.k-photo').first();
    await expect(img).toBeVisible();
    expect(await img.getAttribute('alt')).toMatch(/square knot/i);
    expect(await img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
    await expect(acc.locator('.k-cap').first()).toContainText('CC BY-SA 4.0');
    await expect(acc.locator('.k-cap a', { hasText: 'Wikimedia Commons' }).first()).toHaveAttribute('href', /^https:\/\/commons\.wikimedia\.org\//);

    const photos = Object.values(media).filter((m) => m.kind === 'webp').length;
    const credits = page.locator('.k-credits');
    await credits.locator('.acc-btn').click();
    await expect(credits.locator('.k-credit[data-media]')).toHaveCount(photos);
    const api = await page.evaluate(() => P.use('knowledge').credits());
    expect(api.images.length).toBe(photos);
    expect(api.own).toBeGreaterThan(0);
  });

  test('switching language translates the tab and the open article', async ({ page }, testInfo) => {
    test.skip(isProject(testInfo, 'ipad-portrait', 'phone'), 'language logic is viewport independent');
    await gotoApp(page, '#/guides/knowledge/stay-warm');
    for (const lang of ['de', 'fr', 'es', 'en']) {
      await page.locator('#lang-select, .lang-select').first().selectOption(lang);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const s = strings(lang);
      await expect(page.locator('.k-head .block-title')).toHaveText(s.title);
      await expect(page.locator('.k-acc[data-article="stay-warm"] .acc-title')).toHaveText(s.a['stay-warm'].t);
      await expect(page.locator('.k-acc[data-article="stay-warm"] svg.k-svg')).toHaveAttribute('aria-label', media.layers.alt[lang]);
    }
  });

  test('no raw i18n keys or placeholders with every article open (en/de/fr/es)', async ({ page }, testInfo) => {
    test.skip(!isProject(testInfo, 'chromium-desktop'), 'text checks are viewport independent');
    const problems = [];
    await gotoApp(page, '#/guides/knowledge');
    for (const lang of LANGS) {
      await page.locator('#lang-select, .lang-select').first().selectOption(lang);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      for (const btn of await page.locator('.k-acc .acc-btn, .k-credits .acc-btn').all()) {
        if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
      }
      const text = await page.evaluate(() => document.querySelector('main').innerText);
      const raw = text.match(/\b(knowledge|guides)\.[a-z][\w-]*(\.[\w-]+)+/);
      const ph = text.match(/\{[a-z]\w*\}/);
      if (raw) problems.push(`${lang}: raw key ${raw[0]}`);
      if (ph) problems.push(`${lang}: placeholder ${ph[0]}`);
    }
    expect(problems).toEqual([]);
  });

  test('search palette finds articles', async ({ page }, testInfo) => {
    test.skip(isProject(testInfo, 'ipad-portrait', 'ipad-landscape'), 'desktop and phone cover the palette');
    await gotoApp(page, '#/home');
    const hits = await page.evaluate(() => P.use('knowledge').list().length);
    expect(hits).toBe(data.articles.length);
    await page.keyboard.press('Control+K');
    await page.locator('.palette-input').fill('bowline');
    const opt = page.locator('.palette-opt', { hasText: 'Bowline' }).first();
    await expect(opt).toBeVisible();
    await opt.click();
    await expect(page).toHaveURL(/#\/guides\/knowledge\/knot-bowline$/);
    await expect(page.locator('.k-acc[data-article="knot-bowline"]')).toHaveAttribute('data-open', 'true');
  });
});

test.describe('knowledge offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(!isProject(testInfo, 'chromium-desktop', 'phone'), 'desktop and phone cover the offline app');
    await seed(page, demoState());
  });

  test('knowledge tab, diagrams and photos render after an offline reload', async ({ page, context }) => {
    await gotoApp(page, '#/guides/knowledge');
    await page.waitForFunction(async () => !!(await navigator.serviceWorker?.ready)?.active && !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    await context.setOffline(true);
    await page.goto('/index.html#/guides/knowledge/heat-indoor');
    await page.waitForSelector('html.is-booted');
    const acc = page.locator('.k-acc[data-article="heat-indoor"]');
    await expect(acc).toHaveAttribute('data-open', 'true');
    await expect(acc.locator('svg.k-svg path').first()).toBeAttached();
    const img = acc.locator('img.k-photo');
    await expect(img).toBeVisible();
    expect(await img.evaluate((el) => el.decode().then(() => el.naturalWidth))).toBeGreaterThan(0);
    await context.setOffline(false);
  });
});
