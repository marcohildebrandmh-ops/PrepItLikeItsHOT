/* Space weather (NOAA SWPC scales and Kp), the OVATION aurora oval and optional NASA DONKI notifications. */

P.define('spaceweather', (use) => {
  const kit = use('layerkit');
  const t = (k, p) => use('i18n').t(k, p);
  const ID = 'spaceweather';
  const URL_SCALES = kit.api('swpc_scales')?.urlTemplate || 'https://services.swpc.noaa.gov/products/noaa-scales.json';
  const URL_KP = kit.api('swpc_kp')?.urlTemplate || 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
  const NAMES = ['none', 'minor', 'moderate', 'strong', 'severe', 'extreme'];

  const toNum = (v) => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  /*
    The SWPC Kp product changed shape: it is now an array of objects
    [{ time_tag, Kp, a_running, station_count }]; older versions were an array of arrays with a
    header row [['time_tag','Kp','a_running','station_count'], ['2024-05-10 00:00:00.000','8.67',...]].
    Both are accepted; the latest entry with a numeric Kp wins.
  */
  function parseKp(json) {
    if (!Array.isArray(json) || !json.length) return null;
    let rows = [];
    if (Array.isArray(json[0])) {
      const head = json[0].map((x) => String(x).toLowerCase());
      const hasHeader = head.includes('kp') || head.includes('time_tag');
      const ti = hasHeader ? head.indexOf('time_tag') : 0;
      const ki = hasHeader ? head.indexOf('kp') : 1;
      rows = json.slice(hasHeader ? 1 : 0).map((r) => ({ time: r[ti >= 0 ? ti : 0], kp: toNum(r[ki >= 0 ? ki : 1]) }));
    } else if (typeof json[0] === 'object') {
      rows = json.map((r) => ({
        time: r.time_tag ?? r.time ?? null,
        kp: toNum(r.Kp ?? r.kp ?? r.kp_index ?? r.estimated_kp),
      }));
    }
    const valid = rows.filter((r) => r.kp != null);
    if (!valid.length) return null;
    const last = valid[valid.length - 1];
    const time = last.time ? String(last.time).replace(' ', 'T').replace(/\.\d+$/, '') : null;
    return { kp: Math.round(last.kp * 100) / 100, time: time && !/Z|[+-]\d\d:?\d\d$/.test(time) ? `${time}Z` : time };
  }

  function gFromKp(kp) {
    if (kp == null) return null;
    if (kp >= 9) return 5;
    if (kp >= 8) return 4;
    if (kp >= 7) return 3;
    if (kp >= 6) return 2;
    if (kp >= 5) return 1;
    return 0;
  }

  function parseScales(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const scale = (v) => {
      const n = toNum(v);
      return n == null ? null : Math.max(0, Math.min(5, Math.round(n)));
    };
    const now = json['0'] || json[0];
    if (!now) return null;
    const forecast = ['1', '2', '3'].map((k) => json[k]).filter(Boolean).map((d) => ({
      date: d.DateStamp || null,
      g: scale(d.G?.Scale),
      rMinor: toNum(d.R?.MinorProb),
      rMajor: toNum(d.R?.MajorProb),
      s: toNum(d.S?.Prob),
    }));
    return { g: scale(now.G?.Scale), r: scale(now.R?.Scale), s: scale(now.S?.Scale), forecast };
  }

  const levelOf = (n) => (n == null ? null : n >= 4 ? 'critical' : n >= 3 ? 'warning' : n >= 1 ? 'watch' : 'ok');

  function compose(scalesJson, kpJson) {
    const scales = parseScales(scalesJson);
    const kp = parseKp(kpJson);
    if (!scales && !kp) throw new Error('shape');
    const gScale = scales?.g ?? gFromKp(kp?.kp);
    const rScale = scales?.r ?? null;
    const sScale = scales?.s ?? null;
    const level = kit.maxLevel([levelOf(gScale), levelOf(rScale), levelOf(sScale)]) || 'unknown';
    return { kp: kp?.kp ?? null, kpTime: kp?.time ?? null, gScale, rScale, sScale, level, forecast: scales?.forecast || [] };
  }

  function status() {
    const c = use('store').cache.get(`layer:${ID}`);
    if (!c?.data) return null;
    const d = c.data;
    return { kp: d.kp, gScale: d.gScale, rScale: d.rScale, sScale: d.sScale, level: d.level, fetchedAt: c.fetchedAt };
  }

  function ensureConsent() {
    const layer = P.has(`layer:${ID}`) ? use(`layer:${ID}`) : null;
    if (layer && P.has('layers')) return use('layers').askConsent(layer);
    return use('net').consent.ask(ID, { provider: 'NOAA Space Weather Prediction Center', dataSent: t('layers.consent.none'), privacyUrl: 'https://www.weather.gov/privacy' });
  }

  function refresh() {
    return kit.load(ID, [{ url: URL_SCALES }, { url: URL_KP, optional: true }], compose, { consentId: ID });
  }

  // Plain-language description of a NOAA scale step, e.g. describe('G', 3).
  function describe(type, n) {
    if (n == null) return t('layers.space.unknown');
    return t(`layers.space.${type}${Math.max(0, Math.min(5, n))}`);
  }

  const scaleName = (n) => t(`layers.space.names.${NAMES[n ?? 0] || 'none'}`);

  return { status, refresh, parseKp, parseScales, compose, gFromKp, describe, scaleName, ensureConsent, ID };
});

P.define('layer:spaceweather', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const { h } = util;
  const t = (k, p) => use('i18n').t(k, p);
  const sw = use('spaceweather');
  const badge = (type, n) => `${type}${n ?? '–'}`;
  return {
    id: 'spaceweather', order: 20, group: 'space', icon: 'sun',
    labelKey: 'layers.spaceweather.name', noteKey: 'layers.spaceweather.note',
    provider: kit.provider('swpc_scales', { url: 'https://www.swpc.noaa.gov/', privacy: 'https://www.weather.gov/privacy' }),
    sendsCoords: false, needsLocation: false, ttlMin: 30,
    fetch: () => sw.refresh(),
    status(d) {
      return { level: d.level || 'unknown', labelKey: 'layers.spaceweather.status', params: { g: badge('G', d.gScale), name: sw.scaleName(d.gScale) } };
    },
    summary(d) {
      const kp = d.kp != null ? util.fmtNumber(d.kp, { maximumFractionDigits: 2 }) : '–';
      return [
        h('dl', { class: 'lyr-scales' },
          h('div', null, h('dt', null, t('layers.spaceweather.geomagnetic')), h('dd', null, h('strong', { class: 'num' }, badge('G', d.gScale)), ' ', sw.scaleName(d.gScale), h('span', { class: 'hint' }, ` · Kp ${kp}${d.kpTime ? ` · ${kit.when(d.kpTime)}` : ''}`))),
          h('div', null, h('dt', null, t('layers.spaceweather.radio')), h('dd', null, h('strong', { class: 'num' }, badge('R', d.rScale)), ' ', sw.scaleName(d.rScale))),
          h('div', null, h('dt', null, t('layers.spaceweather.radiation')), h('dd', null, h('strong', { class: 'num' }, badge('S', d.sScale)), ' ', sw.scaleName(d.sScale)))),
        h('p', null, sw.describe('G', d.gScale)),
        (d.rScale ?? 0) > 0 ? h('p', null, sw.describe('R', d.rScale)) : null,
        (d.sScale ?? 0) > 0 ? h('p', null, sw.describe('S', d.sScale)) : null,
        d.forecast?.length ? h('ul', { class: 'lyr-days' }, d.forecast.map((f) => h('li', null, t('layers.spaceweather.forecastDay', {
          day: f.date ? util.fmtDate(f.date, { weekday: 'short', day: 'numeric', month: 'short' }) : '–', g: badge('G', f.g), r: f.rMinor ?? '–', s: f.s ?? '–',
        })))) : null,
      ];
    },
    render: () => null,
  };
});

P.define('layer:aurora', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const URL_OVATION = kit.api('swpc_ovation')?.urlTemplate || 'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json';
  const STEP = 2;
  const MIN_P = 4;

  // The nowcast is a 1-degree global grid (about 65 000 points); keep a 2-degree sample above 4 %.
  function sample(raw) {
    const coords = raw?.coordinates;
    if (!Array.isArray(coords)) throw new Error('shape');
    const cells = new Map();
    for (const c of coords) {
      const lon360 = Number(c[0]);
      const lat = Number(c[1]);
      const p = Number(c[2]);
      if (!Number.isFinite(p) || p < MIN_P) continue;
      const lon = lon360 > 180 ? lon360 - 360 : lon360;
      const k = `${Math.floor(lon / STEP) * STEP},${Math.floor(lat / STEP) * STEP}`;
      if ((cells.get(k) ?? 0) < p) cells.set(k, p);
    }
    const flat = [];
    for (const [k, p] of cells) {
      const [lo, la] = k.split(',').map(Number);
      flat.push(lo, la, Math.round(p));
    }
    return { cells: flat, observed: raw['Observation Time'] || null, forecast: raw['Forecast Time'] || null };
  }

  function chanceAt(d, lat, lon) {
    const kLon = Math.floor(lon / STEP) * STEP;
    const kLat = Math.floor(lat / STEP) * STEP;
    const c = d.cells || [];
    for (let i = 0; i < c.length; i += 3) if (c[i] === kLon && c[i + 1] === kLat) return c[i + 2];
    return 0;
  }

  return {
    id: 'aurora', order: 22, group: 'space', icon: 'sparkles',
    labelKey: 'layers.aurora.name', noteKey: 'layers.aurora.note',
    provider: kit.provider('swpc_ovation', { url: 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast' }),
    sendsCoords: false, needsLocation: false, ttlMin: 30,
    fetch: () => kit.load('aurora', { url: URL_OVATION, timeout: 30000 }, sample),
    status(d) {
      const from = use('layers').from();
      if (!from) return { level: 'ok', labelKey: 'layers.aurora.statusNoLoc', params: { time: kit.when(d.forecast) } };
      return { level: 'ok', labelKey: 'layers.aurora.status', params: { p: chanceAt(d, from.lat, from.lon) } };
    },
    render(L, map, d) {
      const renderer = L.canvas({ padding: 0.2 });
      const color = kit.cssVar('--ok', 'currentColor');
      const g = L.layerGroup();
      const c = d.cells || [];
      for (let i = 0; i < c.length; i += 3) {
        const p = c[i + 2];
        g.addLayer(L.rectangle([[c[i + 1], c[i]], [c[i + 1] + STEP, c[i] + STEP]], {
          renderer, stroke: false, fillColor: color, fillOpacity: util.clamp(p / 100, 0.08, 0.7), interactive: false,
        }));
      }
      return g;
    },
    summary: (d) => t('layers.aurora.summary', { time: kit.when(d.forecast) }),
  };
});

P.define('layer:donki', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const tpl = kit.api('donki_notifications')?.urlTemplate || 'https://api.nasa.gov/DONKI/notifications?startDate={start}&endDate={end}&type=all&api_key={key}';

  function summaryOf(body) {
    const text = String(body || '');
    const m = text.match(/##\s*Summary:?\s*([\s\S]*?)(\n##|$)/i);
    return util.stripText((m ? m[1] : text).replace(/#+/g, ' '), 220);
  }

  return {
    id: 'donki', order: 24, group: 'space', icon: 'orbit',
    labelKey: 'layers.donki.name', noteKey: 'layers.donki.note',
    provider: kit.provider('donki_notifications', { url: 'https://api.nasa.gov/' }),
    sendsCoords: false, needsLocation: false, needsKey: 'donkiKey', ttlMin: 60,
    fetch() {
      const key = use('store').keys.get('donkiKey') || '';
      let n = 0;
      const url = tpl.replace(/\{[^}]*yyyy[^}]*\}|\{start\}|\{end\}/g, () => (n++ === 0 ? kit.isoDaysAgo(7) : kit.isoDaysAgo(0))).replace('{key}', encodeURIComponent(key));
      return kit.load('donki', { url }, (raw) => {
        if (!Array.isArray(raw)) throw new Error('shape');
        return {
          items: raw.slice(-30).reverse().map((m) => ({
            key: m.messageID, type: m.messageType || '', issued: m.messageIssueTime || null, url: m.messageURL || null, text: summaryOf(m.messageBody),
          })),
        };
      });
    },
    status: (d) => ({ level: 'ok', labelKey: 'layers.donki.status', params: { count: (d.items || []).length } }),
    list: (d) => (d.items || []).map((m) => ({ title: `${m.type} · ${kit.when(m.issued)}`, sub: m.text, icon: 'orbit', url: m.url })),
    render: () => null,
  };
});
