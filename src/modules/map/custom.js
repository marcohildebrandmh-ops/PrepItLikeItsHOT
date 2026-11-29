/* Custom BYO layers (state.byo.customLayers): WMS, XYZ tile template or a GeoJSON URL. */
P.define('layer-custom', (use) => {
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const KINDS = ['wms', 'xyz', 'geojson'];
  const MAX_FEATURES = 1000;

  function host(url) {
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  }

  function validate(c) {
    const errors = [];
    if (!KINDS.includes(c.kind)) errors.push('kind');
    const safe = util.sanitizeUrl(c.kind === 'xyz' ? String(c.url || '').replace(/\{[a-z]\}/g, '0') : c.url);
    if (!safe || !/^https:/i.test(safe)) errors.push('url');
    if (c.kind === 'xyz' && !/\{z\}/.test(c.url || '')) errors.push('template');
    if (c.kind === 'wms' && !String(c.layers || '').trim()) errors.push('layers');
    return errors;
  }

  function featureTitle(p) {
    if (!p || typeof p !== 'object') return '';
    for (const k of ['name', 'title', 'label', 'Name', 'NAME', 'id']) {
      if (p[k] != null && typeof p[k] !== 'object') return util.stripText(String(p[k]), 120);
    }
    return '';
  }

  function compact(raw) {
    const feats = raw?.type === 'FeatureCollection' ? raw.features : raw?.type === 'Feature' ? [raw] : [];
    if (!Array.isArray(feats)) throw new Error('geojson');
    return {
      features: feats.slice(0, MAX_FEATURES).filter((f) => f && f.geometry).map((f) => ({
        type: 'Feature',
        geometry: f.geometry,
        properties: { title: featureTitle(f.properties), text: util.stripText(String(f.properties?.description ?? ''), 300) },
      })),
      total: feats.length,
    };
  }

  function centroid(g) {
    if (!g) return null;
    if (g.type === 'Point') return { lat: g.coordinates[1], lon: g.coordinates[0] };
    const flat = JSON.stringify(g.coordinates).match(/-?\d+(\.\d+)?(e-?\d+)?/gi)?.map(Number) || [];
    if (flat.length < 2) return null;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i + 1 < flat.length; i += 2) {
      sx += flat[i];
      sy += flat[i + 1];
      n += 1;
    }
    return { lat: sy / n, lon: sx / n };
  }

  function make(c) {
    const id = `custom-${c.id}`;
    const kit = use('layerkit');
    const p = { name: host(c.url), url: util.sanitizeUrl(c.url?.replace(/\{[a-z]\}/g, '0')), terms: null, attribution: c.attribution || host(c.url) };
    const base = {
      id, order: 900, group: 'custom', icon: 'link',
      label: c.label || host(c.url),
      note: t(`layers.custom.note.${c.kind}`),
      provider: p, sendsCoords: c.kind !== 'geojson', tiles: c.kind !== 'geojson', needsLocation: false, ttlMin: 60,
      custom: c,
    };
    if (c.kind === 'geojson') {
      return {
        ...base,
        fetch: (ctx) => kit.load(id, { url: c.url, timeout: 20000 }, compact, { ctx: null }),
        render(L, map, data) {
          return L.geoJSON(data.features, {
            className: 'lyr-shape lyr-custom lyr-in',
            pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 6, weight: 2, className: 'lyr-pt lyr-custom lyr-in' }),
            onEachFeature: (f, layer) => {
              if (f.properties?.title) layer.bindPopup(kit.popup(f.properties.title, [f.properties.text]), { maxWidth: 280 });
            },
          });
        },
        list(data, from) {
          const items = (data.features || []).map((f, i) => ({ ...centroid(f.geometry), key: i, f })).filter((x) => x.lat != null);
          return kit.rows(items, from, (x) => ({ title: x.f.properties.title || t('layers.custom.feature'), sub: x.f.properties.text, icon: 'map-pin' }));
        },
      };
    }
    return {
      ...base,
      render(L) {
        if (c.kind === 'wms') {
          return L.tileLayer.wms(c.url, {
            layers: c.layers, format: 'image/png', transparent: true, version: '1.1.1', opacity: 0.8,
            className: 'lyr-tiles lyr-in', attribution: kit.escapeHtml(p.attribution),
          });
        }
        return L.tileLayer(c.url, { opacity: 0.8, maxZoom: 19, className: 'lyr-tiles lyr-in', attribution: kit.escapeHtml(p.attribution) });
      },
    };
  }

  function testImage(url, timeout = 12000) {
    return new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => {
        img.src = '';
        resolve(false);
      }, timeout);
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        clearTimeout(timer);
        resolve(true);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(false);
      };
      img.src = url;
    });
  }

  // Checks a custom layer definition without adding it. Resolves { ok, messageKey, params }.
  async function test(c) {
    const errors = validate(c);
    if (errors.length) return { ok: false, messageKey: `map.settings.invalid.${errors[0]}` };
    const consentId = `custom:${host(c.url)}`;
    const allowed = await use('net').consent.ask(consentId, {
      provider: host(c.url),
      dataSent: c.kind === 'geojson' ? t('layers.consent.none') : t('layers.consent.tiles'),
      privacyUrl: null,
    });
    if (!allowed) return { ok: false, messageKey: 'map.settings.testDenied' };
    if (c.kind === 'geojson') {
      const r = await use('net').fetchJSON(c.url, { timeout: 15000, layerId: consentId });
      if (!r.ok) return { ok: false, message: use('net').errorText(r.error) };
      try {
        const d = compact(r.data);
        return { ok: true, messageKey: 'map.settings.testGeojson', params: { count: d.total } };
      } catch {
        return { ok: false, messageKey: 'map.settings.testNotGeojson' };
      }
    }
    let url;
    if (c.kind === 'xyz') {
      url = c.url.replace('{z}', '1').replace('{x}', '1').replace('{y}', '0').replace('{s}', 'a').replace('{r}', '');
    } else {
      const u = new URL(c.url);
      const q = { service: 'WMS', request: 'GetMap', version: '1.1.1', layers: c.layers, styles: '', format: 'image/png', transparent: 'true', srs: 'EPSG:3857', bbox: '-20037508,-20037508,20037508,20037508', width: '256', height: '256' };
      for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
      url = u.href;
    }
    const ok = await testImage(url);
    return ok ? { ok: true, messageKey: 'map.settings.testTiles' } : { ok: false, messageKey: 'map.settings.testFailed' };
  }

  return { make, validate, test, KINDS, host };
});
