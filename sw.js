/* PREPPER service worker. The build copies this file to ./sw.js and injects the version. */
'use strict';

const VERSION = '9153d11f90bd';
const SHELL_PREFIX = 'prepper-shell-';
const SHELL = SHELL_PREFIX + VERSION;
const TILES = 'prepper-tiles';
const RUNTIME = 'prepper-runtime';
const KEEP = [SHELL, TILES, RUNTIME];

const INDEX = './index.html';
const CORE = ['./', INDEX, './manifest.webmanifest'];
const ICONS = [
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

const NAV_TIMEOUT_MS = 4000;
const TILE_MAX = 400;
const TILE_TTL_MS = 7 * 24 * 3600 * 1000;
const RUNTIME_MAX = 60;
const STAMP = 'x-prepper-cached-at';

const TILE_HOSTS = [
  /(^|\.)tile\.openstreetmap\.(org|de|fr)$/,
  /(^|\.)tile\.opentopomap\.org$/,
  /(^|\.)basemaps\.cartocdn\.com$/,
  /(^|\.)tile\.openstreetmap\.bzh$/,
  /(^|\.)tiles\.stadiamaps\.com$/,
  /^server\.arcgisonline\.com$/,
];
const TILE_PATH = /\/\d{1,2}\/\d+\/\d+(@[23]x)?\.(png|jpe?g|webp)$/i;
const AI_HOSTS = [/(^|\.)openai\.com$/, /(^|\.)anthropic\.com$/, /(^|\.)googleapis\.com$/, /(^|\.)mistral\.ai$/, /(^|\.)openrouter\.ai$/];
const STATIC_EXT = /\.(png|jpe?g|webp|gif|svg|ico|woff2?|css)$/i;

const OFFLINE_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>PREPPER - offline</title>'
  + '<style>body{margin:0;font:16px/1.5 Georgia,serif;background:#F7F5F0;color:#15130F;display:grid;place-items:center;min-height:100vh}'
  + 'main{max-width:34rem;padding:24px}h1{font-size:1.75rem;letter-spacing:.12em;margin:0 0 12px}'
  + 'h1 span{display:inline-block;width:.3em;height:.3em;border-radius:50%;background:#D9411E;margin-left:2px}'
  + 'p{margin:0 0 10px;color:#4A463F;font-family:system-ui,sans-serif}</style></head><body><main>'
  + '<h1>PREPPER<span></span></h1>'
  + '<p>You are offline and the app has not been saved on this device yet. Open PREPPER once while online to make it available offline.</p>'
  + '<p lang="de">Du bist offline und die App ist auf diesem Gerät noch nicht gespeichert. Öffne PREPPER einmal mit Internetverbindung.</p>'
  + '<p lang="fr">Vous êtes hors ligne et l’application n’est pas encore enregistrée sur cet appareil. Ouvrez PREPPER une fois en ligne.</p>'
  + '<p lang="es">Estás sin conexión y la aplicación aún no está guardada en este dispositivo. Abre PREPPER una vez con conexión.</p>'
  + '</main></body></html>';

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
    await Promise.allSettled(ICONS.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith('prepper-') && !KEEP.includes(n))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (type === 'CACHE_STATS') {
    event.waitUntil(cacheStats().then((stats) => {
      const msg = { type: 'CACHE_STATS', version: VERSION, stats };
      if (event.ports && event.ports[0]) event.ports[0].postMessage(msg);
      else if (event.source) event.source.postMessage(msg);
    }));
  }
});

async function cacheStats() {
  const stats = {};
  for (const name of await caches.keys()) {
    if (!name.startsWith('prepper-')) continue;
    const cache = await caches.open(name);
    stats[name] = (await cache.keys()).length;
  }
  return stats;
}

function isAi(url) {
  return AI_HOSTS.some((re) => re.test(url.hostname))
    || /\/v1\/(chat|messages|completions|responses)/.test(url.pathname);
}

function isTile(url, request) {
  if (url.protocol !== 'https:') return false;
  if (TILE_HOSTS.some((re) => re.test(url.hostname))) return true;
  return request.destination === 'image' && TILE_PATH.test(url.pathname) && !url.search;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.headers.has('authorization')) return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (isAi(url)) return;

  if (request.mode === 'navigate') {
    if (url.origin === self.location.origin) event.respondWith(navigate(event));
    return;
  }
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('/sw.js')) return;
    const precached = [...CORE, ...ICONS].some((u) => scopeUrl(u) === url.origin + url.pathname);
    if (precached) event.respondWith(shellAsset(request));
    else if (STATIC_EXT.test(url.pathname)) event.respondWith(runtimeAsset(event));
    return;
  }
  if (isTile(url, request)) event.respondWith(tile(event));
});

async function cachedShell() {
  const cache = await caches.open(SHELL);
  return (await cache.match(INDEX)) || (await cache.match('./'));
}

async function navigate(event) {
  const url = new URL(event.request.url);
  const isApp = url.pathname === new URL(self.registration.scope).pathname || url.pathname.endsWith('/index.html');
  const network = fetch(event.request);
  event.waitUntil(network.then(async (res) => {
    const type = res.headers.get('content-type') || '';
    if (res.ok && isApp && type.includes('text/html')) {
      const copy = res.clone();
      const cache = await caches.open(SHELL);
      await cache.put(INDEX, copy);
    }
  }).catch(() => {}));

  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve('timeout'), NAV_TIMEOUT_MS);
  });
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== 'timeout') return first;
    const cached = await cachedShell();
    return cached || await network;
  } catch {
    const cached = await cachedShell();
    if (cached) return cached;
    return new Response(OFFLINE_HTML, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
  } finally {
    clearTimeout(timer);
  }
}

async function shellAsset(request) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

function stamped(res) {
  const headers = new Headers(res.headers);
  headers.set(STAMP, String(Date.now()));
  return res.blob().then((body) => new Response(body, { status: res.status, statusText: res.statusText, headers }));
}

// One trim run per cache at a time. A put that lands while a run is in progress marks it
// dirty, and the run repeats until the cache is at or below its limit.
const trimming = new Map();
async function trimOnce(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const excess = keys.length - max;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}
function trim(name, max) {
  const active = trimming.get(name);
  if (active) {
    active.again = true;
    return active.run;
  }
  const state = { again: false, run: null };
  state.run = (async () => {
    do {
      state.again = false;
      await trimOnce(name, max);
    } while (state.again);
  })().finally(() => trimming.delete(name));
  trimming.set(name, state);
  return state.run;
}

async function runtimeAsset(event) {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(event.request);
  const refresh = fetch(event.request).then(async (res) => {
    if (res.ok && res.type === 'basic') {
      await cache.put(event.request, res.clone());
      await trim(RUNTIME, RUNTIME_MAX);
    }
    return res;
  });
  if (hit) {
    event.waitUntil(refresh.catch(() => {}));
    return hit;
  }
  return refresh;
}

function maxAge(res) {
  const m = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
  return m ? Number(m[1]) * 1000 : TILE_TTL_MS;
}

// Tiles are cached only as the user views them (no prefetching, per the OSM tile usage policy).
// The request is upgraded to CORS so the stored response is not opaque: opaque entries are
// counted with a large padding against the storage quota.
async function tile(event) {
  const request = event.request;
  const cache = await caches.open(TILES);
  const hit = await cache.match(request.url);
  if (hit) {
    const at = Number(hit.headers.get(STAMP)) || 0;
    if (Date.now() - at < maxAge(hit)) return hit;
  }
  let res;
  try {
    res = await fetch(request.url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' });
  } catch {
    if (hit) return hit;
    return fetch(request);
  }
  if (!res.ok) return hit || res;
  const copy = await stamped(res.clone());
  event.waitUntil(cache.put(request.url, copy).then(() => trim(TILES, TILE_MAX)).catch(() => {}));
  return res;
}
