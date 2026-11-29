/*
  Shared helpers for environmental layers. Every layer caches a compact, already-parsed
  version of the provider response under store.cache 'layer:<id>' so it renders offline.
*/
P.define('layerkit', (use) => {
  const util = use('util');
  const { h } = util;
  const t = (k, p) => use('i18n').t(k, p);
  const store = () => use('store');
  const net = () => use('net');

  const LEVELS = ['ok', 'watch', 'warning', 'critical'];

  function api(id) {
    return use('data').get('apis')?.apis?.[id] || null;
  }

  function origin(u) {
    try {
      return new URL(u).origin + '/';
    } catch {
      return null;
    }
  }

  function provider(apiId, extra = {}) {
    const a = api(apiId) || {};
    return {
      name: a.provider || apiId,
      url: extra.url || origin(a.termsUrl) || null,
      terms: a.termsUrl || null,
      attribution: a.attribution || '',
      license: a.license || '',
      ...extra,
    };
  }

  function fill(template, params) {
    return String(template).replace(/\{(\w+)\}/g, (m, k) => (params[k] == null ? m : encodeURIComponent(String(params[k]))));
  }

  function bbox(lat, lon, km) {
    const dLat = km / 111.32;
    const dLon = km / (111.32 * Math.max(0.15, Math.cos((lat * Math.PI) / 180)));
    const r = (n) => util.round(n, 3);
    return {
      minLat: r(Math.max(-90, lat - dLat)), maxLat: r(Math.min(90, lat + dLat)),
      minLon: r(Math.max(-180, lon - dLon)), maxLon: r(Math.min(180, lon + dLon)),
    };
  }

  function isoDaysAgo(days) {
    return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  }

  function makeError(kind, extra = {}) {
    return { kind, message: t(`common.net.${kind}`, extra), ...extra };
  }

  function fallback(id, error) {
    const cached = store().cache.get(`layer:${id}`);
    return cached
      ? { ok: false, data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt, error }
      : { ok: false, data: null, fromCache: false, fetchedAt: null, error };
  }

  /*
    load(id, requests, transform): requests = [{ url, text, proxy, headers, optional, timeout }].
    transform receives the parsed payloads (null for failed optional requests) and returns the
    compact data object that is cached and rendered.
  */
  async function load(id, requests, transform, { consentId = id, ctx } = {}) {
    const list = Array.isArray(requests) ? requests : [requests];
    const results = await Promise.all(list.map((r) => {
      const fn = r.text ? net().fetchText : net().fetchJSON;
      return fn(r.url, {
        layerId: consentId, useProxy: r.proxy ? true : 'auto', timeout: r.timeout ?? 20000, headers: r.headers,
      });
    }));
    const failed = results.find((r, i) => !r.ok && !list[i].optional);
    if (failed) return fallback(id, failed.error);
    let data;
    try {
      data = transform(...results.map((r) => (r.ok ? r.data : null)));
    } catch {
      return fallback(id, makeError('parse'));
    }
    if (data && typeof data === 'object' && ctx && ctx.lat != null) data.at = { lat: ctx.lat, lon: ctx.lon };
    const entry = await store().cache.set(`layer:${id}`, data);
    return { ok: true, data, fromCache: false, fetchedAt: entry.fetchedAt, error: null };
  }

  const num = (v) => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  function maxLevel(levels) {
    let best = null;
    for (const l of levels) {
      if (!l) continue;
      if (best == null || LEVELS.indexOf(l) > LEVELS.indexOf(best)) best = l;
    }
    return best;
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Leaflet inserts attribution strings as HTML, so everything is escaped first.
  function attribution(p) {
    return escapeHtml(p?.attribution || p?.name || '');
  }

  function popup(title, lines = [], link) {
    return () => h('div', { class: 'lyr-pop' },
      h('p', { class: 'lyr-pop-title' }, title),
      lines.filter((l) => l != null && l !== '').map((l) => h('p', { class: 'lyr-pop-line' }, l)),
      link?.url ? h('p', { class: 'lyr-pop-link' }, use('ui').externalLink(link.url, link.label || t('layers.common.details'))) : null);
  }

  function point(L, lat, lon, { level = 'info', size = 7, cls, title, lines, link } = {}) {
    const m = L.circleMarker([lat, lon], {
      radius: size, weight: 2, className: ['lyr-pt', `lyr-${level}`, 'lyr-in', cls].filter(Boolean).join(' '),
    });
    if (title) m.bindPopup(popup(title, lines, link), { maxWidth: 280 });
    return m;
  }

  function group(L, items, make) {
    const g = L.featureGroup();
    for (const it of items || []) {
      if (it.lat == null || it.lon == null) continue;
      const layer = make(it);
      if (layer) {
        layer.feature = { id: it.key ?? null };
        g.addLayer(layer);
      }
    }
    return g;
  }

  function rows(items, from, map) {
    const out = (items || []).map((it) => {
      const row = map(it);
      if (from && it.lat != null && it.lon != null) {
        row.km = util.haversine(from.lat, from.lon, it.lat, it.lon);
        row.bearing = util.bearing(from.lat, from.lon, it.lat, it.lon);
      }
      row.lat = it.lat ?? null;
      row.lon = it.lon ?? null;
      row.key = it.key ?? null;
      return row;
    });
    if (from) out.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
    return out;
  }

  function wms(L, url, layers, p, extra = {}) {
    return L.tileLayer.wms(url, {
      layers, format: 'image/png', transparent: true, version: '1.1.1', opacity: 0.75,
      className: 'lyr-tiles lyr-in', attribution: attribution(p), ...extra,
    });
  }

  function parseXml(text) {
    const doc = new DOMParser().parseFromString(String(text || ''), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('xml');
    return doc;
  }

  function byLocal(el, name) {
    return [...el.getElementsByTagName('*')].filter((n) => n.localName === name);
  }

  function xmlText(el, name) {
    const n = byLocal(el, name)[0];
    return n ? util.stripText(n.textContent, 600) : '';
  }

  function csv(text) {
    const lines = String(text || '').trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    const head = lines[0].split(',').map((s) => s.trim());
    return lines.slice(1).map((line) => {
      const cells = line.split(',');
      const o = {};
      head.forEach((k, i) => {
        o[k] = (cells[i] ?? '').trim();
      });
      return o;
    });
  }

  function median(values) {
    const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }

  function when(iso) {
    const d = util.parseDate(iso);
    return d ? util.fmtDate(d, { dateStyle: 'medium', timeStyle: 'short' }) : '';
  }

  // Rough centre of any GeoJSON geometry (mean of its vertices); good enough for list distances.
  function centroid(g) {
    if (!g || !g.coordinates) return null;
    if (g.type === 'Point') return { lat: num(g.coordinates[1]), lon: num(g.coordinates[0]) };
    let sx = 0;
    let sy = 0;
    let n = 0;
    const walk = (c) => {
      if (typeof c[0] === 'number') {
        sx += c[0];
        sy += c[1];
        n += 1;
      } else c.forEach(walk);
    };
    walk(g.coordinates);
    return n ? { lat: sy / n, lon: sx / n } : null;
  }

  const imperial = () => store().get().settings.units === 'imperial';

  function temp(c) {
    if (c == null) return '–';
    return imperial() ? `${Math.round(c * 9 / 5 + 32)} °F` : `${Math.round(c)} °C`;
  }

  function speed(kmh) {
    if (kmh == null) return '–';
    return imperial() ? `${Math.round(kmh * 0.621371)} mph` : `${Math.round(kmh)} km/h`;
  }

  function cssVar(name, fallbackValue) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallbackValue;
  }

  return {
    api, provider, fill, bbox, isoDaysAgo, load, fallback, makeError, num, maxLevel, attribution,
    escapeHtml, popup, point, group, rows, wms, parseXml, byLocal, xmlText, csv, median, when, cssVar, centroid, temp, speed, LEVELS,
  };
});
