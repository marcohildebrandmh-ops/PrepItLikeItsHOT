// Same string as the base tile credit in map.js, so the Leaflet attribution control shows it once.
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';
const PROVIDER = { name: 'OpenStreetMap via Overpass API', url: 'https://www.openstreetmap.org/copyright', terms: 'ODbL 1.0', consentHandled: true };

// Accepts a net result ({ok, data}), a cache entry ({fetchedAt, data}) or the payload itself.
function unwrap(data) {
  if (data && typeof data === 'object' && !Array.isArray(data.items) && !Array.isArray(data.sites) && data.data && typeof data.data === 'object') return data.data;
  return data;
}

// The map keeps at most this many markers per kind (nearest first); the lists stay complete.
const MAP_CAP = 150;

function capByKind(use, items, from) {
  const { haversine } = use('util');
  const byKind = new Map();
  for (const it of items || []) {
    if (!byKind.has(it.k)) byKind.set(it.k, []);
    byKind.get(it.k).push(it);
  }
  const shown = [];
  const capped = [];
  for (const [k, list] of byKind) {
    if (list.length > MAP_CAP && from) {
      list.sort((a, b) => haversine(from.lat, from.lon, a.la, a.lo) - haversine(from.lat, from.lon, b.la, b.lo));
    }
    if (list.length > MAP_CAP) capped.push({ k, shown: MAP_CAP, total: list.length });
    shown.push(...list.slice(0, MAP_CAP));
  }
  return { shown, capped };
}

function pin(use, L, iconName, cls) {
  const ui = use('ui');
  const { h } = use('util');
  const el = h('span', { class: ['infra-pin', cls] }, ui.icon(iconName, { size: 16 }));
  return L.divIcon({ className: 'infra-pin-wrap', html: el, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14], tooltipAnchor: [14, 0] });
}

function popup(use, item, from, typeLabel) {
  const { h, fmtDistance, haversine, bearing, compassLabel } = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const lines = [
    h('strong', { class: 'infra-pop-title' }, item.n || t('infra.unnamed')),
    h('span', { class: 'infra-pop-sub' }, [typeLabel, item.op ? t('infra.operator', { operator: item.op }) : null].filter(Boolean).join(' · ')),
  ];
  if (from) {
    const km = haversine(from.lat, from.lon, item.la, item.lo);
    lines.push(h('span', { class: 'infra-pop-dist' }, t('infra.fromHome', { distance: fmtDistance(km), dir: compassLabel(bearing(from.lat, from.lon, item.la, item.lo)) })));
  }
  return h('div', { class: 'infra-pop' }, lines);
}

P.define('layer:infra', (use) => {
  const infra = () => use('infra');
  const t = (k, p) => use('i18n').t(k, p);

  const subLabel = (it) => (it.s ? t(`infra.sub.${it.s}`) : t(`infra.kinds.${it.k}`));

  return {
    id: 'infra',
    order: 60,
    group: 'infra',
    icon: 'hospital',
    labelKey: 'infra.layer.infra.label',
    noteKey: 'infra.layer.infra.note',
    provider: PROVIDER,
    sendsCoords: true,
    ttlMin: 1440,
    fetch(ctx = {}) {
      return infra().fetchAmenities({ lat: ctx.lat, lon: ctx.lon, interactive: ctx.interactive !== false, force: !!ctx.force });
    },
    render(L, map, data) {
      const d = unwrap(data);
      const group = L.layerGroup();
      const kinds = {};
      const from = infra().savedLocation();
      for (const k of infra().KINDS) kinds[k.id] = L.featureGroup().addTo(group);
      for (const it of capByKind(use, d?.items, from || d?.center).shown) {
        const k = infra().kind(it.k);
        if (!k) continue;
        const label = it.n || t(`infra.kinds.${it.k}`);
        const m = L.marker([it.la, it.lo], {
          icon: pin(use, L, k.icon, `infra-pin-${it.k}`), title: label, alt: label, keyboard: true, riseOnHover: true,
        });
        m.bindPopup(() => popup(use, it, from, subLabel(it)));
        m.addTo(kinds[it.k]);
      }
      group.kinds = kinds;
      group.getAttribution = () => ATTRIBUTION;
      return group;
    },
    summary(data) {
      const d = unwrap(data);
      const { capped } = capByKind(use, d?.items, infra().savedLocation() || d?.center);
      const { fmtNumber, h } = use('util');
      const out = capped.map((c) => h('p', { class: 'meta-line' },
        t('infra.layer.capped', { kind: t(`infra.kinds.${c.k}`), shown: fmtNumber(c.shown), total: fmtNumber(c.total) })));
      for (const f of d?.failed || []) out.push(h('p', { class: 'meta-line' }, t(`infra.partial.${f.part}`, { error: f.message || '' })));
      return out.length ? out : null;
    },
    list(data, from) {
      const d = unwrap(data);
      const p = from || infra().savedLocation();
      if (!d?.items || !p) return [];
      return d.items.map((it) => infra().withGeo(it, p, null)).sort((a, b) => a.km - b.km).map((g) => ({
        title: g.n || t(`infra.kinds.${g.k}`), sub: subLabel(g), km: g.km, bearing: g.bearingDeg, lat: g.la, lon: g.lo, icon: infra().kind(g.k)?.icon || 'map-pin', kind: g.k,
      }));
    },
    status(data) {
      const d = unwrap(data);
      if (!d) return { level: 'unknown', labelKey: 'infra.status.noData', params: {} };
      if (d.failed?.length || d.missing?.length) return { level: 'watch', labelKey: 'infra.status.partial', params: { count: d.items.length } };
      return { level: 'ok', labelKey: 'infra.status.count', params: { count: d.items.length } };
    },
  };
});

P.define('layer:military', (use) => {
  const infra = () => use('infra');
  const t = (k, p) => use('i18n').t(k, p);
  const { h } = use('util');
  const store = () => use('store');

  // A compact button on the map; the full notes open on demand and stay visible in the list view.
  function noteControl(L) {
    const ctl = L.control({ position: 'bottomright' });
    ctl.onAdd = () => {
      const ui = use('ui');
      const panelId = `infra-map-note-${Math.random().toString(36).slice(2, 8)}`;
      const panel = h('div', { class: 'infra-map-note-panel', id: panelId, hidden: true },
        h('p', { class: 'infra-map-note-strong' }, t('infra.notes.notShelter')),
        h('p', null, t('infra.notes.incomplete')));
      const btn = h('button', {
        type: 'button', class: 'infra-map-note-btn', 'aria-expanded': 'false', 'aria-controls': panelId,
        on: {
          click: () => {
            const open = panel.hidden;
            panel.hidden = !open;
            btn.setAttribute('aria-expanded', String(open));
          },
        },
      }, ui.icon('info', { size: 16 }), h('span', null, t('infra.notes.about')));
      const el = h('div', { class: 'infra-map-note' }, panel, btn);
      L.DomEvent.disableClickPropagation(el);
      L.DomEvent.disableScrollPropagation(el);
      return el;
    };
    return ctl;
  }

  function rowsFrom(d, from) {
    const R = infra().militaryRadius();
    const out = [];
    for (const s of d?.sites || []) out.push({ ...s, src: 'osm' });
    for (const s of d?.extras?.custom || []) out.push({ ...s, src: 'custom' });
    for (const s of d?.extras?.wikidata || []) out.push({ ...s, src: 'wikidata' });
    if (!from) return out;
    return out.map((s) => infra().withGeo(s, from, null)).filter((s) => s.km <= R + 1).sort((a, b) => a.km - b.km);
  }

  const typeLabel = (s) => t(`infra.military.types.${s.ty || 'area'}`);
  const siteIcon = (s) => (s.src === 'wikidata' ? 'book-open' : s.src === 'custom' ? 'map-pin' : s.ty === 'airfield' ? 'plane' : 'flag');

  return {
    id: 'military',
    order: 70,
    group: 'military',
    icon: 'flag',
    labelKey: 'infra.layer.military.label',
    noteKey: 'infra.layer.military.note',
    provider: PROVIDER,
    sendsCoords: true,
    ttlMin: 1440,
    async fetch(ctx = {}) {
      const interactive = ctx.interactive !== false;
      const res = await infra().fetchMilitary({ lat: ctx.lat, lon: ctx.lon, interactive, force: !!ctx.force });
      const extras = { wikidata: null, custom: [] };
      if (store().get().layers?.militaryWikidata) {
        const wd = infra().wikidataCached();
        extras.wikidata = (infra().isFresh(wd) ? wd : (await infra().fetchWikidata({ interactive })))?.data?.items || null;
      }
      extras.custom = infra().byoCached().flatMap((b) => b.items);
      return res.data ? { ...res, data: { ...res.data, extras } } : res;
    },
    render(L, map, data) {
      const d = unwrap(data);
      const group = L.layerGroup();
      const from = infra().savedLocation();
      for (const s of rowsFrom(d, null)) {
        const label = s.n || t('infra.unnamed');
        let layer;
        if (s.src === 'wikidata') {
          layer = L.circleMarker([s.la, s.lo], { radius: 6, weight: 1.5, dashArray: '3 3', color: '#4A463F', fillColor: '#FFFFFF', fillOpacity: 0.9, className: 'infra-wd-dot' });
          layer.bindPopup(() => popup(use, s, from, t('infra.wikidata.label')));
        } else {
          layer = L.marker([s.la, s.lo], {
            icon: pin(use, L, siteIcon(s), s.src === 'custom' ? 'infra-pin-custom' : 'infra-pin-military'),
            title: label, alt: label, keyboard: true, riseOnHover: true,
          });
          layer.bindPopup(() => popup(use, s, from, s.src === 'custom' ? t('infra.military.customSource', { source: s.srcLabel || '' }) : typeLabel(s)));
        }
        layer.addTo(group);
      }
      const note = noteControl(L);
      group.on('add', () => note.addTo(map));
      group.on('remove', () => note.remove());
      group.getAttribution = () => ATTRIBUTION;
      return group;
    },
    list(data, from) {
      const d = unwrap(data);
      const p = from || infra().savedLocation();
      if (!d || !p) return [];
      return rowsFrom(d, p).map((s) => ({
        title: s.n || t('infra.unnamed'),
        sub: s.src === 'wikidata' ? t('infra.wikidata.label') : s.src === 'custom' ? t('infra.military.customSource', { source: s.srcLabel || '' }) : [typeLabel(s), s.op ? t('infra.operator', { operator: s.op }) : null].filter(Boolean).join(' · '),
        km: s.km, bearing: s.bearingDeg, lat: s.la, lon: s.lo, icon: siteIcon(s), source: s.src,
      }));
    },
    status(data) {
      const d = unwrap(data);
      if (!d) return { level: 'unknown', labelKey: 'infra.status.noData', params: {} };
      return { level: 'unknown', labelKey: 'infra.status.sites', params: { count: d.sites.length } };
    },
  };
});
