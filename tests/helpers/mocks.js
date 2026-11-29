// Small synthetic API fixtures. Everything here is invented: names, places and figures.
import { readFileSync } from 'node:fs';
import { DEMO_LOCATION, demoState, json, makeTile } from './fixtures.js';

const DAY = 864e5;

export function offset(northKm, eastKm, from = DEMO_LOCATION) {
  const lat = from.lat + northKm / 111.32;
  const lon = from.lon + eastKm / (111.32 * Math.cos((from.lat * Math.PI) / 180));
  return { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
}

let nextId = 1000;
const node = (tags, n, e) => ({ type: 'node', id: (nextId += 1), ...offset(n, e), tags });
const way = (tags, n, e) => ({ type: 'way', id: (nextId += 1), center: offset(n, e), tags });

export const MILITARY_SITES = () => [
  way({ military: 'barracks', name: 'Example Barracks North', operator: 'Example Defence Agency' }, 4.2, 4.5),
  way({ aeroway: 'aerodrome', military: 'airfield', name: 'Example Airfield West' }, 1.5, -14.8),
  way({ landuse: 'military', military: 'training_area' }, -19.5, 2.0),
  way({ military: 'range', name: 'Example Firing Range' }, 9.0, -9.0),
  node({ military: 'bunker', historic: 'yes', name: 'Old bunker (historic)' }, 2.0, 1.0),
  way({ military: 'base', name: 'Far Example Base' }, 60, 0),
];

const amenities = () => [
  node({ amenity: 'hospital', name: 'Demo General Hospital' }, 1.8, -1.2),
  node({ amenity: 'pharmacy', name: 'Market Pharmacy' }, 0.4, 0.3),
  node({ amenity: 'fire_station', name: 'Fire Station Centre' }, -0.9, 1.1),
  node({ amenity: 'police', name: 'Police Station Centre' }, 0.7, -0.6),
  node({ emergency: 'assembly_point', name: 'Assembly point Town Park' }, -0.5, -0.4),
  node({ amenity: 'fuel', name: 'Example Fuel' }, 2.4, 2.2),
  node({ shop: 'supermarket', name: 'Corner Market' }, 0.3, -0.2),
  node({ amenity: 'drinking_water' }, 0.1, 0.1),
];

const strategic = () => [
  node({ power: 'substation', voltage: '380000', name: 'Example Substation' }, 12, 8),
  node({ railway: 'station', train: 'yes', name: 'Demo city Central' }, 0.6, -0.8),
  way({ aeroway: 'aerodrome', iata: 'XXD', name: 'Demo Regional Airport' }, 28, 14),
];

const context = () => [
  ...[1400, 6, 3, 40, 2, 900, 45, 60, 30].map((n) => ({ type: 'count', id: 0, tags: { ways: String(n), relations: '0', total: String(n) } })),
  { type: 'node', id: 1, ...offset(0, 0), tags: { name: 'Demo city', place: 'city', population: '1200000' } },
  { type: 'node', id: 2, ...offset(-30, 40), tags: { name: 'Example Town', place: 'town', population: '60000' } },
];

export function overpassBody(query) {
  if (/"military"~/.test(query)) return MILITARY_SITES();
  if (/out count/.test(query)) return context();
  if (/"power"="substation"/.test(query)) return strategic();
  return amenities();
}

/* Routes every Overpass mirror; `calls` collects the query kinds served. */
export async function mockOverpass(target, calls = []) {
  const handler = (route) => {
    const body = route.request().postData() || '';
    const query = new URLSearchParams(body).get('data') || '';
    const elements = overpassBody(query);
    calls.push(/"military"~/.test(query) ? 'military' : /out count/.test(query) ? 'context' : /substation/.test(query) ? 'strategic' : 'amenities');
    return json(route, { version: 0.6, generator: 'synthetic', osm3s: { timestamp_osm_base: '2026-11-28T00:00:00Z' }, elements });
  };
  await target.route('https://overpass-api.de/api/interpreter', handler);
  await target.route('https://overpass.private.coffee/api/interpreter', handler);
}

export async function mockOpenMeteo(target, { floodPeak = 260 } = {}) {
  await target.route('https://api.open-meteo.com/v1/elevation**', (route) => json(route, { elevation: [519] }));
  await target.route('https://flood-api.open-meteo.com/v1/flood**', (route) => {
    const time = [];
    const q = [];
    const qMax = [];
    for (let d = -92; d < 30; d += 1) {
      time.push(new Date(Date.now() + d * DAY).toISOString().slice(0, 10));
      const base = 52 + 6 * Math.sin(d / 5);
      const value = d >= 3 && d <= 8 ? floodPeak : base;
      q.push(Math.round(value * 10) / 10);
      qMax.push(Math.round(value * 11) / 10);
    }
    return json(route, { latitude: 48.14, longitude: 11.58, daily: { time, river_discharge: q, river_discharge_max: qMax } });
  });
  await target.route('https://api.open-meteo.com/v1/forecast**', (route) => {
    const hours = Array.from({ length: 24 }, (_, i) => `2026-11-29T${String(i).padStart(2, '0')}:00`);
    return json(route, {
      hourly: {
        time: hours,
        wind_speed_500hPa: hours.map(() => 38), wind_direction_500hPa: hours.map(() => 250),
        wind_speed_850hPa: hours.map(() => 22), wind_direction_850hPa: hours.map(() => 240),
      },
    });
  });
}

export async function mockUsgs(target) {
  await target.route('https://earthquake.usgs.gov/fdsnws/event/1/count**', (route) => json(route, { count: 2, maxAllowed: 20000 }));
}

/* Neutral gray tiles for every OSM tile request. */
export async function mockTiles(page, target = page.context()) {
  let png = null;
  await target.route(/^https:\/\/([a-c]\.)?tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png/, async (route) => {
    if (!png) png = await makeTile(page);
    return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png });
  });
}

export const CONSENT_ALL_OVERPASS = {
  'overpass:overpass-api.de': '2026-11-01T10:00:00.000Z',
  'overpass:overpass.private.coffee': '2026-11-01T10:00:00.000Z',
};

/* Synthetic RSS feed; titles are invented headlines. */
export function rss(title, items) {
  const now = Date.now();
  const entries = items.map((it, i) => `<item><title>${it.title}</title><link>${it.link || `https://feeds.example.org/item/${i + 1}`}</link><pubDate>${new Date(now - (i + 1) * 37 * 60000).toUTCString()}</pubDate><guid>${title}-${i}</guid></item>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${title}</title><link>https://feeds.example.org/</link><description>Example feed</description>${entries}</channel></rss>`;
}

/* ---------- news ---------- */

const FEEDS = JSON.parse(readFileSync(new URL('../../src/data/feeds.json', import.meta.url), 'utf8')).feeds;
// Built-in feeds and alert services are switched off so only the two synthetic feeds are used.
const OFF = Object.fromEntries([...FEEDS.map((f) => f.id), 'alert_nws', 'alert_usgs', 'alert_swpc_kp'].map((id) => [id, false]));

const CIVIL = 'https://feeds.example.org/civil.xml';
const REGIONAL = 'https://news.example.net/regional.xml';

export function newsState(extra = {}) {
  return demoState({
    settings: { newsRegion: 'world', newsLangs: ['en'] },
    news: {
      customFeeds: [
        { id: 'ex1', label: 'Example feed · Civil protection', url: CIVIL, kind: 'rss' },
        { id: 'ex2', label: 'Example feed · Regional', url: REGIONAL, kind: 'rss' },
      ],
      feedToggles: OFF,
      dismissedAlerts: [],
      lastTab: 'all',
    },
    ...extra,
  });
}

const XSS_TITLE = '<![CDATA[Flood drill <img src=x onerror="window.__xss=1"> & "quotes" <script>window.__xss=2</script> done]]>';

export async function mockFeeds(context, hits) {
  await context.route(CIVIL, (route) => {
    hits.push('civil');
    return route.fulfill({
      status: 200, contentType: 'application/rss+xml', headers: { 'access-control-allow-origin': '*' },
      body: rss('Civil protection (example)', [
        { title: 'Storm warning issued for coastal districts' },
        { title: 'Power grid operator plans maintenance outage' },
        { title: 'Health office reports rise in influenza cases' },
        { title: XSS_TITLE, link: 'javascript:window.__xss=3' },
      ]),
    });
  });
  await context.route(REGIONAL, (route) => {
    hits.push('regional');
    return route.fulfill({
      status: 200, contentType: 'application/rss+xml', headers: { 'access-control-allow-origin': '*' },
      body: rss('Regional (example)', [
        { title: 'Geomagnetic storm may bring northern lights tonight' },
        { title: 'Water utility completes pipeline inspection' },
      ]),
    });
  });
}
