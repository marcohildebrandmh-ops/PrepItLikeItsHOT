/*
  Place search and reverse geocoding through Nominatim (OSM Foundation). Usage policy: explicit
  submit only (no typeahead), at most one request per second, results cached in memory.
*/
P.define('map-geo', (use) => {
  const util = use('util');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const CONSENT = 'nominatim';
  // Nominatim's usage policy asks clients to identify themselves; the origin-only Referer does that.
  const REFERRER = 'strict-origin-when-cross-origin';
  const PRIVACY = 'https://osmfoundation.org/wiki/Privacy_Policy';
  const memo = new Map();
  let lastAt = 0;
  let queue = Promise.resolve();

  const api = (id) => use('data').get('apis')?.apis?.[id];
  const roundCoord = (n) => util.round(Number(n), 2);

  function askConsent() {
    return use('net').consent.ask(CONSENT, {
      provider: 'Nominatim (OpenStreetMap Foundation)',
      dataSent: t('map.geo.dataSent'),
      privacyUrl: PRIVACY,
    });
  }

  // Serialises requests so that at most one leaves per second.
  function throttled(fn) {
    const run = queue.then(async () => {
      const wait = Math.max(0, 1000 - (Date.now() - lastAt));
      if (wait) await new Promise((r) => setTimeout(r, wait));
      lastAt = Date.now();
      return fn();
    });
    queue = run.catch(() => {});
    return run;
  }

  function placeLabel(addr, fallbackName) {
    if (addr) {
      const city = addr.city || addr.town || addr.village || addr.municipality || addr.county || addr.state;
      const parts = [city, addr.country].filter(Boolean);
      if (parts.length) return parts.join(', ');
    }
    return util.stripText(fallbackName || '', 80);
  }

  async function search(q) {
    const query = String(q || '').trim();
    if (!query) return { ok: true, items: [] };
    if (!(await askConsent())) return { ok: false, error: { kind: 'consent' } };
    const key = `s:${query.toLowerCase()}`;
    if (memo.has(key)) return memo.get(key);
    const tpl = api('nominatim_search')?.urlTemplate || 'https://nominatim.openstreetmap.org/search?q={query}&format=jsonv2&limit=5';
    const url = `${tpl.replace('{query}', encodeURIComponent(query))}&addressdetails=1&accept-language=${use('i18n').lang()}`;
    const r = await throttled(() => use('net').fetchJSON(url, { layerId: CONSENT, timeout: 15000, referrerPolicy: REFERRER }));
    if (!r.ok) return { ok: false, error: r.error };
    const items = (Array.isArray(r.data) ? r.data : []).map((x) => ({
      lat: Number(x.lat), lon: Number(x.lon),
      label: util.stripText(x.display_name || x.name || '', 140),
      short: placeLabel(x.address, x.name || x.display_name),
      countryCode: x.address?.country_code ? String(x.address.country_code).toUpperCase() : null,
      kind: x.type || x.category || '',
    })).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon));
    const out = { ok: true, items };
    memo.set(key, out);
    return out;
  }

  async function reverse(lat, lon) {
    if (!(await askConsent())) return { ok: false, error: { kind: 'consent' } };
    const la = roundCoord(lat);
    const lo = roundCoord(lon);
    const key = `r:${la},${lo}`;
    if (memo.has(key)) return memo.get(key);
    const tpl = api('nominatim_reverse')?.urlTemplate || 'https://nominatim.openstreetmap.org/reverse?lat={lat}&lon={lon}&format=jsonv2&zoom=10';
    const url = `${tpl.replace('{lat}', la).replace('{lon}', lo)}&accept-language=${use('i18n').lang()}`;
    const r = await throttled(() => use('net').fetchJSON(url, { layerId: CONSENT, timeout: 15000, referrerPolicy: REFERRER }));
    if (!r.ok || !r.data || r.data.error) return { ok: false, error: r.error || { kind: 'http' } };
    const out = {
      ok: true,
      label: placeLabel(r.data.address, r.data.display_name),
      countryCode: r.data.address?.country_code ? String(r.data.address.country_code).toUpperCase() : null,
    };
    memo.set(key, out);
    return out;
  }

  function geolocate() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ ok: false, error: 'unsupported' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ ok: true, lat: pos.coords.latitude, lon: pos.coords.longitude }),
        (err) => resolve({ ok: false, error: err?.code === 1 ? 'denied' : 'error' }),
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
      );
    });
  }

  function save({ lat, lon, label, countryCode }) {
    const loc = {
      lat: roundCoord(lat), lon: roundCoord(lon),
      label: util.stripText(label || '', 140) || util.fmtCoords(lat, lon),
      countryCode: countryCode || null,
      setAt: new Date().toISOString(),
    };
    store.update((s) => {
      s.location.saved = loc;
    });
    events.emit('location:change', { kind: 'saved', location: loc });
    return loc;
  }

  function setCompare({ lat, lon, label }) {
    const loc = { lat: roundCoord(lat), lon: roundCoord(lon), label: util.stripText(label || '', 140) || util.fmtCoords(lat, lon) };
    store.update((s) => {
      s.location.compare = loc;
    });
    events.emit('location:change', { kind: 'compare', location: loc });
    return loc;
  }

  function clearCompare() {
    store.update((s) => {
      s.location.compare = null;
    });
    events.emit('location:change', { kind: 'compare', location: null });
  }

  return { search, reverse, geolocate, save, setCompare, clearCompare, roundCoord, CONSENT };
});
