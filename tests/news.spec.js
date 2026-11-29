import { test, expect, seed, gotoApp, allowConsent, flushState, isProject } from './helpers/fixtures.js';
import { newsState, mockFeeds } from './helpers/mocks.js';

test.describe('news feeds', () => {
  test.use({ serviceWorkers: 'allow' });

  test.beforeEach(async ({}, testInfo) => {
    test.skip(isProject(testInfo, 'ipad-landscape', 'ipad-portrait'), 'desktop and phone cover the news section');
  });

  test('consent, items in topic tabs, and cached headlines after an offline reload', async ({ page, context }) => {
    const hits = [];
    await seed(page, newsState());
    await mockFeeds(context, hits);
    await gotoApp(page, '#/news/all');
    await page.waitForFunction(async () => !!(await navigator.serviceWorker?.ready) && !!navigator.serviceWorker.controller, null, { timeout: 15000 });

    // Custom feeds get their consent per source from the sources list (built-in ones from the connect block).
    await expect(page.locator('.news-list')).toHaveCount(0);
    await page.locator('#news-sources-btn').click();
    for (const [label, host] of [['Civil protection', 'feeds.example.org'], ['Regional', 'news.example.net']]) {
      const row = page.locator('.news-src', { hasText: label });
      await row.getByRole('button', { name: 'Allow' }).click();
      expect(hits).toHaveLength(label === 'Regional' ? 1 : 0);
      await allowConsent(page, host);
    }

    const list = page.locator('.news-list > li');
    await expect(list).toHaveCount(6);
    expect(hits.sort()).toEqual(['civil', 'regional']);
    await expect(page.locator('.news-list')).toContainText('Example feed · Civil protection');

    const expectations = [
      ['Weather & Nature', 'Storm warning issued for coastal districts'],
      ['Energy & Supply', 'Power grid operator plans maintenance outage'],
      ['Health', 'Health office reports rise in influenza cases'],
      ['Space Weather', 'Geomagnetic storm may bring northern lights tonight'],
    ];
    for (const [tab, title] of expectations) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('.news-list')).toContainText(title);
      expect(await page.locator('.news-list > li').count()).toBeLessThan(6);
    }

    await page.getByRole('tab', { name: 'All' }).click();
    await expect(list).toHaveCount(6);
    // Changes made in the last 250 ms are not yet saved (see store debounce); save them before the reload.
    await flushState(page);
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('html.is-booted');
    await expect(page.locator('.news-list > li')).toHaveCount(6);
    await expect(page.locator('.news-status')).toContainText('Offline');
    await expect(page.locator('.news-status')).toContainText('Showing 6 saved headlines');
    expect(hits).toHaveLength(2);
    await context.setOffline(false);
  });
});

test.describe('news rendering', () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(isProject(testInfo, 'ipad-landscape', 'ipad-portrait'), 'desktop and phone cover the news section');
  });

  test('markup in a feed title renders as plain text', async ({ page, context }) => {
    const hits = [];
    await seed(page, newsState({ consent: { 'news:custom:feeds.example.org': '2026-11-01T00:00:00.000Z', 'news:custom:news.example.net': '2026-11-01T00:00:00.000Z' } }));
    await mockFeeds(context, hits);
    await gotoApp(page, '#/news/all');
    const item = page.locator('.news-item', { hasText: 'Flood drill' });
    await expect(item).toHaveCount(1);
    const title = item.locator('.news-title');
    await expect(title).toContainText('& "quotes"');
    await expect(title).toContainText('window.__xss=2');
    await expect(page.locator('.news-list img, .news-list script')).toHaveCount(0);
    await expect(page.locator('a[href^="javascript"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });
});

test.describe('ticker', () => {
  test.use({ reducedMotion: 'no-preference' });

  test.beforeEach(async ({}, testInfo) => {
    test.skip(isProject(testInfo, 'ipad-portrait', 'phone'), 'pointer hover is tested on desktop and iPad landscape');
  });

  test('enable, pause on hover and focus, previous and next', async ({ page, context }) => {
    const hits = [];
    await seed(page, newsState({
      settings: { newsRegion: 'world', newsLangs: ['en'], motion: 'full' },
      consent: { 'news:custom:feeds.example.org': '2026-11-01T00:00:00.000Z', 'news:custom:news.example.net': '2026-11-01T00:00:00.000Z' },
    }));
    await mockFeeds(context, hits);
    await gotoApp(page, '#/settings/general');
    await expect(page.locator('#ticker-slot .ticker')).toHaveCount(0);
    await page.locator('#settings-ticker').check();

    const ticker = page.locator('#ticker-slot .ticker');
    await expect(ticker).toBeVisible();
    await expect(ticker).toHaveAttribute('data-mode', 'motion');
    const count = ticker.locator('.ticker-count');
    await expect(count).toHaveText(/^1\/\d+$/);
    const total = Number((await count.textContent()).split('/')[1]);
    expect(total).toBe(6);
    await expect(ticker.locator('.ticker-source')).toContainText('Example feed');

    await page.mouse.move(2, 400);
    await expect(ticker).toHaveAttribute('data-paused', 'false');
    await ticker.locator('.ticker-view').hover();
    await expect(ticker).toHaveAttribute('data-paused', 'true');
    await page.mouse.move(2, 400);
    await expect(ticker).toHaveAttribute('data-paused', 'false');

    const first = await ticker.locator('.ticker-link').textContent();
    await page.locator('#ticker-next').focus();
    await expect(ticker).toHaveAttribute('data-paused', 'true');
    await page.keyboard.press('Enter');
    await expect(count).toHaveText(`2/${total}`);
    await expect(ticker.locator('.ticker-link')).not.toHaveText(first);
    await page.locator('#ticker-prev').click();
    await expect(count).toHaveText(`1/${total}`);
    await expect(ticker.locator('.ticker-link')).toHaveText(first);
    await page.locator('#ticker-prev').click();
    await expect(count).toHaveText(`${total}/${total}`);

    await page.locator('#ticker-pause').click();
    await expect(page.locator('#ticker-pause')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#settings-ticker').focus();
    await page.mouse.move(2, 400);
    await expect(ticker).toHaveAttribute('data-paused', 'true');
    await page.locator('#ticker-pause').click();
    await expect(page.locator('#ticker-pause')).toHaveAttribute('aria-pressed', 'false');
  });
});
