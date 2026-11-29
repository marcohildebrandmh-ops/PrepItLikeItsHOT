/* Hazard layers: GDACS, NASA EONET, tsunami bulletins, earthquakes, volcanoes, fire and radiation. */

P.define('layer:gdacs', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const TYPES = ['EQ', 'TC', 'FL', 'VO', 'WF', 'DR'];
  const LEVEL = { green: 'ok', orange: 'warning', red: 'critical' };
  const ICON = { EQ: 'activity', TC: 'tornado', FL: 'waves', VO: 'mountain', WF: 'flame', DR: 'sun' };
  const tpl = (kit.api('gdacs_map')?.urlTemplate || 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP?eventtype={type}').replace(/\{[^}]*\}$/, '');
  const NEAR_KM = 500;

  function near(d, level) {
    if (!d.at) return [];
    return (d.items || []).filter((e) => e.level === level && util.haversine(d.at.lat, d.at.lon, e.lat, e.lon) <= NEAR_KM);
  }

  return {
    id: 'gdacs', order: 30, group: 'hazard', icon: 'globe',
    labelKey: 'layers.gdacs.name', noteKey: 'layers.gdacs.note',
    provider: kit.provider('gdacs_map', { url: 'https://www.gdacs.org/' }),
    sendsCoords: false, needsLocation: false, ttlMin: 30,
    legend: [['ok', 'layers.gdacs.green'], ['warning', 'layers.gdacs.orange'], ['critical', 'layers.gdacs.red']],
    fetch(ctx) {
      const reqs = TYPES.map((type, i) => ({ url: `${tpl}${type}`, optional: i > 0, timeout: 25000 }));
      return kit.load('gdacs', reqs, (...payloads) => {
        const byKey = new Map();
        payloads.forEach((fc) => {
          for (const f of fc?.features || []) {
            const p = f.properties || {};
            const key = `${p.eventtype}${p.eventid}`;
            const c = kit.centroid(f.geometry);
            if (!c || c.lat == null) continue;
            const isPoint = f.geometry?.type === 'Point';
            if (byKey.has(key) && !isPoint) continue;
            byKey.set(key, {
              key, type: p.eventtype, name: util.stripText(p.name || p.eventname || '', 120), country: p.country || '',
              level: LEVEL[String(p.alertlevel || '').toLowerCase()] || 'ok', alert: p.alertlevel || '',
              from: p.fromdate || null, to: p.todate || null, url: p.url?.report || p.url?.details || null,
              lat: util.round(c.lat, 3), lon: util.round(c.lon, 3),
            });
          }
        });
        if (!payloads[0] || !Array.isArray(payloads[0].features)) throw new Error('shape');
        return { items: [...byKey.values()] };
      }, { ctx: ctx.lat != null ? ctx : null });
    },
    status(d) {
      const red = near(d, 'critical').length;
      const orange = near(d, 'warning').length;
      if (red) return { level: 'critical', labelKey: 'layers.gdacs.statusNear', params: { count: red, km: NEAR_KM } };
      if (orange) return { level: 'warning', labelKey: 'layers.gdacs.statusNear', params: { count: orange, km: NEAR_KM } };
      return { level: 'ok', labelKey: 'layers.gdacs.statusClear', params: { count: (d.items || []).length } };
    },
    list(d, from) {
      return kit.rows(d.items, from, (e) => ({
        title: e.name || t(`layers.gdacs.types.${e.type}`), sub: [t(`layers.gdacs.types.${e.type}`), e.country, kit.when(e.from)].filter(Boolean).join(' · '),
        level: e.level, icon: ICON[e.type], zoom: 6,
      }));
    },
    render(L, map, d) {
      return kit.group(L, d.items, (e) => kit.point(L, e.lat, e.lon, {
        level: e.level, size: e.level === 'critical' ? 10 : e.level === 'warning' ? 8 : 6,
        title: e.name || t(`layers.gdacs.types.${e.type}`),
        lines: [t(`layers.gdacs.types.${e.type}`), t('layers.gdacs.alert', { level: t(`layers.gdacs.${String(e.alert).toLowerCase() || 'green'}`) }), e.country, kit.when(e.from)],
        link: e.url ? { url: e.url, label: t('layers.gdacs.report') } : null,
      }));
    },
  };
});

P.define('layer:eonet', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const ICON = { wildfires: 'flame', severeStorms: 'tornado', volcanoes: 'mountain', seaLakeIce: 'snowflake', floods: 'waves', earthquakes: 'activity', dustHaze: 'wind', drought: 'sun', snow: 'snowflake', landslides: 'mountain', tempExtremes: 'thermometer', waterColor: 'droplets', manmade: 'factory' };
  const tpl = kit.api('eonet')?.urlTemplate || 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50&bbox={minLon},{maxLat},{maxLon},{minLat}';
  return {
    id: 'eonet', order: 32, group: 'hazard', icon: 'satellite',
    labelKey: 'layers.eonet.name', noteKey: 'layers.eonet.note',
    provider: kit.provider('eonet', { url: 'https://eonet.gsfc.nasa.gov/' }),
    sendsCoords: true, needsLocation: false, ttlMin: 60,
    fetch(ctx) {
      let url;
      if (ctx.lat != null) {
        const b = kit.bbox(ctx.lat, ctx.lon, 1500);
        url = kit.fill(tpl, b);
      } else {
        url = tpl.replace(/&bbox=[^&]*/, '');
      }
      return kit.load('eonet', { url, text: true }, (text) => {
        const raw = JSON.parse(text);
        if (!Array.isArray(raw.events)) throw new Error('shape');
        return {
          items: raw.events.map((e) => {
            const g = Array.isArray(e.geometry) && e.geometry.length ? e.geometry[e.geometry.length - 1] : null;
            const c = kit.centroid(g);
            return {
              key: e.id, title: util.stripText(e.title || '', 120), cat: e.categories?.[0]?.id || '', catTitle: e.categories?.[0]?.title || '',
              date: g?.date || null, lat: c?.lat ?? null, lon: c?.lon ?? null, url: e.sources?.[0]?.url || e.link || null,
            };
          }).filter((e) => e.lat != null),
        };
      }, { ctx: ctx.lat != null ? ctx : null });
    },
    status: (d) => ({ level: 'ok', labelKey: 'layers.eonet.status', params: { count: (d.items || []).length } }),
    list(d, from) {
      return kit.rows(d.items, from, (e) => ({ title: e.title, sub: [e.catTitle, kit.when(e.date)].filter(Boolean).join(' · '), icon: ICON[e.cat] || 'satellite', zoom: 7 }));
    },
    render(L, map, d) {
      return kit.group(L, d.items, (e) => kit.point(L, e.lat, e.lon, {
        level: 'info', size: 7, cls: `lyr-eonet lyr-eonet-${e.cat}`, title: e.title, lines: [e.catTitle, kit.when(e.date)],
        link: e.url ? { url: e.url, label: t('layers.common.source') } : null,
      }));
    },
  };
});

P.define('layer:tsunami', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const FEEDS = ['tsunami_ptwc_atom', 'tsunami_ntwc_atom'];
  function levelOf(title, updated) {
    const recent = updated && Date.now() - new Date(updated).getTime() < 86400000;
    if (!recent) return 'ok';
    if (/warning/i.test(title)) return 'critical';
    if (/advisory/i.test(title)) return 'warning';
    if (/watch|threat/i.test(title)) return 'watch';
    return 'ok';
  }
  return {
    id: 'tsunami', order: 34, group: 'hazard', icon: 'waves',
    labelKey: 'layers.tsunami.name', noteKey: 'layers.tsunami.note',
    provider: kit.provider('tsunami_ptwc_atom', { url: 'https://www.tsunami.gov/' }),
    sendsCoords: false, needsLocation: false, needsProxy: true, ttlMin: 10,
    fetch() {
      const reqs = FEEDS.map((id, i) => ({ url: kit.api(id)?.urlTemplate, text: true, proxy: true, optional: i > 0 }));
      return kit.load('tsunami', reqs, (...texts) => {
        const items = [];
        texts.forEach((txt, i) => {
          if (!txt) return;
          const doc = kit.parseXml(txt);
          for (const e of kit.byLocal(doc, 'entry').slice(0, 10)) {
            const link = kit.byLocal(e, 'link')[0]?.getAttribute('href') || null;
            const updated = kit.xmlText(e, 'updated') || null;
            const title = kit.xmlText(e, 'title');
            items.push({ key: `${i}-${kit.xmlText(e, 'id')}`, title, sub: util.stripText(kit.xmlText(e, 'summary'), 160), updated, url: util.sanitizeUrl(link), level: levelOf(title, updated), center: i === 0 ? 'PTWC' : 'NTWC' });
          }
        });
        items.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
        return { items };
      });
    },
    status(d) {
      const level = kit.maxLevel((d.items || []).map((x) => x.level)) || 'ok';
      return { level, labelKey: level === 'ok' ? 'layers.tsunami.statusNone' : 'layers.tsunami.statusActive' };
    },
    list: (d) => (d.items || []).map((x) => ({ title: x.title, sub: [x.center, kit.when(x.updated)].filter(Boolean).join(' · '), level: x.level, url: x.url })),
    render: () => null,
  };
});

/* Earthquakes share parsing and styling. */
P.define('layer-quakes', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const level = (m) => (m >= 7 ? 'critical' : m >= 6 ? 'warning' : m >= 4.5 ? 'watch' : 'info');
  function parse(raw) {
    if (!Array.isArray(raw.features)) throw new Error('shape');
    return {
      items: raw.features.slice(0, 400).map((f) => ({
        key: f.id, mag: kit.num(f.properties?.mag), place: util.stripText(f.properties?.place || '', 120), time: kit.num(f.properties?.time),
        url: f.properties?.url || null, tsunami: !!f.properties?.tsunami,
        lat: kit.num(f.geometry?.coordinates?.[1]), lon: kit.num(f.geometry?.coordinates?.[0]), depth: kit.num(f.geometry?.coordinates?.[2]),
      })).filter((q) => q.lat != null && q.lon != null),
    };
  }
  const magText = (q) => `M${util.fmtNumber(q.mag ?? 0, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  function lines(q) {
    return [
      q.time ? use('util').fmtDate(new Date(q.time), { dateStyle: 'medium', timeStyle: 'short' }) : null,
      q.depth != null ? t('layers.quakes.depth', { km: util.fmtNumber(q.depth, { maximumFractionDigits: 0 }) }) : null,
      q.tsunami ? t('layers.quakes.tsunamiFlag') : null,
    ];
  }
  function render(L, items) {
    const sorted = [...(items || [])].sort((a, b) => (a.mag ?? 0) - (b.mag ?? 0));
    return kit.group(L, sorted, (q) => kit.point(L, q.lat, q.lon, {
      level: level(q.mag ?? 0), size: Math.max(3, 2 + (q.mag ?? 0) * 1.5), cls: 'lyr-quake',
      title: `${magText(q)} · ${q.place}`, lines: lines(q), link: q.url ? { url: q.url, label: t('layers.quakes.usgs') } : null,
    }));
  }
  function list(items, from) {
    return kit.rows(items, from, (q) => ({
      title: `${magText(q)} · ${q.place}`, sub: q.time ? util.fmtAge(q.time) : '', level: level(q.mag ?? 0), zoom: 8,
    }));
  }
  return { parse, render, list, level, magText };
});

P.define('layer:quakes', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const q = use('layer-quakes');
  const RADIUS = 500;
  const tpl = kit.api('usgs_fdsn')?.urlTemplate || 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude={lat}&longitude={lon}&maxradiuskm={radius}&minmagnitude=2&starttime={start}';
  return {
    id: 'quakes', order: 40, group: 'hazard', icon: 'activity',
    labelKey: 'layers.quakes.name', noteKey: 'layers.quakes.note',
    provider: kit.provider('usgs_fdsn', { url: 'https://earthquake.usgs.gov/' }),
    sendsCoords: true, ttlMin: 30, radiusKm: RADIUS,
    legend: [['info', 'layers.quakes.legendSmall'], ['watch', 'layers.quakes.legend45'], ['warning', 'layers.quakes.legend6'], ['critical', 'layers.quakes.legend7']],
    fetch(ctx) {
      const url = tpl.replace('{lat}', ctx.lat).replace('{lon}', ctx.lon).replace('{radius}', RADIUS)
        .replace('minmagnitude=2', 'minmagnitude=2.5').replace(/\{[^}]*yyyy[^}]*\}|\{start\}/, kit.isoDaysAgo(30));
      return kit.load('quakes', { url, timeout: 25000 }, q.parse, { ctx });
    },
    status(d) {
      const near = (d.items || []).filter((x) => d.at && util.haversine(d.at.lat, d.at.lon, x.lat, x.lon) <= 200);
      const top = near.reduce((m, x) => Math.max(m, x.mag ?? 0), 0);
      if (top >= 6) return { level: 'warning', labelKey: 'layers.quakes.statusStrong', params: { mag: util.fmtNumber(top, { maximumFractionDigits: 1 }) } };
      if (top >= 5) return { level: 'watch', labelKey: 'layers.quakes.statusStrong', params: { mag: util.fmtNumber(top, { maximumFractionDigits: 1 }) } };
      return { level: 'ok', labelKey: 'layers.quakes.statusCount', params: { count: (d.items || []).length } };
    },
    summary(d) {
      const items = d.items || [];
      if (!items.length) return use('i18n').t('layers.quakes.none');
      const top = items.reduce((a, b) => ((b.mag ?? 0) > (a.mag ?? 0) ? b : a));
      return use('i18n').t('layers.quakes.summary', { count: items.length, mag: q.magText(top), place: top.place });
    },
    list: (d, from) => q.list(d.items, from),
    render: (L, map, d) => q.render(L, d.items),
  };
});

P.define('layer:quakes-world', (use) => {
  const kit = use('layerkit');
  const q = use('layer-quakes');
  const URL_WEEK = (kit.api('usgs_summary')?.urlTemplate || 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/{2.5|4.5|significant|all}_{hour|day|week|month}.geojson')
    .replace(/\{[^}]*\}_\{[^}]*\}/, '4.5_week');
  return {
    id: 'quakes-world', order: 41, group: 'hazard', icon: 'earth',
    labelKey: 'layers.quakesWorld.name', noteKey: 'layers.quakesWorld.note',
    provider: kit.provider('usgs_summary', { url: 'https://earthquake.usgs.gov/' }),
    sendsCoords: false, needsLocation: false, ttlMin: 15,
    fetch: () => kit.load('quakes-world', { url: URL_WEEK, timeout: 25000 }, q.parse),
    status: (d) => ({ level: 'ok', labelKey: 'layers.quakesWorld.status', params: { count: (d.items || []).length } }),
    list: (d, from) => q.list(d.items, from),
    render: (L, map, d) => q.render(L, d.items),
  };
});

P.define('layer:volcanoes', (use) => {
  const kit = use('layerkit');
  return {
    id: 'volcanoes', order: 44, group: 'hazard', icon: 'mountain',
    labelKey: 'layers.volcanoes.name', noteKey: 'layers.volcanoes.note',
    provider: kit.provider('gvp_wms', { url: 'https://volcano.si.edu/' }),
    sendsCoords: true, tiles: true, needsLocation: false, ttlMin: 0,
    render(L) {
      return kit.wms(L, 'https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows', 'GVP-VOTW:Smithsonian_VOTW_Holocene_Volcanoes', this.provider, { opacity: 1 });
    },
  };
});

P.define('layer:volcano-us', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const LEVEL = { WARNING: 'critical', WATCH: 'warning', ADVISORY: 'watch', NORMAL: 'ok' };
  const url = kit.api('usgs_hans_elevated')?.urlTemplate || 'https://volcanoes.usgs.gov/hans-public/api/volcano/getElevatedVolcanoes';
  return {
    id: 'volcano-us', order: 45, group: 'hazard', icon: 'mountain-snow',
    labelKey: 'layers.volcanoUs.name', noteKey: 'layers.volcanoUs.note',
    provider: kit.provider('usgs_hans_elevated', { url: 'https://www.usgs.gov/programs/VHP' }),
    sendsCoords: false, needsLocation: false, ttlMin: 60,
    fetch: () => kit.load('volcano-us', { url }, (raw) => {
      if (!Array.isArray(raw)) throw new Error('shape');
      return {
        items: raw.map((v) => ({
          key: v.vnum, name: v.volcano_name, obs: v.obs_fullname || v.obs_abbr || '', color: String(v.color_code || '').toUpperCase(),
          alert: String(v.alert_level || '').toUpperCase(), sent: v.sent_utc ? `${String(v.sent_utc).replace(' ', 'T')}Z` : null, url: v.notice_url || null,
        })),
      };
    }),
    status(d) {
      const level = kit.maxLevel((d.items || []).map((v) => LEVEL[v.alert])) || 'ok';
      return { level, labelKey: 'layers.volcanoUs.status', params: { count: (d.items || []).length } };
    },
    list: (d) => (d.items || []).map((v) => ({
      title: v.name, sub: [t('layers.volcanoUs.levels', { alert: t(`layers.volcanoUs.alert.${v.alert}`), color: t(`layers.volcanoUs.color.${v.color}`) }), v.obs, v.sent ? util.fmtAge(v.sent) : null].filter(Boolean).join(' · '),
      level: LEVEL[v.alert] || 'watch', url: v.url,
    })),
    render: () => null,
  };
});

P.define('layer:effis', (use) => {
  const kit = use('layerkit');
  const URL_WMS = (kit.api('effis_wms')?.urlTemplate || 'https://maps.effis.emergency.copernicus.eu/effis?').split('?')[0];
  return {
    id: 'effis', order: 50, group: 'hazard', icon: 'flame',
    labelKey: 'layers.effis.name', noteKey: 'layers.effis.note',
    provider: kit.provider('effis_wms', { url: 'https://forest-fire.emergency.copernicus.eu/' }),
    sendsCoords: true, tiles: true, needsLocation: false, ttlMin: 0,
    render(L) {
      return L.layerGroup([
        kit.wms(L, URL_WMS, 'mf010.fwi', this.provider, { opacity: 0.5 }),
        kit.wms(L, URL_WMS, 'effis.nrt.ba.poly', this.provider, { opacity: 0.9 }),
      ]);
    },
  };
});

P.define('layer:firms', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const tpl = kit.api('firms_area')?.urlTemplate || 'https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/VIIRS_SNPP_NRT/{west},{south},{east},{north}/1';
  const conf = (c) => ({ h: 'high', n: 'nominal', l: 'low' }[String(c).toLowerCase()] || 'nominal');
  return {
    id: 'firms', order: 52, group: 'hazard', icon: 'flame-kindling',
    labelKey: 'layers.firms.name', noteKey: 'layers.firms.note',
    provider: kit.provider('firms_area', { url: 'https://firms.modaps.eosdis.nasa.gov/' }),
    // FIRMS sends no CORS header (apis.json cors: "no"), so the layer needs the user's proxy as well as a key.
    sendsCoords: true, needsKey: 'firmsKey', needsProxy: kit.api('firms_area')?.cors !== 'yes', ttlMin: 60, radiusKm: 150,
    async fetch(ctx) {
      const key = use('store').keys.get('firmsKey');
      const b = ctx.bbox;
      const url = tpl.replace('{key}', encodeURIComponent(key || '')).replace('{west}', b.minLon).replace('{south}', b.minLat).replace('{east}', b.maxLon).replace('{north}', b.maxLat);
      const res = await kit.load('firms', { url, text: true, proxy: this.needsProxy, timeout: 25000 }, (text) => {
        if (!/latitude/i.test(String(text).split('\n')[0] || '')) throw new Error('csv');
        return {
          items: kit.csv(text).slice(0, 600).map((r, i) => ({
            key: i, lat: kit.num(r.latitude), lon: kit.num(r.longitude), date: r.acq_date, time: r.acq_time,
            confidence: conf(r.confidence), frp: kit.num(r.frp),
          })).filter((r) => r.lat != null && r.lon != null),
        };
      }, { ctx });
      // FIRMS answers 400 (invalid MAP_KEY), 401 or 403 when it rejects the key.
      if (!res.ok && res.error?.kind === 'http' && [400, 401, 403].includes(res.error.status)) {
        return { ...res, error: { ...res.error, kind: 'keyRejected', message: t('layers.errors.keyRejected') } };
      }
      return res;
    },
    status(d) {
      const n = (d.items || []).length;
      return n ? { level: 'watch', labelKey: 'layers.firms.status', params: { count: n } } : { level: 'ok', labelKey: 'layers.firms.none' };
    },
    list: (d, from) => kit.rows(d.items, from, (r) => ({
      title: t('layers.firms.hotspot', { confidence: t(`layers.firms.conf.${r.confidence}`) }),
      sub: [r.date, r.time ? `${String(r.time).padStart(4, '0').slice(0, 2)}:${String(r.time).padStart(4, '0').slice(2)} UTC` : null, r.frp != null ? `${util.fmtNumber(r.frp, { maximumFractionDigits: 1 })} MW` : null].filter(Boolean).join(' · '),
      level: 'warning', zoom: 11,
    })),
    render: (L, map, d) => kit.group(L, d.items, (r) => kit.point(L, r.lat, r.lon, { level: 'warning', size: 5, cls: 'lyr-fire', title: t('layers.firms.hotspot', { confidence: t(`layers.firms.conf.${r.confidence}`) }), lines: [r.date] })),
  };
});

P.define('layer:radiation', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const tpl = kit.api('bfs_odl')?.urlTemplate || 'https://www.imis.bfs.de/ogc/opendata/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=opendata:odlinfo_odl_1h_latest&outputFormat=application/json&bbox={minLat},{minLon},{maxLat},{maxLon},urn:ogc:def:crs:EPSG::4326';
  const level = (v) => (v == null ? 'unknown' : v <= 0.2 ? 'ok' : v <= 0.4 ? 'watch' : v <= 1 ? 'warning' : 'critical');
  const band = (v) => (v == null ? 'unknown' : v <= 0.2 ? 'typical' : v <= 0.4 ? 'slightly' : v <= 1 ? 'elevated' : 'high');
  const fmt = (v) => util.fmtNumber(v, { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  function nearest(d) {
    if (!d.at || !d.items?.length) return d.items?.[0] || null;
    return d.items.reduce((best, s) => (util.haversine(d.at.lat, d.at.lon, s.lat, s.lon) < util.haversine(d.at.lat, d.at.lon, best.lat, best.lon) ? s : best));
  }

  return {
    id: 'radiation', order: 60, group: 'hazard', icon: 'radiation',
    labelKey: 'layers.radiation.name', noteKey: 'layers.radiation.note',
    provider: kit.provider('bfs_odl', { url: 'https://odlinfo.bfs.de/' }),
    sendsCoords: true, ttlMin: 60, regions: ['DE'],
    legend: [['ok', 'layers.radiation.band.typical'], ['watch', 'layers.radiation.band.slightly'], ['warning', 'layers.radiation.band.elevated'], ['critical', 'layers.radiation.band.high']],
    fetch(ctx) {
      const url = `${kit.fill(tpl, ctx.bbox)}&maxFeatures=200`;
      return kit.load('radiation', { url, timeout: 25000 }, (raw) => {
        if (!Array.isArray(raw.features)) throw new Error('shape');
        return {
          items: raw.features.map((f) => {
            const p = f.properties || {};
            return {
              key: p.id || f.id, name: p.name || p.id || '', plz: p.plz || '', value: kit.num(p.value), cosmic: kit.num(p.value_cosmic),
              terrestrial: kit.num(p.value_terrestrial), unit: p.unit || 'µSv/h', end: p.end_measure || null,
              active: p.site_status == null || Number(p.site_status) === 1, validated: Number(p.validated) === 1,
              lat: kit.num(f.geometry?.coordinates?.[1]), lon: kit.num(f.geometry?.coordinates?.[0]),
            };
          }).filter((s) => s.lat != null && s.active && s.value != null),
        };
      }, { ctx });
    },
    status(d) {
      const s = nearest(d);
      if (!s) return { level: 'unknown', labelKey: 'layers.common.noData' };
      return { level: level(s.value), labelKey: `layers.radiation.band.${band(s.value)}` };
    },
    summary(d) {
      const s = nearest(d);
      if (!s) return t('layers.radiation.noStations');
      return t('layers.radiation.summary', { name: s.name, value: fmt(s.value), unit: s.unit, age: s.end ? util.fmtAge(s.end) : '–' });
    },
    list: (d, from) => kit.rows(d.items, from, (s) => ({ title: `${s.name} · ${fmt(s.value)} ${s.unit}`, sub: t(`layers.radiation.band.${band(s.value)}`), level: level(s.value), zoom: 11 })),
    render: (L, map, d) => kit.group(L, d.items, (s) => kit.point(L, s.lat, s.lon, {
      level: level(s.value), size: 7, title: `${s.name} (${s.plz})`,
      lines: [`${fmt(s.value)} ${s.unit}`, t(`layers.radiation.band.${band(s.value)}`), s.cosmic != null ? t('layers.radiation.split', { cosmic: fmt(s.cosmic), terrestrial: fmt(s.terrestrial) }) : null, s.end ? kit.when(s.end) : null],
    })),
  };
});

P.define('layer:safecast', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const tpl = kit.api('safecast')?.urlTemplate || 'https://api.safecast.org/measurements.json?distance={radiusMeters}&latitude={lat}&longitude={lon}&order=captured_at+desc&per_page=50';
  const unitText = (u) => (String(u).toLowerCase() === 'usv' ? 'µSv/h' : String(u).toLowerCase() === 'cpm' ? 'CPM' : String(u || ''));
  return {
    id: 'safecast', order: 62, group: 'hazard', icon: 'gauge',
    labelKey: 'layers.safecast.name', noteKey: 'layers.safecast.note',
    provider: kit.provider('safecast', { url: 'https://safecast.org/' }),
    sendsCoords: true, needsProxy: true, ttlMin: 60,
    fetch(ctx) {
      const url = tpl.replace('{radiusMeters}', Math.round(Math.min(ctx.radiusKm, 50) * 1000)).replace('{lat}', ctx.lat).replace('{lon}', ctx.lon);
      return kit.load('safecast', { url, proxy: true }, (raw) => {
        if (!Array.isArray(raw)) throw new Error('shape');
        return {
          items: raw.map((m, i) => ({
            key: m.id ?? i, value: kit.num(m.value), unit: unitText(m.unit), at: m.captured_at || null, name: m.location_name || '',
            lat: kit.num(m.latitude), lon: kit.num(m.longitude),
          })).filter((m) => m.lat != null && m.value != null),
        };
      }, { ctx });
    },
    status: (d) => ({ level: 'ok', labelKey: 'layers.safecast.status', params: { count: (d.items || []).length } }),
    list: (d, from) => kit.rows(d.items, from, (m) => ({ title: `${util.fmtNumber(m.value, { maximumFractionDigits: 3 })} ${m.unit}`, sub: [m.name, m.at ? util.fmtAge(m.at) : null].filter(Boolean).join(' · '), icon: 'gauge', zoom: 12 })),
    render: (L, map, d) => kit.group(L, d.items, (m) => kit.point(L, m.lat, m.lon, { level: 'info', size: 5, title: `${util.fmtNumber(m.value, { maximumFractionDigits: 3 })} ${m.unit}`, lines: [m.name, kit.when(m.at), t('layers.safecast.citizen')] })),
  };
});
