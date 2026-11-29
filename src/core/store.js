P.define('store', (use) => {
  const SCHEMA_VERSION = 1;
  const DB_NAME = 'prepper';
  const LS_STATE = 'prepper.state';
  const LS_KEYS = 'prepper.keys';
  const events = use('events');

  function defaults() {
    const now = new Date().toISOString();
    return {
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
      settings: {
        lang: null, country: null, units: 'metric', motion: 'system', theme: 'editorial',
        tickerEnabled: false, newsIntervalMin: 15, newsRegion: 'location', newsLangs: [],
        disclaimerAcceptedAt: null, onboardingDone: false, persistRequested: false,
      },
      household: { members: [], pets: [] },
      inventory: { items: [] },
      heating: {
        appliances: [], fuels: [], chimneyInspected: null, coDetector: false, smokeDetector: false,
        extinguisher: false, fireBlanket: false, heatedRooms: 1,
      },
      plan: {
        meetingPoints: [], contacts: [],
        checks: { writtenPlan: false, practiced: false, documentsCopied: false, cashReserve: false, radioKnown: false, neighborContact: false },
        notes: '', scenarioChecks: {},
      },
      location: { saved: null, compare: null },
      resilience: {
        scenario: 'general',
        sliders: { urbanRural: null, remoteness: null, cohesion: 0.5, helpers: 0, heatIndependence: null },
      },
      community: { knowNeighbors: 0, localGroups: false, volunteerFire: false, sharedResources: false },
      selfProtection: { enabled: false, capable: false, members: 0, weight: 0.03, includeInAI: false, includeInExport: false },
      consent: {},
      layers: { enabled: {}, militaryRadiusKm: 25 },
      news: { customFeeds: [], dismissedAlerts: [], lastTab: 'all' },
      ai: { provider: 'openai', endpoint: '', model: '', redact: { names: true, coords: true, contacts: true, selfProtection: true }, lastAnalysis: null },
      byo: { customLayers: [] },
      scoreHistory: [],
    };
  }

  const migrations = {
    0: (s) => {
      s.schemaVersion = 1;
      return s;
    },
  };

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

  function migrate(obj) {
    let s = clone(obj);
    let v = Number.isInteger(s.schemaVersion) ? s.schemaVersion : 0;
    while (v < SCHEMA_VERSION) {
      const step = migrations[v];
      if (!step) throw new Error('common.importErrors.invalid');
      s = step(s) || s;
      v += 1;
      s.schemaVersion = v;
    }
    return s;
  }

  function fill(target, def) {
    for (const [k, dv] of Object.entries(def)) {
      const tv = target[k];
      if (tv === undefined) target[k] = clone(dv);
      else if (isObj(dv) && !isObj(tv)) target[k] = clone(dv);
      else if (Array.isArray(dv) && !Array.isArray(tv)) target[k] = clone(dv);
      else if (isObj(dv) && Object.keys(dv).length) fill(tv, dv);
    }
    return target;
  }

  function normalize(obj) {
    const def = defaults();
    const out = {};
    for (const k of Object.keys(def)) if (obj[k] !== undefined) out[k] = obj[k];
    return fill(out, def);
  }

  let state = defaults();
  let db = null;
  let mode = 'memory';
  let readyPromise = null;
  let loaded = false;
  const cacheMem = new Map();

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('no indexedDB'));
      let req;
      try {
        req = indexedDB.open(DB_NAME, 1);
      } catch (e) {
        return reject(e);
      }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('indexedDB blocked'));
    });
  }

  function tx(storeName, fn, rw = 'readonly') {
    return new Promise((resolve, reject) => {
      const t = db.transaction(storeName, rw);
      const req = fn(t.objectStore(storeName));
      t.oncomplete = () => resolve(req?.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  function lsGet(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function lsSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  async function load() {
    let stored = null;
    try {
      db = await openDb();
      mode = 'indexeddb';
      stored = await tx('kv', (s) => s.get('state'));
      const entries = await new Promise((resolve, reject) => {
        const t = db.transaction('cache', 'readonly');
        const out = [];
        const req = t.objectStore('cache').openCursor();
        req.onsuccess = () => {
          const c = req.result;
          if (c) {
            out.push([c.key, c.value]);
            c.continue();
          } else resolve(out);
        };
        req.onerror = () => reject(req.error);
      });
      for (const [k, v] of entries) cacheMem.set(k, v);
    } catch {
      db = null;
      mode = 'localstorage';
    }
    const mirror = lsGet(LS_STATE);
    const candidates = [stored, mirror].filter(isObj);
    if (candidates.length === 2 && newer(mirror, stored)) candidates.reverse();
    let chosen = null;
    for (const c of candidates) {
      try {
        state = normalize(migrate(c));
        chosen = c;
        break;
      } catch (err) {
        console.error('store: stored state could not be migrated', err);
      }
    }
    if (!chosen) state = defaults();
    if (mode === 'indexeddb' && mirror !== null) {
      if (chosen !== mirror || await persistNow()) dropMirror();
    }
    loaded = true;
  }

  /* True when a has a later updatedAt than b; ISO timestamps compare as strings. */
  function newer(a, b) {
    const ta = typeof a.updatedAt === 'string' ? a.updatedAt : '';
    const tb = typeof b.updatedAt === 'string' ? b.updatedAt : '';
    return ta > tb;
  }

  function dropMirror() {
    try {
      localStorage.removeItem(LS_STATE);
    } catch {
      /* storage may be unavailable; the copy in IndexedDB is authoritative */
    }
  }

  /* Synchronous copy for page hide: an IndexedDB write started while the page unloads may
     never complete, so the latest state also goes to localStorage, unless it is too large. */
  const MIRROR_MAX = 2 * 1024 * 1024;
  function writeMirror() {
    if (mode !== 'indexeddb') return;
    let json;
    try {
      json = JSON.stringify(state);
    } catch {
      return;
    }
    if (json.length > MIRROR_MAX) {
      dropMirror();
      return;
    }
    try {
      localStorage.setItem(LS_STATE, json);
    } catch {
      /* quota or privacy mode: IndexedDB remains the only copy */
    }
  }

  function ready() {
    if (!readyPromise) readyPromise = load();
    return readyPromise;
  }

  async function persistNow() {
    persist.cancel();
    if (db) {
      try {
        await tx('kv', (s) => s.put(state, 'state'), 'readwrite');
        return true;
      } catch (err) {
        console.error('store: IndexedDB write failed, falling back to localStorage', err);
      }
    }
    lsSet(LS_STATE, state);
    return false;
  }

  const persist = use('util').debounce(() => {
    persistNow();
  }, 250);

  function get() {
    return state;
  }

  function update(fn) {
    const draft = clone(state);
    const result = fn(draft);
    const changed = Object.keys(draft).filter((k) => JSON.stringify(draft[k]) !== JSON.stringify(state[k]));
    if (!changed.length) return result;
    draft.updatedAt = new Date().toISOString();
    state = draft;
    persist();
    events.emit('state:change', changed);
    return result;
  }

  async function reset() {
    const fresh = defaults();
    const changed = Object.keys(fresh);
    state = fresh;
    await persistNow();
    await cache.clear();
    events.emit('state:change', changed);
  }

  function exportData({ includeSelfProtection = false } = {}) {
    const data = clone(state);
    if (!includeSelfProtection && !state.selfProtection?.includeInExport) delete data.selfProtection;
    return { app: 'prepper', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
  }

  function validateShape(s) {
    const def = defaults();
    for (const [k, dv] of Object.entries(def)) {
      if (s[k] === undefined) continue;
      if (isObj(dv) && !isObj(s[k])) return false;
      if (Array.isArray(dv) && !Array.isArray(s[k])) return false;
    }
    const arrays = [s.household?.members, s.household?.pets, s.inventory?.items, s.plan?.contacts, s.plan?.meetingPoints];
    return arrays.every((a) => a === undefined || Array.isArray(a));
  }

  const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function scrub(v) {
    if (Array.isArray(v)) return v.map(scrub);
    if (!isObj(v)) return v;
    const out = {};
    for (const [k, x] of Object.entries(v)) if (!BAD_KEYS.has(k)) out[k] = scrub(x);
    return out;
  }

  function prepareImport(obj) {
    if (!isObj(obj)) throw new Error('common.importErrors.notJson');
    if (obj.app !== 'prepper' || !isObj(obj.data)) throw new Error('common.importErrors.notPrepper');
    const version = Number.isInteger(obj.schemaVersion) ? obj.schemaVersion : obj.data.schemaVersion;
    if (Number.isInteger(version) && version > SCHEMA_VERSION) throw new Error('common.importErrors.newer');
    const incoming = { ...scrub(obj.data), schemaVersion: Number.isInteger(version) ? version : 0 };
    if (!validateShape(incoming)) throw new Error('common.importErrors.invalid');
    return normalize(migrate(incoming));
  }

  function hostOf(u) {
    if (typeof u !== 'string' || !u.trim()) return null;
    try {
      return new URL(u.trim()).host || null;
    } catch {
      return null;
    }
  }

  /* Hosts a backup would make the app contact, for the import confirmation. */
  function inspectImport(obj) {
    const s = prepareImport(obj);
    const hosts = [];
    const add = (kind, url, label) => {
      const host = hostOf(url);
      if (host && !hosts.some((x) => x.kind === kind && x.host === host)) hosts.push({ kind, host, label: label ? String(label).slice(0, 80) : null });
    };
    add('ai', s.ai?.endpoint);
    if (isObj(s.ai?.vision)) add('ai', s.ai.vision.endpoint);
    for (const f of Array.isArray(s.news?.customFeeds) ? s.news.customFeeds : []) add('feed', f?.url, f?.label);
    for (const l of Array.isArray(s.byo?.customLayers) ? s.byo.customLayers : []) add('layer', l?.url, l?.label);
    const cur = state.ai || {};
    const aiDiffers = ['provider', 'endpoint', 'model'].some((k) => String(s.ai?.[k] ?? '') !== String(cur[k] ?? ''))
      || JSON.stringify(s.ai?.vision ?? null) !== JSON.stringify(cur.vision ?? null);
    return { hosts, aiDiffers, aiHosts: hosts.filter((x) => x.kind === 'ai').map((x) => x.host) };
  }

  /* Privacy-relevant settings never come back from a file: consent is asked again, redaction
     is fully on, self-protection stays out of AI and exports, and the AI endpoint, provider and
     model stay as they are unless the user explicitly restores them. */
  async function importData(obj, { restoreAi = false } = {}) {
    const migrated = prepareImport(obj);
    const def = defaults();
    migrated.consent = {};
    migrated.ai = isObj(migrated.ai) ? migrated.ai : def.ai;
    migrated.ai.redact = { ...def.ai.redact };
    migrated.selfProtection.includeInAI = false;
    migrated.selfProtection.includeInExport = false;
    if (!restoreAi) {
      const cur = state.ai || def.ai;
      migrated.ai.provider = cur.provider ?? def.ai.provider;
      migrated.ai.endpoint = cur.endpoint ?? '';
      migrated.ai.model = cur.model ?? '';
      if (cur.vision !== undefined) migrated.ai.vision = clone(cur.vision);
      else delete migrated.ai.vision;
    }
    migrated.updatedAt = new Date().toISOString();
    const changed = Object.keys(migrated);
    state = migrated;
    await persistNow();
    events.emit('state:change', changed);
    return state;
  }

  const cache = {
    get(id) {
      return cacheMem.get(id) || null;
    },
    async set(id, data) {
      const entry = { fetchedAt: new Date().toISOString(), data };
      cacheMem.set(id, entry);
      if (db) {
        try {
          await tx('cache', (s) => s.put(entry, id), 'readwrite');
        } catch (err) {
          console.error('store: cache write failed', err);
        }
      }
      return entry;
    },
    async delete(id) {
      cacheMem.delete(id);
      if (db) await tx('cache', (s) => s.delete(id), 'readwrite').catch(() => {});
    },
    async clear() {
      cacheMem.clear();
      if (db) await tx('cache', (s) => s.clear(), 'readwrite').catch(() => {});
    },
    list() {
      return [...cacheMem.entries()].map(([id, e]) => ({ id, fetchedAt: e.fetchedAt }));
    },
  };

  const keys = {
    get(name) {
      return (lsGet(LS_KEYS) || {})[name] ?? null;
    },
    set(name, value) {
      const all = lsGet(LS_KEYS) || {};
      if (value == null || value === '') delete all[name];
      else all[name] = String(value);
      lsSet(LS_KEYS, all);
    },
    all() {
      return { ...(lsGet(LS_KEYS) || {}) };
    },
    clear() {
      try {
        localStorage.removeItem(LS_KEYS);
      } catch {
        /* nothing stored when storage is unavailable */
      }
    },
  };

  function flushOnHide() {
    if (!loaded) return;
    events.emit('store:beforehide');
    writeMirror();
    persistNow();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushOnHide();
  });
  window.addEventListener('pagehide', flushOnHide);

  return {
    SCHEMA_VERSION, migrations, defaults, ready, get, update, reset, migrate,
    exportData, importData, inspectImport, cache, keys, flush: persistNow,
    mode: () => mode,
  };
});
