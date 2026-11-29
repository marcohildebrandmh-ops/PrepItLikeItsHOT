/* Rivers and floods: GloFAS indicator (Open-Meteo), PEGELONLINE (DE), USGS (US), Environment Agency (England), Hub'Eau (FR). */

P.define('layer:glofas', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const { h } = util;
  const t = (k, p) => use('i18n').t(k, p);
  const BASE = (kit.api('om_flood')?.urlTemplate || 'https://flood-api.open-meteo.com/v1/flood?').split('?')[0];
  const BANDS = [[1.5, 'normal', 'ok'], [3, 'elevated', 'watch'], [6, 'high', 'warning'], [Infinity, 'veryHigh', 'critical']];
  const MIN_FLOW = 0.5;

  function assess(d) {
    if (d.baseline == null || d.peak == null) return { key: 'noData', level: 'unknown' };
    if (d.baseline < MIN_FLOW) return { key: 'noRiver', level: 'unknown' };
    const ratio = d.peak / d.baseline;
    const [, key, level] = BANDS.find(([max]) => ratio < max);
    return { key, level, ratio };
  }

  const m3 = (v) => `${util.fmtNumber(v, { maximumFractionDigits: v < 10 ? 1 : 0 })} m³/s`;

  return {
    id: 'glofas', order: 70, group: 'water', icon: 'chart-line',
    labelKey: 'layers.glofas.name', noteKey: 'layers.glofas.note',
    provider: kit.provider('om_flood', { url: 'https://open-meteo.com/' }),
    sendsCoords: true, ttlMin: 180,
    legend: [['ok', 'layers.glofas.band.normal'], ['watch', 'layers.glofas.band.elevated'], ['warning', 'layers.glofas.band.high'], ['critical', 'layers.glofas.band.veryHigh']],
    fetch(ctx) {
      const url = `${BASE}?latitude=${ctx.lat}&longitude=${ctx.lon}&daily=river_discharge,river_discharge_median,river_discharge_max&past_days=92&forecast_days=30`;
      return kit.load('glofas', { url, timeout: 25000 }, (raw) => {
        const d = raw.daily;
        if (!d || !Array.isArray(d.time)) throw new Error('shape');
        const today = use('util').todayISO();
        let idx = d.time.indexOf(today);
        if (idx < 0) idx = Math.max(0, d.time.findIndex((x) => x > today) - 1);
        const past = d.river_discharge.slice(0, idx + 1).map(kit.num);
        const next = (d.river_discharge_median || d.river_discharge).slice(idx, idx + 8).map(kit.num).filter((x) => x != null);
        const nextMax = (d.river_discharge_max || []).slice(idx, idx + 8).map(kit.num).filter((x) => x != null);
        return {
          gridLat: kit.num(raw.latitude), gridLon: kit.num(raw.longitude),
          today: kit.num(d.river_discharge[idx]),
          baseline: kit.median(past),
          peak: next.length ? Math.max(...next) : null,
          peakUpper: nextMax.length ? Math.max(...nextMax) : null,
        };
      }, { ctx });
    },
    status(d) {
      const a = assess(d);
      return { level: a.level, labelKey: `layers.glofas.band.${a.key}` };
    },
    summary(d) {
      const a = assess(d);
      if (a.key === 'noData' || a.key === 'noRiver') return t(`layers.glofas.explain.${a.key}`);
      return [
        h('p', null, t('layers.glofas.summary', { today: m3(d.today ?? 0), baseline: m3(d.baseline), peak: m3(d.peak), ratio: util.fmtNumber(a.ratio, { maximumFractionDigits: 1 }) })),
        use('ui').howCalculated({
          id: 'how-glofas',
          formula: [t('layers.glofas.how.f1'), t('layers.glofas.how.f2'), t('layers.glofas.how.f3')],
          inputs: [[t('layers.glofas.how.baseline'), m3(d.baseline)], [t('layers.glofas.how.peak'), m3(d.peak)], [t('layers.glofas.how.upper'), d.peakUpper != null ? m3(d.peakUpper) : '–']],
          sources: [{ title: 'Copernicus GloFAS via Open-Meteo', url: 'https://open-meteo.com/en/docs/flood-api' }],
        }),
      ];
    },
    render(L, map, d) {
      if (d.gridLat == null) return null;
      const a = assess(d);
      return kit.point(L, d.gridLat, d.gridLon, { level: a.level === 'unknown' ? 'info' : a.level, size: 9, title: t('layers.glofas.name'), lines: [t(`layers.glofas.band.${a.key}`), d.today != null ? m3(d.today) : null] });
    },
  };
});

/* River gauges share list/render code. Items: { key, name, water, value, unit, time, level, lat, lon }. */
P.define('layer-gauges', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const valueText = (g) => (g.value == null ? '–' : `${util.fmtNumber(g.value, { maximumFractionDigits: 2 })} ${g.unit || ''}`.trim());
  function list(items, from) {
    return kit.rows(items, from, (g) => ({
      title: [g.name, g.water].filter(Boolean).join(' · '),
      sub: [valueText(g), g.stateKey ? t(g.stateKey) : null, g.time ? util.fmtAge(g.time) : null].filter(Boolean).join(' · '),
      level: g.level || 'info', zoom: 12,
    }));
  }
  function render(L, items) {
    return kit.group(L, items, (g) => kit.point(L, g.lat, g.lon, {
      level: g.level || 'info', size: 6, cls: 'lyr-gauge',
      title: [g.name, g.water].filter(Boolean).join(' · '), lines: [valueText(g), g.stateKey ? t(g.stateKey) : null, g.time ? kit.when(g.time) : null],
    }));
  }
  function status(items) {
    const list2 = items || [];
    const level = kit.maxLevel(list2.map((g) => (g.level === 'info' ? null : g.level))) || 'ok';
    const high = list2.filter((g) => g.stateKey === 'layers.gauges.state.high').length;
    if (high) return { level, labelKey: 'layers.gauges.statusHigh', params: { count: high } };
    return { level, labelKey: 'layers.gauges.status', params: { count: list2.length } };
  }
  return { list, render, status };
});

P.define('layer:pegel', (use) => {
  const kit = use('layerkit');
  const g = use('layer-gauges');
  const STATE = { low: 'watch', normal: 'ok', high: 'warning' };
  const tpl = kit.api('pegelonline')?.urlTemplate || 'https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations.json?latitude={lat}&longitude={lon}&radius={radiusKm}&includeTimeseries=true&includeCurrentMeasurement=true';
  return {
    id: 'pegel', order: 72, group: 'water', icon: 'ruler',
    labelKey: 'layers.pegel.name', noteKey: 'layers.pegel.note',
    provider: kit.provider('pegelonline', { url: 'https://www.pegelonline.wsv.de/' }),
    sendsCoords: true, ttlMin: 30, regions: ['DE'],
    legend: [['ok', 'layers.gauges.state.normal'], ['watch', 'layers.gauges.state.low'], ['warning', 'layers.gauges.state.high']],
    fetch(ctx) {
      const url = kit.fill(tpl, { lat: ctx.lat, lon: ctx.lon, radiusKm: Math.min(ctx.radiusKm, 100) });
      return kit.load('pegel', { url, timeout: 25000 }, (raw) => {
        if (!Array.isArray(raw)) throw new Error('shape');
        return {
          items: raw.slice(0, 150).map((s) => {
            const w = (s.timeseries || []).find((x) => x.shortname === 'W') || (s.timeseries || [])[0];
            const m = w?.currentMeasurement;
            const state = String(m?.stateMnwMhw || '').toLowerCase();
            return {
              key: s.uuid, name: s.longname || s.shortname || '', water: s.water?.longname || s.water?.shortname || '',
              value: kit.num(m?.value), unit: w?.unit || 'cm', time: m?.timestamp || null,
              level: STATE[state] || 'info', stateKey: STATE[state] ? `layers.gauges.state.${state}` : null,
              lat: kit.num(s.latitude), lon: kit.num(s.longitude),
            };
          }).filter((s) => s.lat != null && s.lon != null),
        };
      }, { ctx });
    },
    status: (d) => g.status(d.items),
    list: (d, from) => g.list(d.items, from),
    render: (L, map, d) => g.render(L, d.items),
  };
});

P.define('layer:usgs-water', (use) => {
  const kit = use('layerkit');
  const g = use('layer-gauges');
  const tpl = kit.api('usgs_waterdata_ogc')?.urlTemplate || 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&bbox={west},{south},{east},{north}&parameter_code=00065&limit=100';
  return {
    id: 'usgs-water', order: 74, group: 'water', icon: 'droplets',
    labelKey: 'layers.usgsWater.name', noteKey: 'layers.usgsWater.note',
    provider: kit.provider('usgs_waterdata_ogc', { url: 'https://waterdata.usgs.gov/' }),
    sendsCoords: true, ttlMin: 30, regions: ['US'], radiusKm: 40,
    fetch(ctx) {
      const b = ctx.bbox;
      const url = tpl.replace('{west}', b.minLon).replace('{south}', b.minLat).replace('{east}', b.maxLon).replace('{north}', b.maxLat);
      return kit.load('usgs-water', { url, timeout: 25000 }, (raw) => {
        if (!Array.isArray(raw.features)) throw new Error('shape');
        return {
          items: raw.features.map((f) => {
            const p = f.properties || {};
            return {
              key: f.id || p.monitoring_location_id, name: String(p.monitoring_location_id || '').replace(/^USGS-/, 'USGS '), water: '',
              value: kit.num(p.value), unit: p.unit_of_measure || 'ft', time: p.time || null, level: 'info',
              lat: kit.num(f.geometry?.coordinates?.[1]), lon: kit.num(f.geometry?.coordinates?.[0]),
            };
          }).filter((s) => s.lat != null),
        };
      }, { ctx });
    },
    status: (d) => g.status(d.items),
    list: (d, from) => g.list(d.items, from),
    render: (L, map, d) => g.render(L, d.items),
  };
});

P.define('layer:ea-flood', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const g = use('layer-gauges');
  const t = (k, p) => use('i18n').t(k, p);
  const SEV = { 1: 'critical', 2: 'warning', 3: 'watch', 4: 'ok' };
  const tplFloods = kit.api('ea_flood')?.urlTemplate || 'https://environment.data.gov.uk/flood-monitoring/id/floods?lat={lat}&long={lon}&dist={radiusKm}';
  const tplStations = kit.api('ea_stations')?.urlTemplate || 'https://environment.data.gov.uk/flood-monitoring/id/stations?lat={lat}&long={lon}&dist={radiusKm}';
  return {
    id: 'ea-flood', order: 76, group: 'water', icon: 'cloud-rain',
    labelKey: 'layers.eaFlood.name', noteKey: 'layers.eaFlood.note',
    provider: kit.provider('ea_flood', { url: 'https://environment.data.gov.uk/flood-monitoring/doc/reference' }),
    sendsCoords: true, ttlMin: 15, regions: ['GB'],
    legend: [['watch', 'layers.eaFlood.sev.3'], ['warning', 'layers.eaFlood.sev.2'], ['critical', 'layers.eaFlood.sev.1']],
    fetch(ctx) {
      const p = { lat: ctx.lat, lon: ctx.lon, radiusKm: Math.min(ctx.radiusKm, 30) };
      return kit.load('ea-flood', [{ url: kit.fill(tplFloods, p), timeout: 25000 }, { url: kit.fill(tplStations, p), optional: true, timeout: 25000 }], (floods, stations) => {
        if (!Array.isArray(floods?.items)) throw new Error('shape');
        return {
          warnings: floods.items.slice(0, 40).map((w) => ({
            key: w['@id'] || w.floodAreaID, title: w.description || w.eaAreaName || '', area: w.eaAreaName || '',
            severityLevel: kit.num(w.severityLevel), level: SEV[kit.num(w.severityLevel)] || 'watch', raised: w.timeRaised || null,
            river: w.floodArea?.riverOrSea || '',
          })),
          items: (stations?.items || []).slice(0, 100).map((s) => ({
            key: s['@id'] || s.stationReference, name: s.label || '', water: s.riverName || '', value: null, unit: '', time: null, level: 'info',
            lat: kit.num(s.lat), lon: kit.num(s.long),
          })).filter((s) => s.lat != null && s.lon != null && typeof s.name === 'string'),
        };
      }, { ctx });
    },
    status(d) {
      const active = (d.warnings || []).filter((w) => w.severityLevel != null && w.severityLevel < 4);
      if (!active.length) return { level: 'ok', labelKey: 'layers.alerts.none' };
      return { level: kit.maxLevel(active.map((w) => w.level)), labelKey: 'layers.alerts.count', params: { count: active.length } };
    },
    list(d, from) {
      const warn = (d.warnings || []).map((w) => ({
        title: w.title, sub: [t(`layers.eaFlood.sev.${w.severityLevel || 3}`), w.river, w.raised ? util.fmtAge(w.raised) : null].filter(Boolean).join(' · '), level: w.level, lat: null, lon: null,
      }));
      return [...warn, ...g.list(d.items, from)];
    },
    render: (L, map, d) => g.render(L, d.items),
  };
});

P.define('layer:hubeau', (use) => {
  const kit = use('layerkit');
  const g = use('layer-gauges');
  const tpl = (kit.api('hubeau_hydrometrie')?.urlTemplate || 'https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?latitude={lat}&longitude={lon}&distance={radiusKm}&grandeur_hydro=H&size=50').replace('size=50', 'size=300');
  return {
    id: 'hubeau', order: 78, group: 'water', icon: 'chart-column',
    labelKey: 'layers.hubeau.name', noteKey: 'layers.hubeau.note',
    provider: kit.provider('hubeau_hydrometrie', { url: 'https://hubeau.eaufrance.fr/' }),
    sendsCoords: true, ttlMin: 30, regions: ['FR'],
    fetch(ctx) {
      const url = kit.fill(tpl, { lat: ctx.lat, lon: ctx.lon, radiusKm: Math.min(ctx.radiusKm, 50) });
      return kit.load('hubeau', { url, timeout: 25000 }, (raw) => {
        if (!Array.isArray(raw.data)) throw new Error('shape');
        const latest = new Map();
        for (const o of raw.data) {
          const prev = latest.get(o.code_station);
          if (!prev || String(o.date_obs) > String(prev.date_obs)) latest.set(o.code_station, o);
        }
        return {
          items: [...latest.values()].map((o) => ({
            key: o.code_station, name: o.libelle_station || o.code_station, water: o.libelle_cours_eau || '',
            value: o.resultat_obs != null ? kit.num(o.resultat_obs) / 10 : null, unit: 'cm', time: o.date_obs || null, level: 'info',
            lat: kit.num(o.latitude), lon: kit.num(o.longitude),
          })).filter((s) => s.lat != null),
        };
      }, { ctx });
    },
    status: (d) => g.status(d.items),
    list: (d, from) => g.list(d.items, from),
    render: (L, map, d) => g.render(L, d.items),
  };
});
