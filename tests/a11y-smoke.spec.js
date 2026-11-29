import { test, expect, seed, demoState, gotoApp } from './helpers/fixtures.js';

const ROUTES = {
  home: [''],
  plan: ['household', 'score', 'family', 'analysis'],
  inventory: ['overview', 'items', 'scan', 'heating', 'expiry'],
  map: ['map', 'index', 'compare', 'blast', 'layers'],
  guides: ['scenarios', 'checklists', 'sources', 'printables'],
  news: ['all', 'alerts', 'weather', 'space', 'security', 'health', 'energy'],
  settings: ['general', 'keys', 'ai', 'feeds', 'layers', 'data', 'about'],
};

for (const [section, tabs] of Object.entries(ROUTES)) {
  test(`${section}: one h1 per tab, six nav links with aria-current, no horizontal overflow`, async ({ page }) => {
    await seed(page, demoState());
    const problems = [];
    for (const tab of tabs) {
      const hash = tab ? `#/${section}/${tab}` : `#/${section}`;
      await gotoApp(page, hash);
      if (tab) await expect(page.locator(`[role="tab"][aria-selected="true"]`).first()).toBeVisible();
      await page.waitForTimeout(80);
      const r = await page.evaluate(() => ({
        h1: document.querySelectorAll('h1').length,
        nav: document.querySelectorAll('nav .nav-link').length,
        current: [...document.querySelectorAll('nav .nav-link[aria-current="page"]')].map((a) => a.dataset.section),
        settingsCurrent: document.querySelector('.masthead .icon-link[href^="#/settings"]')?.getAttribute('aria-current') || null,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        wide: [...document.querySelectorAll('main *')]
          .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.tablist-scroll, .leaflet-container, .pl-table-wrap, .risk-table-wrap, pre'))
          .slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`),
      }));
      if (r.h1 !== 1) problems.push(`${hash}: ${r.h1} h1 elements`);
      if (r.nav !== 6) problems.push(`${hash}: ${r.nav} nav links`);
      const wanted = section === 'settings' ? [] : [section];
      if (JSON.stringify(r.current) !== JSON.stringify(wanted)) problems.push(`${hash}: aria-current on [${r.current}]`);
      if (section === 'settings' && r.settingsCurrent !== 'page') problems.push(`${hash}: settings link lacks aria-current`);
      if (r.overflow > 0) problems.push(`${hash}: horizontal overflow ${r.overflow}px (${r.wide.join(', ')})`);
    }
    expect(problems).toEqual([]);
  });
}
