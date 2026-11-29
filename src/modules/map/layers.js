/*
  Layer registry. Layers are P.define('layer:<id>') modules (see ARCHITECTURE section 5) plus the
  user's custom BYO layers from state.byo.customLayers. Extra optional layer fields understood here:
  needsLocation, regions ['DE'], needsProxy, needsKey ('firmsKey'), tiles (no fetch, image tiles),
  radiusKm, consentId, label/note (plain strings for custom layers).
*/
P.define('layers', (use) => {
  const util = use('util');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const results = new Map();
  const inflight = new Map();
  const customCache = new Map();
  let centerProvider = null;
  const DEFAULT_RADIUS = 50;
  // Failed fetches are retried after 1, 2, 4, 8 ... minutes, at most every 30 minutes; a rate limit
  // waits at least 30 minutes unless the provider names a shorter Retry-After.
  const BACKOFF_BASE_MS = 60000;
  const BACKOFF_MAX_MS = 30 * 60000;
  const failures = new Map();

  function customLayers() {
    const list = store.get().byo?.customLayers || [];
    if (!P.has('layer-custom')) return [];
    const make = use('layer-custom').make;
    return list.map((c) => {
      const sig = JSON.stringify(c);
      const hit = customCache.get(c.id);
      if (hit && hit.sig === sig) return hit.layer;
      const layer = make(c);
      customCache.set(c.id, { sig, layer });
      return layer;
    });
  }

  function all() {
    return [...P.all('layer:'), ...customLayers()].filter((l) => l && typeof l.id === 'string');
  }

  function get(id) {
    return all().find((l) => l.id === id) || null;
  }

  const label = (l) => (l?.label ? l.label : t(l?.labelKey || `layers.${l?.id}.name`));
  const note = (l) => (l?.note != null ? l.note : (l?.noteKey ? t(l.noteKey) : ''));
  const consentId = (l) => l.consentId || l.id;
  const needsLocation = (l) => l.needsLocation ?? (l.sendsCoords && !l.tiles);

  function radius() {
    const r = Number(store.get().layers?.radiusKm);
    return Number.isFinite(r) && r > 0 ? r : DEFAULT_RADIUS;
  }

  function from() {
    const saved = store.get().location?.saved;
    if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) return { lat: saved.lat, lon: saved.lon, saved: true };
    const c = centerProvider?.();
    return c ? { lat: util.round(c.lat, 2), lon: util.round(c.lng ?? c.lon, 2), saved: false } : null;
  }

  function countryCode() {
    const s = store.get();
    return (s.location?.saved?.countryCode || s.settings?.country || '').toUpperCase() || null;
  }

  // Coordinates leave the device rounded to 0.01 degrees (about 1 km).
  function ctxFor(layer) {
    const f = from();
    const km = layer.radiusKm || radius();
    const ctx = { radiusKm: km, countryCode: countryCode() };
    if (f) {
      const lat = util.round(f.lat, 2);
      const lon = util.round(f.lon, 2);
      Object.assign(ctx, { lat, lon, bbox: use('layerkit').bbox(lat, lon, km) });
    }
    return ctx;
  }

  function backoffMs(err, count) {
    const exp = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, count - 1));
    const ra = Number(err?.retryAfter);
    if (Number.isFinite(ra) && ra > 0) return Math.max(ra * 1000, exp);
    if (err?.kind === 'ratelimit') return Math.max(BACKOFF_MAX_MS, exp);
    return exp;
  }

  // Errors that a later retry cannot fix by itself are not counted (consent, missing input).
  const RETRYABLE = new Set(['http', 'timeout', 'cors', 'parse', 'ratelimit', 'overpass', 'offline', 'keyRejected']);

  function noteOutcome(id, r) {
    // A partial result (one of several requests failed) backs off like a failure.
    const part = Array.isArray(r?.data?.failed) && r.data.failed.length ? { kind: r.data.failed[0].kind } : null;
    const err = r?.ok ? part : r?.error;
    if (!err) {
      failures.delete(id);
      return;
    }
    if (!RETRYABLE.has(err.kind)) return;
    const prev = failures.get(id);
    const count = (prev?.count || 0) + 1;
    failures.set(id, { count, failedAt: Date.now(), until: Date.now() + backoffMs(err, count) });
  }

  function retryAt(id) {
    const f = failures.get(id);
    return f && f.until > Date.now() ? f.until : null;
  }

  // Why a layer cannot fetch right now (or null when it can).
  function blocker(layer) {
    if (layer.needsProxy && !store.keys.get('corsProxy')) return { kind: 'needsProxy' };
    if (layer.needsKey && !store.keys.get(layer.needsKey)) return { kind: 'needsKey', key: layer.needsKey };
    const cc = countryCode();
    if (layer.regions?.length && cc && !layer.regions.includes(cc)) return { kind: 'region', regions: layer.regions };
    if (needsLocation(layer) && !from()) return { kind: 'nolocation' };
    return null;
  }

  function availability(layer) {
    if (layer.needsProxy) return 'proxy';
    if (layer.needsKey) return 'key';
    return 'direct';
  }

  function data(id) {
    return store.cache.get(`layer:${id}`);
  }

  function result(id) {
    return results.get(id) || null;
  }

  function enabled(id) {
    return !!store.get().layers?.enabled?.[id];
  }

  function isFresh(layer, cached, ctx) {
    if (!cached) return false;
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (!(age < (layer.ttlMin || 30) * 60000)) return false;
    const at = cached.data?.at;
    if (at && ctx.lat != null && util.haversine(at.lat, at.lon, ctx.lat, ctx.lon) > 3) return false;
    return true;
  }

  function setResult(id, r) {
    results.set(id, r);
    events.emit('layer:data', { id });
  }

  async function refresh(id, { force = false } = {}) {
    const layer = get(id);
    if (!layer) return null;
    if (inflight.has(id)) return inflight.get(id);
    const net = use('net');
    if (layer.tiles && !layer.fetch) {
      const r = { ok: true, data: { tiles: true }, fromCache: false, fetchedAt: null, error: null, tiles: true };
      setResult(id, r);
      return r;
    }
    if (!hasConsent(layer)) {
      const r = { ...cachedResult(id), ok: false, error: { kind: 'consent', message: t('common.net.consent') } };
      setResult(id, r);
      return r;
    }
    const block = blocker(layer);
    if (block) {
      const r = { ...cachedResult(id), ok: false, error: block, blocked: true };
      setResult(id, r);
      return r;
    }
    const ctx = ctxFor(layer);
    const cached = data(id);
    if (!force && isFresh(layer, cached, ctx)) {
      const r = { ok: true, data: cached.data, fromCache: false, fetchedAt: cached.fetchedAt, error: null };
      setResult(id, r);
      return r;
    }
    if (!force && retryAt(id) && results.has(id)) return results.get(id);
    results.set(id, { ...(results.get(id) || cachedResult(id)), loading: true });
    events.emit('layer:data', { id, loading: true });
    const p = (async () => {
      let r;
      try {
        r = await layer.fetch({ ...ctx, force });
      } catch (err) {
        console.error(`layers: ${id} fetch failed`, err);
        r = { ...cachedResult(id), ok: false, error: { kind: 'parse', message: t('common.net.parse') } };
      }
      r = r || { ok: false, data: null, error: { kind: 'parse', message: t('common.net.parse') } };
      noteOutcome(id, r);
      setResult(id, r);
      return r;
    })();
    inflight.set(id, p);
    try {
      return await p;
    } finally {
      inflight.delete(id);
    }
  }

  function cachedResult(id) {
    const c = data(id);
    return c ? { ok: false, data: c.data, fromCache: true, fetchedAt: c.fetchedAt, error: null } : { ok: false, data: null, fromCache: false, fetchedAt: null, error: null };
  }

  function dataSent(layer) {
    if (layer.tiles) return t('layers.consent.tiles');
    if (layer.sendsCoords) return t('layers.consent.coords');
    return t('layers.consent.none');
  }

  // Layers that set provider.consentHandled (infra, military) ask per mirror host themselves.
  function hasConsent(layer) {
    return !!layer.provider?.consentHandled || use('net').consent.has(consentId(layer));
  }

  function askConsent(layer) {
    const p = layer.provider || {};
    if (p.consentHandled) return Promise.resolve(true);
    return use('net').consent.ask(consentId(layer), {
      provider: p.name || label(layer),
      dataSent: dataSent(layer),
      privacyUrl: p.privacy || p.terms || p.url || null,
    });
  }

  async function setEnabled(id, on) {
    const layer = get(id);
    if (!layer) return false;
    if (on) {
      const ok = await askConsent(layer);
      if (!ok) {
        events.emit('layer:data', { id });
        return false;
      }
    }
    store.update((s) => {
      s.layers.enabled = s.layers.enabled || {};
      if (on) s.layers.enabled[id] = true;
      else delete s.layers.enabled[id];
    });
    if (on) refresh(id);
    else events.emit('layer:data', { id });
    return true;
  }

  function enabledLayers() {
    return all().filter((l) => enabled(l.id));
  }

  function refreshEnabled({ force = false } = {}) {
    return Promise.all(enabledLayers().map((l) => refresh(l.id, { force })));
  }

  function revoke(id) {
    const layer = get(id);
    if (!layer) return;
    use('net').consent.revoke(consentId(layer));
    store.update((s) => {
      if (s.layers?.enabled) delete s.layers.enabled[id];
    });
    events.emit('layer:data', { id });
  }

  // Licence-required credit line from the provider registry, as plain text ("(c)" -> "©", links dropped).
  function attributionText(l) {
    const raw = String(l?.provider?.attribution || '').trim();
    if (!raw || raw === 'n/a') return '';
    return raw.replace(/\(c\)/gi, '©').replace(/,?\s*\(?link https?:\/\/[^\s)]+\)?/gi, '').replace(/\s{2,}/g, ' ').trim();
  }

  function errorText(err) {
    if (!err) return '';
    if (err.kind === 'needsProxy') return t('layers.errors.needsProxy');
    if (err.kind === 'needsKey') return t('layers.errors.needsKey', { key: t(`layers.keys.${err.key}`) });
    if (err.kind === 'region') {
      const names = err.regions.map((c) => {
        try {
          return new Intl.DisplayNames([use('i18n').lang()], { type: 'region' }).of(c);
        } catch {
          return c;
        }
      }).join(', ');
      return t('layers.errors.region', { regions: names });
    }
    const own = `layers.errors.${err.kind}`;
    if (use('i18n').has(own)) return t(own, err.params);
    return use('net').errorText(err);
  }

  return {
    all, get, data, result, refresh, enabled, setEnabled, enabledLayers, refreshEnabled, revoke,
    label, note, consentId, hasConsent, blocker, availability, from, ctxFor, radius, errorText, askConsent, dataSent, attributionText, retryAt,
    setCenterProvider: (fn) => { centerProvider = fn; },
  };
});
