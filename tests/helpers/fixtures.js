// Shared fixtures: external network blocked, console/CSP errors fail the test, demo state seeding.
import { test as base, expect } from '@playwright/test';

export { expect };

export const DEMO_LOCATION = { lat: 48.137, lon: 11.575, label: 'Demo city', countryCode: 'DE' };

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;
const DAY = 864e5;

const isoDay = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);

/* A fictional household. Names are generic first names, the location is a public city centre. */
export function demoState(overrides = {}) {
  const now = new Date().toISOString();
  const item = (id, name, category, quantity, unit, extra = {}) => ({
    id, name, category, quantity, unit, kcalPerUnit: null, litersPerUnit: null, whPerUnit: null, expiry: null,
    location: 'Cellar', barcode: null, notes: '', addedAt: now, updatedAt: now, ...extra,
  });
  const state = {
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    settings: {
      lang: 'en', country: 'DE', units: 'metric', motion: 'reduce', tickerEnabled: false, newsIntervalMin: 15,
      newsRegion: 'location', newsLangs: [], disclaimerAcceptedAt: now, onboardingDone: true, persistRequested: true,
    },
    household: {
      members: [
        { id: 'm1', name: 'Alex', ageGroup: 'adult', activity: 'moderate', pregnantOrNursing: false, needs: '' },
        { id: 'm2', name: 'Robin', ageGroup: 'adult', activity: 'high', pregnantOrNursing: false, needs: '' },
        { id: 'm3', name: 'Kim', ageGroup: 'child', activity: 'moderate', pregnantOrNursing: false, needs: '' },
      ],
      pets: [{ id: 'p1', kind: 'dog', count: 1, sizeKg: 20, notes: '' }],
    },
    inventory: {
      items: [
        item('i1', 'Bottled water 1.5 L', 'water', 12, 'pcs', { litersPerUnit: 1.5, expiry: isoDay(300) }),
        item('i2', 'Rice', 'food', 5, 'kg', { kcalPerUnit: 3600, expiry: isoDay(500) }),
        item('i3', 'Canned beans', 'food', 12, 'can', { kcalPerUnit: 400, expiry: isoDay(20) }),
        item('i4', 'Oat flakes', 'food', 3, 'kg', { kcalPerUnit: 3700, expiry: isoDay(-4) }),
        item('i5', 'Power bank 20000 mAh', 'power', 2, 'pcs', { whPerUnit: 74 }),
        item('i6', 'Crank radio', 'comms', 1, 'pcs', { location: 'Hallway' }),
        item('i7', 'LED headlamp', 'light', 3, 'pcs', { location: 'Hallway' }),
        item('i8', 'First aid kit', 'medical', 1, 'pcs', { expiry: isoDay(70), location: 'Bathroom' }),
        item('i9', 'AA batteries', 'batteries', 24, 'pcs', { whPerUnit: 3.6 }),
      ],
    },
    heating: {
      appliances: ['wood_stove', 'gas_camping_stove'],
      fuels: [{ id: 'f1', type: 'wood', amount: 300, unit: 'kg' }, { id: 'f2', type: 'gas', amount: 6, unit: 'cartridge' }],
      chimneyInspected: isoDay(-120), coDetector: true, smokeDetector: true, extinguisher: true, fireBlanket: false, heatedRooms: 1,
    },
    plan: {
      meetingPoints: [{ id: 'mp1', label: 'Town hall square', address: 'Market square 1', kind: 'outside' }],
      contacts: [{ id: 'c1', name: 'Jordan', phone: '+49 000 0000000', relation: 'Relative', outOfArea: true }],
      checks: { writtenPlan: true, practiced: false, documentsCopied: true, cashReserve: false, radioKnown: true, neighborContact: false },
      notes: '', scenarioChecks: {},
    },
    location: { saved: { ...DEMO_LOCATION, setAt: now }, compare: null },
    resilience: { scenario: 'general', sliders: { urbanRural: null, remoteness: null, cohesion: 0.5, helpers: 0, heatIndependence: null } },
    community: { knowNeighbors: 2, localGroups: false, volunteerFire: true, sharedResources: false },
    selfProtection: { enabled: false, capable: false, members: 0, weight: 0.03, includeInAI: false, includeInExport: false },
    consent: {},
    layers: { enabled: {}, militaryRadiusKm: 25 },
    news: { customFeeds: [], dismissedAlerts: [], lastTab: 'all' },
    ai: { provider: 'openai', endpoint: '', model: '', redact: { names: true, coords: true, contacts: true, selfProtection: true }, lastAnalysis: null },
    byo: { customLayers: [] },
    scoreHistory: [],
  };
  return deepMerge(state, overrides);
}

/* A fresh first-run state: nothing accepted yet. */
export function freshState(overrides = {}) {
  return deepMerge({ schemaVersion: 1, settings: { lang: null, disclaimerAcceptedAt: null, onboardingDone: false } }, overrides);
}

function deepMerge(target, src) {
  for (const [k, v] of Object.entries(src || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) deepMerge(target[k], v);
    else target[k] = v;
  }
  return target;
}

/* Seed state before the app boots. IndexedDB wins over localStorage once the app has saved,
   so reloads keep whatever the test changed. */
export async function seed(page, state, { keys } = {}) {
  await page.addInitScript(([s, k]) => {
    try {
      localStorage.setItem('prepper.state', JSON.stringify(s));
      if (k) localStorage.setItem('prepper.keys', JSON.stringify(k));
    } catch {
      /* storage unavailable */
    }
  }, [state, keys || null]);
}

export async function gotoApp(page, hash = '#/home') {
  await page.goto(`/index.html${hash}`);
  await page.waitForSelector('html.is-booted');
  await page.waitForSelector('main .page');
}

/* Accept the mandatory disclaimer of the first-run flow. */
export async function acceptDisclaimer(page) {
  const dlg = page.locator('dialog.onb[open]');
  await expect(dlg).toBeVisible();
  await dlg.locator('#onb-accept').check();
  await dlg.locator('[data-k="accept"]').click();
}

/* Grant the third-party consent dialog that is currently open. */
export async function allowConsent(page, provider) {
  const dlg = page.locator('dialog.modal[open]').filter({ has: page.locator('.consent') });
  await expect(dlg).toBeVisible();
  if (provider) await expect(dlg.locator('.modal-title')).toContainText(provider);
  const title = await dlg.locator('.modal-title').textContent();
  await dlg.getByRole('button', { name: 'Allow', exact: true }).click();
  // Another consent dialog may follow at once; wait only for this one to close.
  await expect(page.locator('dialog.modal[open] .modal-title', { hasText: title })).toHaveCount(0);
}

export async function stateOf(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(P.use('store').get())));
}

export async function flushState(page) {
  await page.evaluate(() => P.use('store').flush());
}

/* Light-gray PNG tile with a subtle grid, generated in the browser so no real map tiles are used. */
export async function makeTile(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ECEAE4';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#DEDBD3';
    g.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) {
      g.beginPath();
      g.moveTo(i + 0.5, 0);
      g.lineTo(i + 0.5, 256);
      g.moveTo(0, i + 0.5);
      g.lineTo(256, i + 0.5);
      g.stroke();
    }
    g.strokeStyle = '#D3CFC5';
    g.strokeRect(0.5, 0.5, 255, 255);
    return c.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}

export const json = (route, body, status = 200, headers = {}) => route.fulfill({
  status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...headers }, body: JSON.stringify(body),
});

const IGNORED = [
  /^Failed to load resource/,
];

export const test = base.extend({
  /* Console error patterns a spec expects (for example a deliberate HTTP 500). */
  allowedErrors: [[], { option: true }],

  context: async ({ context }, use, testInfo) => {
    const blocked = [];
    await context.route((url) => !LOCAL.test(url.href) && /^https?:/.test(url.protocol), (route) => {
      blocked.push(`${route.request().method()} ${route.request().url().slice(0, 160)}`);
      return route.abort('blockedbyclient');
    });
    await context.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    await use(context);
    if (blocked.length) await testInfo.attach('blocked-external-requests', { body: blocked.join('\n'), contentType: 'text/plain' });
  },

  consoleErrors: [async ({ page, allowedErrors }, use) => {
    const errors = [];
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const text = m.text();
      if (IGNORED.some((re) => re.test(text)) || allowedErrors.some((re) => re.test(text))) return;
      errors.push(text);
    });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    await use(errors);
    expect(errors, 'console errors, page errors or CSP violations').toEqual([]);
  }, { auto: true }],
});

export const isProject = (testInfo, ...names) => names.includes(testInfo.project.name);
