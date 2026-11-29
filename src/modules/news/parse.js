/*
  Feed parsers. They extract only headline, link, date (and coordinates or a
  severity where an alert feed provides them). Descriptions and article bodies
  are never read. Every string leaves here as plain, whitespace-collapsed text.
*/
P.define('news.parse', (use) => {
  const util = use('util');
  const MAX_ITEMS = 60;

  function cleanTitle(s) {
    const text = String(s ?? '').replace(/<[^>]*>?/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ');
    return util.stripText(text, 280);
  }

  function cleanLink(link, base) {
    if (typeof link !== 'string' || !link.trim()) return null;
    let abs = link.trim();
    try {
      abs = new URL(abs, base || undefined).href;
    } catch {
      return null;
    }
    return util.sanitizeUrl(abs);
  }

  function toISO(value) {
    if (value == null || value === '') return null;
    let v = value;
    if (typeof v === 'string') {
      v = v.trim();
      // SWPC and similar: 'YYYY-MM-DD HH:MM:SS(.mmm)' in UTC without zone
      if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(v)) v = `${v.replace(' ', 'T')}Z`;
    }
    const d = typeof v === 'number' ? new Date(v) : new Date(v);
    if (Number.isNaN(d.getTime())) return null;
    const now = Date.now();
    return new Date(Math.min(d.getTime(), now + 5 * 60000)).toISOString();
  }

  const childrenByName = (el, name) => [...el.children].filter((c) => c.localName === name);
  const childText = (el, ...names) => {
    for (const n of names) {
      const c = childrenByName(el, n)[0];
      if (c && c.textContent.trim()) return c.textContent;
    }
    return '';
  };

  function atomLink(entry) {
    const links = childrenByName(entry, 'link');
    const alt = links.find((l) => !l.getAttribute('rel') || l.getAttribute('rel') === 'alternate') || links[0];
    if (!alt) return '';
    return alt.getAttribute('href') || alt.textContent || '';
  }

  function geoOf(entry) {
    const pt = childText(entry, 'point');
    if (pt) {
      const [lat, lon] = pt.trim().split(/[\s,]+/).map(Number);
      if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
    }
    const lat = Number(childText(entry, 'lat'));
    const lon = Number(childText(entry, 'long', 'lon'));
    if (childText(entry, 'lat') && Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
    return null;
  }

  const CAP_LEVEL = { extreme: 'critical', severe: 'warning', moderate: 'watch', minor: 'watch' };

  /*
    parseXml(text, base, { cap }) - with cap (MeteoAlarm Atom and other CAP-in-Atom feeds) the
    entry's cap:severity and cap:expires become the level and end time; expired entries are dropped.
  */
  function parseXml(text, base, { cap = false } = {}) {
    const doc = new DOMParser().parseFromString(String(text || ''), 'text/xml');
    if (doc.getElementsByTagName('parsererror').length || !doc.documentElement) throw new Error('parse');
    const root = doc.documentElement.localName;
    if (!['rss', 'feed', 'RDF', 'channel'].includes(root)) throw new Error('parse');
    let nodes = [...doc.getElementsByTagNameNS('*', 'item')];
    let atom = false;
    if (!nodes.length) {
      nodes = [...doc.getElementsByTagNameNS('*', 'entry')];
      atom = true;
    }
    const out = [];
    for (const n of cap ? nodes : nodes.slice(0, MAX_ITEMS)) {
      if (out.length >= MAX_ITEMS) break;
      const title = cleanTitle(childText(n, 'title'));
      if (!title) continue;
      const link = cleanLink(atom ? atomLink(n) : (childText(n, 'link') || atomLink(n) || childText(n, 'guid')), base);
      const at = toISO(childText(n, 'pubDate', 'date', 'updated', 'published', 'issued'));
      if (cap) {
        const until = childText(n, 'expires').trim();
        const untilMs = until ? Date.parse(until) : NaN;
        if (Number.isFinite(untilMs) && untilMs < Date.now()) continue;
        const level = CAP_LEVEL[childText(n, 'severity').trim().toLowerCase()] || null;
        out.push({ title, link, at, until: Number.isFinite(untilMs) ? new Date(untilMs).toISOString() : null, level, geo: null });
        continue;
      }
      out.push({ title, link, at, geo: geoOf(n) });
    }
    return out;
  }

  const pick = (o, ...keys) => {
    for (const k of keys) {
      const v = k.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), o);
      if (v != null && v !== '') return v;
    }
    return null;
  };

  const GDACS_LEVEL = { red: 'critical', orange: 'warning', green: 'ok' };
  const SEVERITY = { extreme: 'critical', severe: 'warning', moderate: 'watch', minor: 'watch' };
  const SWPC_PREFIX = /^(ALERT|WARNING|WATCH|SUMMARY|EXTENDED WARNING|CANCEL[A-Z ]*)\s*:\s*/i;

  const adapters = {
    gdacs_json(data) {
      const feats = Array.isArray(data?.features) ? data.features : [];
      return feats.map((f) => {
        const p = f.properties || {};
        const lvl = GDACS_LEVEL[String(p.alertlevel || '').toLowerCase()] || 'unknown';
        const c = f.geometry?.type === 'Point' ? f.geometry.coordinates : null;
        return {
          title: cleanTitle(pick(p, 'name', 'description')),
          link: cleanLink(pick(p, 'url.report', 'url.details'), 'https://www.gdacs.org/'),
          at: toISO(pick(p, 'fromdate', 'datemodified')),
          until: toISO(pick(p, 'todate')),
          level: lvl,
          geo: c && Number.isFinite(Number(c[1])) ? { lat: Number(c[1]), lon: Number(c[0]) } : null,
          country: cleanTitle(p.country || ''),
        };
      }).filter((it) => it.title && (it.level === 'warning' || it.level === 'critical'));
    },
    swpc_alerts(data) {
      const list = Array.isArray(data) ? data : [];
      return list.map((a) => {
        const lines = String(a.message || '').split(/\r?\n/).map((l) => l.trim());
        const head = lines.find((l) => SWPC_PREFIX.test(l)) || '';
        return {
          title: cleanTitle(head),
          classifyText: cleanTitle(head.replace(SWPC_PREFIX, '')),
          link: 'https://www.swpc.noaa.gov/products/alerts-watches-and-warnings',
          at: toISO(a.issue_datetime),
        };
      }).filter((it) => it.title);
    },
    brightsky_dwd_alerts(data, ctx) {
      const list = Array.isArray(data?.alerts) ? data.alerts : [];
      const de = ctx.lang === 'de';
      return list.map((a) => ({
        id: a.id != null ? `dwd-${a.id}` : null,
        title: cleanTitle(de ? (a.headline_de || a.headline_en) : (a.headline_en || a.headline_de)),
        link: 'https://www.dwd.de/DE/wetter/warnungen/warnWetter_node.html',
        at: toISO(a.onset || a.effective),
        until: toISO(a.expires),
        level: SEVERITY[String(a.severity || '').toLowerCase()] || 'watch',
        lang: de || !a.headline_en ? 'de' : 'en',
      })).filter((it) => it.title);
    },
    nina_mowas(data, ctx) {
      const list = Array.isArray(data) ? data : [];
      return list.map((a) => ({
        id: a.id ? `nina-${a.id}` : null,
        title: cleanTitle(ctx.lang === 'de' ? pick(a, 'i18nTitle.de', 'i18nTitle.en') : pick(a, 'i18nTitle.en', 'i18nTitle.de')),
        link: a.id ? cleanLink(`https://warnung.bund.de/meldungen/${encodeURIComponent(a.id)}`) : 'https://warnung.bund.de/',
        at: toISO(a.startDate),
        level: SEVERITY[String(a.severity || '').toLowerCase()] || 'warning',
      })).filter((it) => it.title);
    },
    who_don(data) {
      const list = Array.isArray(data?.value) ? data.value : [];
      return list.map((a) => {
        const path = String(a.ItemDefaultUrl || '');
        return {
          title: cleanTitle(a.Title),
          link: path ? cleanLink(`https://www.who.int/emergencies/disease-outbreak-news/item${path.startsWith('/') ? '' : '/'}${path}`) : null,
          at: toISO(a.PublicationDateAndTime),
        };
      }).filter((it) => it.title);
    },
    cems_rapid_mapping(data) {
      const list = Array.isArray(data?.results) ? data.results : [];
      return list.map((a) => ({
        title: cleanTitle(a.name),
        link: a.code ? cleanLink(`https://rapidmapping.emergency.copernicus.eu/${encodeURIComponent(a.code)}`) : null,
        at: toISO(a.activationTime),
      })).filter((it) => it.title);
    },
    tagesschau_api(data) {
      const list = Array.isArray(data?.news) ? data.news : [];
      return list.map((a) => ({
        title: cleanTitle(a.title),
        link: cleanLink(a.shareURL || a.detailsweb),
        at: toISO(a.date),
      })).filter((it) => it.title);
    },
  };

  function genericJson(data, base) {
    let list = data;
    if (!Array.isArray(list)) {
      list = pick(data || {}, 'items', 'articles', 'news', 'value', 'results', 'entries', 'data', 'features') || [];
    }
    if (!Array.isArray(list)) return [];
    return list.slice(0, MAX_ITEMS).map((raw) => {
      const a = raw && raw.properties && !raw.title ? raw.properties : raw || {};
      return {
        title: cleanTitle(pick(a, 'title', 'headline', 'name', 'Title')),
        link: cleanLink(pick(a, 'url', 'link', 'href', 'external_url', 'shareURL', 'url.report'), base),
        at: toISO(pick(a, 'date_published', 'pubDate', 'published', 'date', 'updated', 'time', 'publishedAt', 'created')),
      };
    }).filter((it) => it.title);
  }

  function parseJson(feedId, data, ctx = {}) {
    const fn = adapters[feedId];
    const out = fn ? fn(data, ctx) : genericJson(data, ctx.base);
    return out.slice(0, MAX_ITEMS);
  }

  function nwsAlerts(data) {
    const feats = Array.isArray(data?.features) ? data.features : [];
    return feats.map((f) => {
      const p = f.properties || {};
      return {
        id: `nws-${p.id || f.id || ''}`,
        title: cleanTitle(p.headline || p.event),
        level: SEVERITY[String(p.severity || '').toLowerCase()] || 'unknown',
        at: toISO(p.onset || p.effective || p.sent),
        until: toISO(p.ends || p.expires),
        href: 'https://alerts.weather.gov/',
      };
    }).filter((a) => a.title);
  }

  function usgsQuakes(data) {
    const feats = Array.isArray(data?.features) ? data.features : [];
    return feats.map((f) => {
      const p = f.properties || {};
      const c = f.geometry?.coordinates || [];
      return {
        id: `usgs-${f.id || p.code || ''}`,
        title: cleanTitle(p.title || `M ${p.mag} ${p.place || ''}`),
        mag: Number(p.mag),
        at: toISO(p.time),
        href: cleanLink(p.url) || 'https://earthquake.usgs.gov/earthquakes/map/',
        geo: Number.isFinite(Number(c[1])) ? { lat: Number(c[1]), lon: Number(c[0]) } : null,
      };
    }).filter((q) => q.title && Number.isFinite(q.mag));
  }

  function kpLatest(data) {
    if (!Array.isArray(data) || !data.length) return null;
    let rows = data;
    if (Array.isArray(data[0])) {
      const head = data[0].map((x) => String(x).toLowerCase());
      const ti = head.indexOf('time_tag');
      const ki = head.findIndex((x) => x === 'kp' || x === 'kp_index');
      rows = data.slice(1).map((r) => ({ time_tag: r[ti], Kp: r[ki] }));
    }
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const r = rows[i] || {};
      const kp = Number(r.Kp ?? r.kp ?? r.kp_index ?? r.estimated_kp);
      if (Number.isFinite(kp)) return { kp, at: toISO(r.time_tag) };
    }
    return null;
  }

  return { parseXml, parseJson, nwsAlerts, usgsQuakes, kpLatest, cleanTitle, cleanLink, toISO };
});
