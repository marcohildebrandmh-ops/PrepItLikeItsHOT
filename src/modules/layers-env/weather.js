/* Weather and warning layers: Open-Meteo forecast and air quality, NWS, DWD (Bright Sky), MeteoAlarm, NHC. */

function wmoGroup(code) {
  const c = Number(code);
  if (c === 0) return 'clear';
  if (c === 1 || c === 2) return 'partly';
  if (c === 3) return 'overcast';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if (c === 66 || c === 67) return 'freezingRain';
  if (c >= 61 && c <= 65) return 'rain';
  if (c >= 71 && c <= 77) return 'snow';
  if (c >= 80 && c <= 82) return 'showers';
  if (c === 85 || c === 86) return 'snowShowers';
  if (c === 95) return 'thunder';
  if (c >= 96 && c <= 99) return 'thunderHail';
  return 'unknown';
}

P.define('layer:weather', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const { h } = util;
  const t = (k, p) => use('i18n').t(k, p);
  const BASE = (kit.api('om_forecast')?.urlTemplate || 'https://api.open-meteo.com/v1/forecast?').split('?')[0];
  const cond = (code) => t(`layers.wmo.${wmoGroup(code)}`);

  function nowLine(d) {
    const c = d.current;
    return t('layers.weather.now', {
      temp: kit.temp(c.temp), feels: kit.temp(c.feels), cond: cond(c.code),
      wind: kit.speed(c.wind), dir: c.windDir != null ? util.compassLabel(c.windDir) : '–', gust: kit.speed(c.gust),
    });
  }

  function dayLine(day) {
    return t('layers.weather.day', {
      day: util.fmtDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' }), cond: cond(day.code),
      max: kit.temp(day.tmax), min: kit.temp(day.tmin), precip: util.fmtNumber(day.precip ?? 0, { maximumFractionDigits: 1 }), gust: kit.speed(day.gust),
    });
  }

  return {
    id: 'weather', order: 10, group: 'weather', icon: 'cloud-sun',
    labelKey: 'layers.weather.name', noteKey: 'layers.weather.note',
    provider: kit.provider('om_forecast', { url: 'https://open-meteo.com/' }),
    sendsCoords: true, ttlMin: 30,
    fetch(ctx) {
      const url = `${BASE}?latitude=${ctx.lat}&longitude=${ctx.lon}&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code`
        + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&forecast_days=3&timezone=auto';
      return kit.load('weather', { url }, (raw) => {
        const c = raw.current || {};
        const d = raw.daily || {};
        if (!raw.current && !raw.daily) throw new Error('shape');
        return {
          current: {
            temp: kit.num(c.temperature_2m), feels: kit.num(c.apparent_temperature), wind: kit.num(c.wind_speed_10m),
            windDir: kit.num(c.wind_direction_10m), gust: kit.num(c.wind_gusts_10m), code: kit.num(c.weather_code), time: c.time || null,
          },
          days: (d.time || []).slice(0, 3).map((date, i) => ({
            date, code: kit.num(d.weather_code?.[i]), tmax: kit.num(d.temperature_2m_max?.[i]), tmin: kit.num(d.temperature_2m_min?.[i]),
            precip: kit.num(d.precipitation_sum?.[i]), gust: kit.num(d.wind_gusts_10m_max?.[i]),
          })),
        };
      }, { ctx });
    },
    status(d) {
      const gusts = [d.current?.gust, ...(d.days || []).map((x) => x.gust)].filter((x) => x != null);
      const maxGust = gusts.length ? Math.max(...gusts) : 0;
      const codes = [d.current?.code, ...(d.days || []).map((x) => x.code)].map(wmoGroup);
      if (maxGust >= 118) return { level: 'critical', labelKey: 'layers.weather.status.hurricane', params: { gust: kit.speed(maxGust) } };
      if (maxGust >= 89) return { level: 'warning', labelKey: 'layers.weather.status.storm', params: { gust: kit.speed(maxGust) } };
      if (codes.includes('freezingRain')) return { level: 'warning', labelKey: 'layers.weather.status.ice' };
      if (codes.includes('thunder') || codes.includes('thunderHail')) return { level: 'watch', labelKey: 'layers.weather.status.thunder' };
      if (maxGust >= 62) return { level: 'watch', labelKey: 'layers.weather.status.gusty', params: { gust: kit.speed(maxGust) } };
      return { level: 'ok', labelKey: 'layers.weather.status.calm' };
    },
    summary(d) {
      return [h('p', null, nowLine(d)), h('ul', { class: 'lyr-days' }, (d.days || []).map((day) => h('li', null, dayLine(day))))];
    },
    render(L, map, d) {
      if (!d.at) return null;
      return kit.point(L, d.at.lat, d.at.lon, { level: 'info', size: 9, cls: 'lyr-weather', title: t('layers.weather.name'), lines: [nowLine(d), ...(d.days || []).map(dayLine)] });
    },
  };
});

P.define('layer:airquality', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const BASE = (kit.api('om_airquality')?.urlTemplate || 'https://air-quality-api.open-meteo.com/v1/air-quality?').split('?')[0];
  const BANDS = [[20, 'good', 'ok'], [40, 'fair', 'ok'], [60, 'moderate', 'watch'], [80, 'poor', 'warning'], [100, 'veryPoor', 'critical'], [Infinity, 'extremelyPoor', 'critical']];
  const band = (aqi) => BANDS.find(([max]) => aqi <= max) || BANDS[BANDS.length - 1];

  function line(d) {
    const fmt = (v) => (v == null ? '–' : util.fmtNumber(v, { maximumFractionDigits: 0 }));
    return t('layers.airquality.line', { aqi: fmt(d.eaqi), band: d.eaqi == null ? '–' : t(`layers.airquality.band.${band(d.eaqi)[1]}`), pm25: fmt(d.pm25), pm10: fmt(d.pm10), us: fmt(d.usaqi) });
  }

  return {
    id: 'airquality', order: 12, group: 'weather', icon: 'wind',
    labelKey: 'layers.airquality.name', noteKey: 'layers.airquality.note',
    provider: kit.provider('om_airquality', { url: 'https://open-meteo.com/' }),
    sendsCoords: true, ttlMin: 60,
    legend: [['ok', 'layers.airquality.band.good'], ['watch', 'layers.airquality.band.moderate'], ['warning', 'layers.airquality.band.poor'], ['critical', 'layers.airquality.band.veryPoor']],
    fetch(ctx) {
      const url = `${BASE}?latitude=${ctx.lat}&longitude=${ctx.lon}&current=pm10,pm2_5,european_aqi,us_aqi`;
      return kit.load('airquality', { url }, (raw) => {
        const c = raw.current;
        if (!c) throw new Error('shape');
        return { pm10: kit.num(c.pm10), pm25: kit.num(c.pm2_5), eaqi: kit.num(c.european_aqi), usaqi: kit.num(c.us_aqi), time: c.time || null };
      }, { ctx });
    },
    status(d) {
      if (d.eaqi == null) return { level: 'unknown', labelKey: 'layers.common.noData' };
      const [, key, level] = band(d.eaqi);
      return { level, labelKey: `layers.airquality.band.${key}` };
    },
    summary: (d) => line(d),
    render(L, map, d) {
      if (!d.at) return null;
      const level = d.eaqi == null ? 'info' : band(d.eaqi)[2];
      return kit.point(L, d.at.lat, d.at.lon, { level, size: 9, title: t('layers.airquality.name'), lines: [line(d)] });
    },
  };
});

/* Shared helpers for alert lists. */
P.define('layer-alerts', (use) => {
  const kit = use('layerkit');
  const t = (k, p) => use('i18n').t(k, p);
  function status(items) {
    const active = items || [];
    if (!active.length) return { level: 'ok', labelKey: 'layers.alerts.none' };
    return { level: kit.maxLevel(active.map((a) => a.level)) || 'watch', labelKey: 'layers.alerts.count', params: { count: active.length } };
  }
  function rows(items) {
    return (items || []).map((a) => ({
      title: a.title, sub: [a.sub, a.expires ? t('layers.alerts.until', { time: kit.when(a.expires) }) : null].filter(Boolean).join(' · '),
      level: a.level, url: a.url || null, lat: null, lon: null,
    }));
  }
  function ring(L, at, items) {
    if (!at || !items?.length) return null;
    const level = kit.maxLevel(items.map((a) => a.level)) || 'watch';
    return kit.point(L, at.lat, at.lon, { level, size: 12, cls: 'lyr-ring', title: t('layers.alerts.count', { count: items.length }), lines: items.slice(0, 6).map((a) => a.title) });
  }
  return { status, rows, ring };
});

P.define('layer:nws', (use) => {
  const kit = use('layerkit');
  const alerts = use('layer-alerts');
  const SEV = { Extreme: 'critical', Severe: 'warning', Moderate: 'watch', Minor: 'watch' };
  const tpl = kit.api('nws_alerts')?.urlTemplate || 'https://api.weather.gov/alerts/active?point={lat},{lon}';
  return {
    id: 'nws', order: 14, group: 'weather', icon: 'siren',
    labelKey: 'layers.nws.name', noteKey: 'layers.nws.note',
    provider: kit.provider('nws_alerts', { url: 'https://www.weather.gov/' }),
    sendsCoords: true, ttlMin: 10, regions: ['US'],
    fetch(ctx) {
      const url = tpl.replace('{lat}', kit.num(ctx.lat).toFixed(2)).replace('{lon}', kit.num(ctx.lon).toFixed(2));
      return kit.load('nws', { url, headers: { Accept: 'application/geo+json' } }, (raw) => {
        if (!Array.isArray(raw.features)) throw new Error('shape');
        return {
          items: raw.features.slice(0, 50).map((f) => {
            const p = f.properties || {};
            return {
              key: f.id || p.id, title: p.event || p.headline || '', sub: p.areaDesc ? use('util').stripText(p.areaDesc, 120) : '',
              level: SEV[p.severity] || 'watch', onset: p.onset || null, expires: p.expires || p.ends || null,
              geometry: f.geometry && /Polygon/.test(f.geometry.type) ? f.geometry : null,
            };
          }),
        };
      }, { ctx });
    },
    status: (d) => alerts.status(d.items),
    list: (d) => alerts.rows(d.items),
    render(L, map, d) {
      const g = L.featureGroup();
      for (const a of d.items || []) {
        if (a.geometry) L.geoJSON(a.geometry, { className: `lyr-shape lyr-${a.level} lyr-in` }).bindPopup(kit.popup(a.title, [a.sub])).addTo(g);
      }
      const r = alerts.ring(L, d.at, d.items);
      if (r) g.addLayer(r);
      return g;
    },
  };
});

P.define('layer:dwd', (use) => {
  const kit = use('layerkit');
  const alerts = use('layer-alerts');
  const SEV = { minor: 'watch', moderate: 'warning', severe: 'critical', extreme: 'critical' };
  const tpl = kit.api('brightsky_alerts')?.urlTemplate || 'https://api.brightsky.dev/alerts?lat={lat}&lon={lon}';
  return {
    id: 'dwd', order: 15, group: 'weather', icon: 'bell-ring',
    labelKey: 'layers.dwd.name', noteKey: 'layers.dwd.note',
    provider: kit.provider('brightsky_alerts', { url: 'https://brightsky.dev/', privacy: 'https://brightsky.dev/docs/' }),
    sendsCoords: true, ttlMin: 10, regions: ['DE'],
    fetch(ctx) {
      const url = kit.fill(tpl, { lat: ctx.lat, lon: ctx.lon });
      return kit.load('dwd', { url }, (raw) => {
        if (!Array.isArray(raw.alerts)) throw new Error('shape');
        return {
          place: raw.location?.name || null,
          items: raw.alerts.slice(0, 30).map((a) => ({
            key: a.id ?? a.alert_id, title_de: a.event_de || a.headline_de || '', title_en: a.event_en || a.headline_en || '',
            sub_de: a.headline_de || '', sub_en: a.headline_en || '', level: SEV[String(a.severity || '').toLowerCase()] || 'watch',
            onset: a.onset || a.effective || null, expires: a.expires || null,
          })),
        };
      }, { ctx });
    },
    status: (d) => alerts.status(d.items),
    list(d) {
      const de = use('i18n').lang() === 'de';
      return alerts.rows((d.items || []).map((a) => ({ ...a, title: (de ? a.title_de : a.title_en) || a.title_de, sub: de ? a.sub_de : a.sub_en })));
    },
    render(L, map, d) {
      const de = use('i18n').lang() === 'de';
      return alerts.ring(L, d.at, (d.items || []).map((a) => ({ ...a, title: (de ? a.title_de : a.title_en) || a.title_de })));
    },
  };
});

P.define('layer:meteoalarm', (use) => {
  const kit = use('layerkit');
  const alerts = use('layer-alerts');
  const SEV = { minor: 'watch', moderate: 'warning', severe: 'critical', extreme: 'critical' };
  const RANK = { critical: 3, warning: 2, watch: 1 };
  const tpl = 'https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-{country}';

  function slug(cc) {
    try {
      return new Intl.DisplayNames(['en'], { type: 'region' }).of(cc).toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
    } catch {
      return null;
    }
  }

  return {
    id: 'meteoalarm', order: 16, group: 'weather', icon: 'cloud-lightning',
    labelKey: 'layers.meteoalarm.name', noteKey: 'layers.meteoalarm.note',
    provider: kit.provider('meteoalarm_atom', { url: 'https://meteoalarm.org/' }),
    sendsCoords: false, needsLocation: false, needsProxy: true, ttlMin: 30,
    fetch(ctx) {
      const country = ctx.countryCode && slug(ctx.countryCode);
      if (!country) return Promise.resolve({ ok: false, data: null, fromCache: false, fetchedAt: null, error: { kind: 'nocountry' } });
      const url = tpl.replace('{country}', country);
      return kit.load('meteoalarm', { url, text: true, proxy: true, timeout: 30000 }, (text) => {
        const doc = kit.parseXml(text);
        const now = Date.now();
        const items = kit.byLocal(doc, 'entry').map((e) => ({
          key: kit.xmlText(e, 'id') || kit.xmlText(e, 'identifier'),
          title: kit.xmlText(e, 'event') || kit.xmlText(e, 'title'),
          sub: kit.xmlText(e, 'areaDesc'),
          level: SEV[kit.xmlText(e, 'severity').toLowerCase()] || 'watch',
          onset: kit.xmlText(e, 'onset') || null,
          expires: kit.xmlText(e, 'expires') || null,
        })).filter((a) => !a.expires || new Date(a.expires).getTime() > now);
        items.sort((a, b) => (RANK[b.level] || 0) - (RANK[a.level] || 0));
        return { country: ctx.countryCode, items: items.slice(0, 40) };
      });
    },
    status: (d) => alerts.status(d.items),
    list: (d) => alerts.rows(d.items),
    render: () => null,
  };
});

P.define('layer:nhc', (use) => {
  const kit = use('layerkit');
  const BASE = 'https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer';
  const CONES = [8, 34, 60, 86, 112, 138, 164, 190, 216, 242, 268, 294, 320, 346, 372];
  // Outlook areas plus forecast track, cone and watch/warning sublayers for every storm slot.
  const SHOW = [1, 2, 3, ...CONES.flatMap((c) => [c - 1, c, c + 1])].join(',');
  const SIZE = 40075016.68557849;
  return {
    id: 'nhc', order: 18, group: 'weather', icon: 'tornado',
    labelKey: 'layers.nhc.name', noteKey: 'layers.nhc.note',
    provider: kit.provider('nhc_gis_mapserver', { url: 'https://www.nhc.noaa.gov/' }),
    sendsCoords: true, tiles: true, needsLocation: false, ttlMin: 0,
    render(L) {
      const Export = L.TileLayer.extend({
        getTileUrl(c) {
          const res = SIZE / 2 ** c.z;
          const minx = -SIZE / 2 + c.x * res;
          const maxy = SIZE / 2 - c.y * res;
          const bbox = [minx, maxy - res, minx + res, maxy].map((v) => v.toFixed(1)).join(',');
          return `${BASE}/export?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:${SHOW}&f=image`;
        },
      });
      return new Export('', { opacity: 0.85, maxZoom: 12, className: 'lyr-tiles lyr-in', attribution: kit.attribution(this.provider) });
    },
  };
});
