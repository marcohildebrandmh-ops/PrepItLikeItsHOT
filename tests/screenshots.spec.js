// Documentation screenshots: SCREENSHOTS=1 npx playwright test tests/screenshots.spec.js --project chromium-desktop
// Fictional demo household, synthetic API responses and neutral gray map tiles only.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, seed, gotoApp, json } from './helpers/fixtures.js';
import { newsState, mockFeeds, mockOverpass, mockOpenMeteo, mockUsgs, mockTiles, CONSENT_ALL_OVERPASS } from './helpers/mocks.js';

const OUT = fileURLToPath(new URL('../docs/img/', import.meta.url));
const AI_ENDPOINT = 'https://llm.example.test/v1/chat/completions';
const NEWS_CONSENT = { 'news:custom:feeds.example.org': '2026-11-01T09:00:00.000Z', 'news:custom:news.example.net': '2026-11-01T09:00:00.000Z' };
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

const DAY = 864e5;
const history = () => [31, 38, 43, 47, 51].map((score, i) => ({ date: new Date(Date.now() - (40 - i * 9) * DAY).toISOString().slice(0, 10), score }));

function screenshotState(extra = {}) {
  return newsState({
    settings: { newsRegion: 'world', newsLangs: ['en'], motion: 'reduce' },
    consent: {
      ...CONSENT_ALL_OVERPASS, ...NEWS_CONSENT,
      openmeteo: '2026-11-01T09:00:00.000Z', usgs: '2026-11-01T09:00:00.000Z', 'osm-tiles': '2026-11-01T09:00:00.000Z',
    },
    scoreHistory: history(),
    ...extra,
  });
}

test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to regenerate docs/img');

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

test.beforeEach(async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-desktop', 'screenshots set their own viewport; one project is enough');
  await mockOverpass(context);
  await mockOpenMeteo(context);
  await mockUsgs(context);
  await mockFeeds(context, []);
  await mockTiles(page);
});

/* Fill the caches the way a returning user would have them: index, nearby places, military list, news. */
async function warm(page) {
  await page.evaluate(async () => {
    const loc = P.use('store').get().location.saved;
    await P.use('resilience').compute(loc.lat, loc.lon, { network: true, ask: false });
    await P.use('infra').fetchMilitary({ interactive: false });
    await P.use('news').refresh({ manual: true });
    await P.use('store').flush();
  });
}

async function shot(page, name) {
  await page.evaluate(() => {
    document.getElementById('toasts')?.replaceChildren();
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}${name}`, animations: 'disabled', caret: 'hide' });
}

/* Scroll so that `selector` sits just below the sticky masthead, then capture the viewport. */
async function shotAt(page, name, selector, gap = 20) {
  await page.evaluate(([sel, g]) => {
    const el = document.querySelector(sel);
    const head = document.querySelector('.masthead')?.getBoundingClientRect().height || 0;
    if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - head - g));
    document.getElementById('toasts')?.replaceChildren();
    document.activeElement?.blur?.();
  }, [selector, gap]);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}${name}`, animations: 'disabled', caret: 'hide' });
}

test.describe('iPad landscape', () => {
  test.use({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });

  test('home, plan, inventory, heating, guides, settings', async ({ page }) => {
    await seed(page, screenshotState(), { keys: { corsProxy: 'https://proxy.example.org/?url={url}' } });
    await gotoApp(page, '#/home');
    await warm(page);
    await gotoApp(page, '#/plan/household');
    await gotoApp(page, '#/home');
    await expect(page.locator('main h1')).toBeVisible();
    await shot(page, 'home.png');

    await gotoApp(page, '#/plan/household');
    await shotAt(page, 'plan-household.png', '.tablist-scroll');

    await gotoApp(page, '#/plan/score');
    await expect(page.locator('.pl-ring .ring-value')).toHaveText(/\d/);
    await shotAt(page, 'plan-score.png', '.tablist-scroll');

    await gotoApp(page, '#/inventory/items');
    await expect(page.locator('.inv-row').first()).toBeVisible();
    await shotAt(page, 'inventory.png', '.tablist-scroll');

    await gotoApp(page, '#/inventory/heating');
    await shotAt(page, 'heating.png', '.tablist-scroll');

    await gotoApp(page, '#/guides/scenarios/nuclear_detonation');
    await shotAt(page, 'scenario.png', '.tablist-scroll');

    await gotoApp(page, '#/settings/keys');
    await shotAt(page, 'settings-keys.png', '.tablist-scroll');
  });

  test('scan with a product found in Open Food Facts', async ({ page, context }) => {
    await context.route('https://world.openfoodfacts.org/api/v2/product/**', (route) => json(route, {
      status: 1, code: '2000000123455',
      product: { product_name: 'Lentil stew', brands: 'Example Pantry', quantity: '400 g', nutriments: { 'energy-kcal_100g': 90 }, categories_tags: ['en:meals'] },
    }));
    await page.addInitScript(() => { delete window.BarcodeDetector; });
    await seed(page, screenshotState({ consent: { openfoodfacts: '2026-11-01T09:00:00.000Z' } }));
    await gotoApp(page, '#/inventory/scan');
    await page.locator('#inv-code').fill('2000000123455');
    await page.locator('#inv-code-go').click();
    await expect(page.locator('dialog.modal[open]')).toBeVisible();
    await page.locator('dialog.modal[open]').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('#inv-scan-result')).toContainText('Lentil stew');
    await shotAt(page, 'scan.png', 'section.block:has(#inv-code)');
  });

  test('map, military list, blast and resilience', async ({ page }) => {
    await seed(page, screenshotState({ layers: { enabled: { infra: true, military: true }, militaryRadiusKm: 25 } }));
    await gotoApp(page, '#/home');
    await page.evaluate(async () => {
      const loc = P.use('store').get().location.saved;
      await P.use('infra').fetchAmenities({ interactive: false });
      await P.use('infra').fetchMilitary({ interactive: false });
      await P.use('resilience').compute(loc.lat, loc.lon, { network: true, ask: false });
      await P.use('store').flush();
    });

    await gotoApp(page, '#/map/map');
    const map = page.locator('#map-canvas.leaflet-container');
    await expect(map).toBeVisible();
    await expect(map.locator('img.leaflet-tile-loaded').first()).toBeVisible();
    await page.waitForTimeout(800);
    const size = await page.evaluate(() => document.getElementById('map-canvas').clientWidth);
    // Leaflet keeps the width it had before the Nearby column appeared; a resize event re-measures it.
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.evaluate(() => {
      const loc = P.use('store').get().location.saved;
      P.use('map').focus(loc.lat, loc.lon, 13);
    });
    expect(size).toBeGreaterThan(300);
    await page.waitForTimeout(800);
    await shotAt(page, 'map-layers.png', '.tablist-scroll');

    await gotoApp(page, '#/map/layers/military');
    await expect(page.locator('#infra-mil-rows > li')).toHaveCount(4);
    // The route focuses the load button after a short delay; let that happen before blurring.
    await page.waitForTimeout(600);
    await shotAt(page, 'military.png', '.infra-mil .infra-notes');

    await gotoApp(page, '#/map/blast');
    const blastMap = page.locator('#risk-blast-map.leaflet-container');
    await expect(blastMap.locator('img.leaflet-tile-loaded').first()).toBeVisible();
    await blastMap.scrollIntoViewIfNeeded();
    await blastMap.click();
    await expect(blastMap.locator('path[class*="risk-ring-"]')).not.toHaveCount(0);
    await page.waitForTimeout(900);
    await shotAt(page, 'blast.png', '.risk-blast-controls');

    await gotoApp(page, '#/map/index');
    await expect(page.locator('.risk-overall')).toHaveAttribute('data-band', /low|moderate|elevated|high/);
    await shotAt(page, 'resilience.png', '.risk-overall');
  });

  test('news with the ticker', async ({ page }) => {
    await seed(page, screenshotState({ settings: { newsRegion: 'world', newsLangs: ['en'], motion: 'reduce', tickerEnabled: true } }));
    await gotoApp(page, '#/news/all');
    await expect(page.locator('.news-list > li').first()).toBeVisible();
    await expect(page.locator('#ticker-slot .ticker-link')).toBeVisible();
    await shot(page, 'news-ticker.png');
  });

  test('analysis with an AI reply', async ({ page, context }) => {
    await context.route(AI_ENDPOINT, (route) => json(route, {
      id: 'cmpl-demo', model: 'demo-model',
      choices: [{
        index: 0, finish_reason: 'stop', message: {
          role: 'assistant',
          content: [
            '## Where you stand',
            'Water and food cover the household for roughly the official target. Heating is solid; light and power are the weakest areas.',
            '',
            '## Next two weeks',
            '- Add a second 10 L water canister for the dog and for hygiene.',
            '- Store spare batteries for the crank radio and the headlamps.',
            '- Walk the route to the meeting point once with the whole household.',
          ].join('\n'),
        },
      }],
    }));
    await seed(page, screenshotState({ ai: { provider: 'openai', endpoint: AI_ENDPOINT, model: 'demo-model' } }), { keys: { aiKey: 'sk-demo-0000000000000000' } });
    await gotoApp(page, '#/home');
    await warm(page);
    await gotoApp(page, '#/plan/analysis');
    await page.locator('#ai-send-plan').click();
    await page.locator('dialog.modal[open]').getByRole('button', { name: /^Send to/ }).click();
    await expect(page.locator('.ai-result')).toBeVisible();
    await shotAt(page, 'analysis.png', '.ai-result', 220);
  });
});

test.describe('iPad Safari', () => {
  test.use({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, userAgent: IPAD_UA });

  test('add to home screen hint', async ({ page }) => {
    await seed(page, screenshotState());
    await gotoApp(page, '#/home');
    await expect(page.locator('.pwa-hint')).toBeVisible();
    await shot(page, 'install-ipad.png');
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test('home on a phone', async ({ page }) => {
    await seed(page, screenshotState());
    await gotoApp(page, '#/home');
    await warm(page);
    await gotoApp(page, '#/plan/score');
    await gotoApp(page, '#/home');
    await shot(page, 'mobile.png');
  });
});

