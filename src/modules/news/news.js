P.define('news', (use) => {
  const util = use('util');
  const store = use('store');
  const events = use('events');
  const net = use('net');
  const i18n = use('i18n');
  const parse = () => use('news.parse');
  const cls = () => use('news.classify');
  const t = (k, p) => i18n.t(k, p);

  const TOPICS = ['alerts', 'weather', 'space', 'security', 'health', 'energy'];
  const TOPIC_ICON = {
    all: 'newspaper', alerts: 'siren', weather: 'cloud-lightning', space: 'orbit', security: 'shield-alert',
    health: 'heart-pulse', energy: 'zap', general: 'newspaper',
  };
  const LEVEL_RANK = { critical: 4, warning: 3, watch: 2, unknown: 1, ok: 0 };
  const PROVIDERS = {
    gdacs: 'GDACS', nws: 'NOAA National Weather Service', swpc: 'NOAA Space Weather Prediction Center', usgs: 'U.S. Geological Survey',
    meteoalarm: 'MeteoAlarm (EUMETNET)', metoffice: 'Met Office', brightsky: 'Bright Sky (Deutscher Wetterdienst)',
    nina: 'BBK Warn-App NINA', reliefweb: 'ReliefWeb (UN OCHA)', who: 'World Health Organization', ecdc: 'ECDC',
    cems: 'Copernicus Emergency Management Service', tsunami: 'NOAA Tsunami Warning Centers', tagesschau: 'tagesschau.de (ARD)',
    bbc: 'BBC News', franceinfo: 'franceinfo', radiofrance: 'Radio France', rtve: 'RTVE Noticias', npr: 'NPR', dw: 'DW (Deutsche Welle)',
  };
  const SHORT = {
    gdacs: 'GDACS', nws: 'NOAA NWS', swpc: 'NOAA SWPC', usgs: 'USGS', meteoalarm: 'MeteoAlarm', metoffice: 'Met Office',
    brightsky: 'DWD', nina: 'BBK NINA', reliefweb: 'ReliefWeb', who: 'WHO', ecdc: 'ECDC', cems: 'Copernicus EMS', tsunami: 'NOAA Tsunami',
    tagesschau: 'tagesschau.de', bbc: 'BBC News', franceinfo: 'franceinfo', radiofrance: 'France Inter', rtve: 'RTVE Noticias', npr: 'NPR', dw: 'DW',
  };
  // Minimum minutes between two requests to the same feed, from the providers' notes.
  const MIN_INTERVAL = { gdacs: 10, who: 30, reliefweb: 15, cems: 30, brightsky: 10, tagesschau: 5, swpc: 5, usgs: 2, nws: 5, ecdc: 30 };
  const DEFAULT_OFF = new Set(['gdacs_rss', 'who_news_rss', 'tagesschau_api', 'radiofrance_franceinter', 'nws_atom', 'nina_dashboard']);
  const POINT_FEEDS = new Set(['brightsky_dwd_alerts']);
  const CAP_FEEDS = new Set(['meteoalarm_atom']);
  // Feed names are shown as "<provider> · <localized kind>"; the provider part is a proper name.
  const FEED_KIND = {
    gdacs_rss: 'alerts', gdacs_json: 'events', nws_atom: 'alertsByState', swpc_alerts: 'spaceAlerts', usgs_significant_atom: 'quakesSignificant',
    meteoalarm_atom: 'warnings', metoffice_uk_warnings: 'warnings', brightsky_dwd_alerts: 'warningsPoint', nina_mowas: 'warnings', nina_dashboard: 'warningsRegion',
    reliefweb_updates_rss: 'updates', reliefweb_disasters_rss: 'disasters', reliefweb_api_v2: 'reports', who_don: 'outbreaks', who_news_rss: 'newsEn',
    ecdc_threats_rss: 'threats', cems_rapid_mapping: 'activations', echo_flash: 'flash', fema_news: 'press', tsunami_ptwc: 'tsunami',
    tagesschau_api: 'headlinesApi', tagesschau_rss: 'headlines', bbc_world: 'world', bbc_uk: 'uk', bbc_science: 'science',
    franceinfo_titres: 'headlines', franceinfo_monde: 'world', radiofrance_franceinter: 'headlines', rtve_noticias: 'headlines',
    npr_news: 'headlines', npr_world: 'world', dw_en: 'edition', dw_de: 'edition', dw_es: 'edition', dw_fr: 'edition', gdelt_doc: 'articles',
    alert_nws: 'alertsPoint', alert_usgs: 'quakes45', alert_swpc_kp: 'kpIndex',
  };
  const METEOALARM = { FR: 'france', DE: 'germany', ES: 'spain', IT: 'italy', AT: 'austria', CH: 'switzerland', NL: 'netherlands', BE: 'belgium', PL: 'poland' };
  const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
  const DAY = 86400000;
  const ALERT_RADIUS = { gdacs: 500, usgs: 300 };
  const LOCAL_RADIUS_KM = 1500;

  let lastRun = 0;
  let running = null;
  let started = false;
  let lastSummary = null;
  let alertCache = [];
  const decorated = new Map();

  const statusAll = () => store.cache.get('news:status')?.data || {};
  let statusMap = { ...statusAll() };

  function apiDef(id) {
    return use('data').get('apis')?.apis?.[id] || null;
  }

  function providerOf(id) {
    return String(id).split('_')[0];
  }

  function hash(s) {
    let x = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
      x ^= s.charCodeAt(i);
      x = Math.imul(x, 0x01000193);
    }
    return (x >>> 0).toString(36);
  }

  const normTitle = (s) => cls().normalize(s).trim();

  function feedName(id, provider, lang, fallback) {
    const kind = FEED_KIND[id];
    const short = SHORT[provider];
    if (!kind || !short || !i18n.has(`news.feedKinds.${kind}`)) return fallback;
    return t('news.feedName', { provider: short, kind: t(`news.feedKinds.${kind}`, { lang: String(lang || '').toUpperCase() }) });
  }

  function builtins() {
    const feeds = use('data').get('feeds')?.feeds || [];
    return feeds.map((f) => {
      const provider = providerOf(f.id);
      return {
        id: f.id, name: feedName(f.id, provider, f.lang, f.name), provider, label: SHORT[provider] || f.name, url: f.url, kind: f.kind, type: f.type === 'official' ? 'official' : 'media',
        topics: f.topics || [], countries: f.countries || ['WORLD'], lang: f.lang, verified: f.status, termsUrl: f.termsUrl, terms: f.terms,
        attribution: f.attribution, builtin: true, point: POINT_FEEDS.has(f.id),
      };
    });
  }

  function alertServices() {
    const nws = apiDef('nws_alerts');
    const usgs = apiDef('usgs_summary');
    const kp = apiDef('swpc_kp');
    return [
      nws && { id: 'alert_nws', provider: 'nws', name: feedName('alert_nws', 'nws', 'en', nws.name), label: SHORT.nws, url: nws.urlTemplate, kind: 'json', type: 'official', countries: ['US'], point: true, service: true, termsUrl: nws.termsUrl, attribution: nws.attribution, verified: nws.status, topics: ['alerts', 'weather'] },
      usgs && { id: 'alert_usgs', provider: 'usgs', name: feedName('alert_usgs', 'usgs', 'en', usgs.name), label: SHORT.usgs, url: usgs.urlTemplate.replace(/\{[^}]*\}_\{[^}]*\}/, '4.5_day'), kind: 'json', type: 'official', countries: ['WORLD'], needsLocation: true, service: true, termsUrl: usgs.termsUrl, attribution: usgs.attribution, verified: usgs.status, topics: ['alerts', 'weather'] },
      kp && { id: 'alert_swpc_kp', provider: 'swpc', name: feedName('alert_swpc_kp', 'swpc', 'en', kp.name), label: SHORT.swpc, url: kp.urlTemplate, kind: 'json', type: 'official', countries: ['WORLD'], service: true, termsUrl: kp.termsUrl, attribution: kp.attribution, verified: kp.status, topics: ['space'] },
    ].filter(Boolean);
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  }

  function customs() {
    return (store.get().news?.customFeeds || []).map((f) => {
      const host = hostOf(f.url);
      return {
        id: `custom_${f.id}`, rawId: f.id, name: f.label || host, provider: `custom:${host}`, label: f.label || host, url: f.url,
        kind: f.kind === 'json' ? 'json' : 'rss', type: 'custom', topics: [], countries: ['WORLD'], lang: null, verified: 'custom',
        termsUrl: null, custom: true,
      };
    });
  }

  function allSources() {
    return [...builtins(), ...alertServices(), ...customs()];
  }

  function source(id) {
    return allSources().find((s) => s.id === id) || null;
  }

  function ctx() {
    const s = store.get();
    const loc = s.location?.saved || null;
    const country = String(s.settings.country || loc?.countryCode || '').toUpperCase() || null;
    const proxyTpl = store.keys.get('corsProxy') || '';
    return { loc, country, locCountry: String(loc?.countryCode || country || '').toUpperCase() || null, proxy: proxyTpl.includes('{url}'), lang: i18n.lang() };
  }

  function effectiveLangs() {
    const l = store.get().settings.newsLangs;
    if (Array.isArray(l) && l.length) return l.filter((x) => i18n.langs.includes(x));
    return [...new Set([i18n.lang(), 'en'])];
  }

  function effectiveRegion(region) {
    const c = ctx();
    let r = region || store.get().settings.newsRegion || 'location';
    if (r === 'location' && !c.loc) r = 'country';
    if (r === 'country' && !c.country) r = 'world';
    return r;
  }

  const round1 = (n) => (Math.round(Number(n) * 10) / 10).toFixed(1);

  function resolveUrl(src, c = ctx()) {
    let url = src.url;
    if (src.custom) return util.sanitizeUrl(url);
    if (url.includes('{country}')) {
      const slug = METEOALARM[c.country];
      if (!slug) return null;
      url = url.replace('{country}', slug);
    }
    if (url.includes('{lat}') || url.includes('{lon}')) {
      if (!c.loc) return null;
      url = url.replace('{lat}', round1(c.loc.lat)).replace('{lon}', round1(c.loc.lon));
    }
    if (src.id === 'tagesschau_api') url = url.replace(/\{[^}]*inland[^}]*\}/, 'inland');
    if (src.id === 'who_don') url += '&$select=Title,ItemDefaultUrl,PublicationDateAndTime';
    if (/\{[^}]*\}/.test(url)) return null;
    return url;
  }

  function isEnabled(src) {
    const toggles = store.get().news?.feedToggles || {};
    if (typeof toggles[src.id] === 'boolean') return toggles[src.id];
    return !DEFAULT_OFF.has(src.id);
  }

  const consentId = (provider) => `news:${provider}`;
  const hasConsent = (provider) => net.consent.has(consentId(provider));

  function regionOk(src, c, region) {
    if (src.custom || region === 'world') return true;
    const cs = src.countries || [];
    if (c.country && cs.includes(c.country)) return true;
    if (cs.includes('EU') && EU.includes(c.country)) return true;
    return src.type === 'official' && cs.includes('WORLD');
  }

  /*
    availability(src) -> { ok, reason } where reason is one of
    failed | needsInput | needsLocation | region | disabled | lang | needsProxy | consent
  */
  function availability(src, { region, langs, c = ctx(), ignoreFilters = false } = {}) {
    if (src.verified === 'failed') return { ok: false, reason: 'failed' };
    if (src.point || src.needsLocation) {
      if (!c.loc) return { ok: false, reason: 'needsLocation' };
      if (src.point && !(src.countries || []).includes(c.locCountry)) return { ok: false, reason: 'region' };
    }
    if (src.url.includes('{country}') && !METEOALARM[c.country]) return { ok: false, reason: 'region' };
    if (!resolveUrl(src, c)) return { ok: false, reason: 'needsInput' };
    if (!isEnabled(src)) return { ok: false, reason: 'disabled' };
    if (!ignoreFilters && !src.service) {
      if (!regionOk(src, c, effectiveRegion(region))) return { ok: false, reason: 'region' };
      if (src.type === 'media' && !(langs || effectiveLangs()).includes(src.lang)) return { ok: false, reason: 'lang' };
    }
    if (src.verified === 'needs-proxy' && !c.proxy) return { ok: false, reason: 'needsProxy' };
    if (!hasConsent(src.provider)) return { ok: false, reason: 'consent' };
    return { ok: true, reason: null };
  }

  function minInterval(src) {
    return Math.max(1, MIN_INTERVAL[src.provider] || 5) * 60000;
  }

  function saveStatus() {
    store.cache.set('news:status', statusMap);
  }

  function setStatus(id, patch) {
    statusMap = { ...statusMap, [id]: { ...(statusMap[id] || {}), ...patch } };
  }

  function statusOf(id) {
    return statusMap[id] || null;
  }

  function due(src, manual) {
    const st = statusMap[src.id];
    const now = Date.now();
    if (st?.backoffUntil && st.backoffUntil > now) return false;
    if (!st?.lastAttempt) return true;
    const age = now - st.lastAttempt;
    if (manual) return age >= minInterval(src);
    const wanted = Math.max(minInterval(src), (Number(store.get().settings.newsIntervalMin) || 15) * 60000);
    return age >= wanted - 5000;
  }

  async function fetchSource(src, c) {
    const url = resolveUrl(src, c);
    const xml = ['rss', 'atom', 'rdf'].includes(src.kind);
    const opts = { timeout: 20000, useProxy: src.verified === 'needs-proxy' ? true : 'auto' };
    setStatus(src.id, { lastAttempt: Date.now() });
    const res = xml ? await net.fetchText(url, opts) : await net.fetchJSON(url, opts);
    if (!res.ok) {
      const kind = res.error?.kind || 'http';
      setStatus(src.id, { error: kind, status: res.error?.status ?? null, backoffUntil: kind === 'ratelimit' ? Date.now() + 30 * 60000 : null });
      return { id: src.id, ok: false, kind };
    }
    try {
      let payload;
      if (src.service) payload = serviceParse(src, res.data);
      else payload = xml ? parse().parseXml(res.data, url, { cap: CAP_FEEDS.has(src.id) }) : parse().parseJson(src.id, res.data, { lang: c.lang, base: url });
      const entry = await store.cache.set(`news:feed:${src.id}`, payload);
      decorated.delete(src.id);
      setStatus(src.id, { error: null, status: null, lastOk: Date.parse(entry.fetchedAt), count: Array.isArray(payload) ? payload.length : (payload ? 1 : 0), backoffUntil: null });
      return { id: src.id, ok: true };
    } catch {
      setStatus(src.id, { error: 'parse', status: null });
      return { id: src.id, ok: false, kind: 'parse' };
    }
  }

  function serviceParse(src, data) {
    if (src.id === 'alert_nws') return parse().nwsAlerts(data);
    if (src.id === 'alert_usgs') return parse().usgsQuakes(data).filter((q) => q.mag >= 5);
    if (src.id === 'alert_swpc_kp') {
      const k = parse().kpLatest(data);
      if (!k) throw new Error('parse');
      return k;
    }
    return null;
  }

  async function pool(tasks, size = 4) {
    const results = [];
    let i = 0;
    async function worker() {
      while (i < tasks.length) {
        const job = tasks[i];
        i += 1;
        results.push(await job());
      }
    }
    await Promise.all(Array.from({ length: Math.min(size, tasks.length) }, worker));
    return results;
  }

  function plan({ manual = false } = {}) {
    const c = ctx();
    const langs = effectiveLangs();
    const spaceweather = kpFromSpaceweather();
    return allSources().filter((src) => {
      if (src.id === 'alert_swpc_kp' && spaceweather) return false;
      return availability(src, { c, langs }).ok && due(src, manual);
    });
  }

  function refresh({ manual = true } = {}) {
    if (running) return running;
    running = (async () => {
      lastRun = Date.now();
      if (!net.online()) {
        lastSummary = { at: Date.now(), offline: true, results: [] };
        running = null;
        recompute();
        return lastSummary;
      }
      const c = ctx();
      const batch = plan({ manual });
      const results = await pool(batch.map((src) => () => fetchSource(src, c)));
      saveStatus();
      lastSummary = { at: Date.now(), offline: false, results };
      running = null;
      recompute();
      return lastSummary;
    })().finally(() => {
      running = null;
    });
    return running;
  }

  function recompute() {
    alertCache = computeAlerts();
    events.emit('news:update', { at: Date.now() });
    events.emit('alerts:update', { count: alertCache.length });
  }

  function tick() {
    if (document.visibilityState !== 'visible' || !net.online()) return;
    const every = (Number(store.get().settings.newsIntervalMin) || 15) * 60000;
    if (Date.now() - lastRun >= every) refresh({ manual: false });
  }

  function start() {
    if (started) return;
    started = true;
    alertCache = computeAlerts();
    setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    events.on('online:change', (on) => {
      if (on) tick();
      else events.emit('news:update', { at: Date.now() });
    });
    events.on('location:change', () => {
      lastRun = 0;
      tick();
      recompute();
    });
    events.on('state:change', (changed) => {
      if (['location', 'news', 'consent', 'settings'].some((k) => changed.includes(k))) {
        alertCache = computeAlerts();
        events.emit('alerts:update', { count: alertCache.length });
      }
    });
    events.on('lang:change', () => {
      alertCache = computeAlerts();
    });
    setTimeout(tick, 1500);
  }

  function cachedRaw(id) {
    return store.cache.get(`news:feed:${id}`);
  }

  function decorate(src) {
    const entry = cachedRaw(src.id);
    if (!entry || !Array.isArray(entry.data)) return [];
    const memo = decorated.get(src.id);
    if (memo && memo.fetchedAt === entry.fetchedAt) return memo.items;
    const type = src.type === 'official' ? 'official' : 'media';
    const items = entry.data.map((raw) => {
      const title = parse().cleanTitle(raw.title);
      if (!title) return null;
      const lang = raw.lang || src.lang || null;
      // USGS titles read "M 6.1 - 20 km S of ..." without the word earthquake.
      const text = raw.classifyText || (src.provider === 'usgs' ? `earthquake ${title}` : title);
      const c = cls().classify(text, { lang, priors: src.topics, type });
      const alert = type === 'official' && c.topics.includes('alerts');
      const level = raw.level && raw.level !== 'ok' ? raw.level : (alert ? cls().level(title) : null);
      return {
        id: raw.id || `${src.id}-${hash(normTitle(title))}`,
        feedId: src.id,
        title,
        link: util.sanitizeUrl(raw.link),
        at: raw.at || entry.fetchedAt,
        undated: !raw.at,
        until: raw.until || null,
        source: src.label,
        sourceType: src.custom ? 'custom' : type,
        lang,
        countries: src.countries,
        topics: c.topics,
        topic: c.primary || 'general',
        alert,
        level,
        geo: raw.geo || null,
        fetchedAt: entry.fetchedAt,
      };
    }).filter(Boolean);
    decorated.set(src.id, { fetchedAt: entry.fetchedAt, items });
    return items;
  }

  function fresh(it, now = Date.now()) {
    const at = Date.parse(it.at);
    if (it.alert) {
      if (it.until) return Date.parse(it.until) > now - 6 * 3600000;
      return now - at < 7 * DAY;
    }
    return now - at <= DAY;
  }

  /* items({ tab, region, langs }) -> sorted, de-duplicated headlines from cache */
  function items({ tab = 'all', region, langs, limit = 200 } = {}) {
    const c = ctx();
    const reg = effectiveRegion(region);
    const lg = langs || effectiveLangs();
    const now = Date.now();
    const seen = new Map();
    for (const src of [...builtins(), ...customs()]) {
      if (!availability(src, { region: reg, langs: lg, c }).ok) continue;
      for (const it of decorate(src)) {
        if (!fresh(it, now)) continue;
        if (reg === 'location' && c.loc && it.geo && util.haversine(c.loc.lat, c.loc.lon, it.geo.lat, it.geo.lon) > LOCAL_RADIUS_KM) continue;
        const key = normTitle(it.title);
        const prev = seen.get(key);
        if (!prev || (prev.sourceType !== 'official' && it.sourceType === 'official') || (prev.sourceType === it.sourceType && it.at > prev.at)) seen.set(key, it);
      }
    }
    let list = [...seen.values()];
    if (tab && tab !== 'all') list = list.filter((it) => it.topics.includes(tab));
    list.sort((a, b) => {
      if (tab === 'all' && a.alert !== b.alert) return a.alert ? -1 : 1;
      return Date.parse(b.at) - Date.parse(a.at);
    });
    return list.slice(0, limit);
  }

  function kpFromSpaceweather() {
    if (!P.has('spaceweather')) return null;
    try {
      const st = use('spaceweather').status();
      if (st && Number.isFinite(Number(st.kp))) return { kp: Number(st.kp), at: st.fetchedAt || new Date().toISOString(), viaMap: true };
    } catch {
      return null;
    }
    return null;
  }

  function kpNow() {
    const fromMap = kpFromSpaceweather();
    if (fromMap) return fromMap;
    const src = alertServices().find((s) => s.id === 'alert_swpc_kp');
    if (!src || !availability(src, { ignoreFilters: true }).ok) return null;
    const entry = cachedRaw('alert_swpc_kp');
    if (!entry?.data) return null;
    return { ...entry.data, fetchedAt: entry.fetchedAt };
  }

  function computeAlerts() {
    const c = ctx();
    const now = Date.now();
    const out = [];
    const active = (src) => src && availability(src, { c, ignoreFilters: true }).ok;
    const dist = (geo) => (c.loc && geo ? util.haversine(c.loc.lat, c.loc.lon, geo.lat, geo.lon) : Infinity);
    const notExpired = (a) => !a.until || Date.parse(a.until) > now;
    const byId = Object.fromEntries(allSources().map((s) => [s.id, s]));

    if (active(byId.alert_nws)) {
      for (const a of cachedRaw('alert_nws')?.data || []) {
        if (notExpired(a)) out.push({ ...a, source: SHORT.nws, kind: 'weather' });
      }
    }
    if (active(byId.brightsky_dwd_alerts)) {
      for (const it of decorate(byId.brightsky_dwd_alerts)) {
        if (notExpired(it)) out.push({ id: it.id, level: it.level || 'watch', title: it.title, source: SHORT.brightsky, at: it.at, until: it.until, href: it.link, kind: 'weather' });
      }
    }
    if (c.loc && active(byId.gdacs_json)) {
      for (const it of decorate(byId.gdacs_json)) {
        if (!['warning', 'critical'].includes(it.level) || dist(it.geo) > ALERT_RADIUS.gdacs) continue;
        if (it.until && Date.parse(it.until) < now - DAY) continue;
        out.push({ id: it.id, level: it.level, title: it.title, source: SHORT.gdacs, at: it.at, until: it.until, href: it.link, kind: 'hazard', km: Math.round(dist(it.geo)) });
      }
    }
    if (c.loc && active(byId.alert_usgs)) {
      for (const q of cachedRaw('alert_usgs')?.data || []) {
        if (q.mag < 5 || now - Date.parse(q.at) > DAY || dist(q.geo) > ALERT_RADIUS.usgs) continue;
        let level = 'watch';
        if (q.mag >= 6.5) level = 'critical';
        else if (q.mag >= 5.5) level = 'warning';
        out.push({ id: q.id, level, title: q.title, source: SHORT.usgs, at: q.at, href: q.href, kind: 'quake', km: Math.round(dist(q.geo)) });
      }
    }
    const kp = kpNow();
    if (kp && kp.kp >= 5 && now - Date.parse(kp.at || kp.fetchedAt) < 12 * 3600000) {
      const g = Math.min(5, Math.max(1, Math.floor(kp.kp) - 4));
      let level = 'watch';
      if (g >= 4) level = 'critical';
      else if (g >= 2) level = 'warning';
      const day = String(kp.at || '').slice(0, 10);
      out.push({
        id: `swpc-kp-G${g}-${day}`, level, title: t('news.alerts.kpTitle', { g, kp: util.fmtNumber(kp.kp, { maximumFractionDigits: 1 }) }),
        source: SHORT.swpc, at: kp.at || kp.fetchedAt, href: 'https://www.swpc.noaa.gov/products/planetary-k-index', kind: 'space', kp: kp.kp,
      });
    }
    if (c.country) {
      for (const src of builtins()) {
        if (src.type !== 'official' || src.point || src.id === 'gdacs_json' || !(src.countries || []).includes(c.country) || !active(src)) continue;
        for (const it of decorate(src)) {
          if (!it.alert || !fresh(it, now)) continue;
          if (!it.until && now - Date.parse(it.at) > DAY) continue;
          out.push({ id: it.id, level: it.level || 'warning', title: it.title, source: it.source, at: it.at, until: it.until, href: it.link, kind: 'official' });
        }
      }
    }
    const dismissed = new Set(store.get().news?.dismissedAlerts || []);
    const uniq = new Map();
    for (const a of out) {
      const key = a.id || `${a.source}-${hash(normTitle(a.title))}`;
      if (!uniq.has(key)) uniq.set(key, { ...a, id: key, href: util.sanitizeUrl(a.href), dismissed: dismissed.has(key) });
    }
    return [...uniq.values()].sort((a, b) => (LEVEL_RANK[b.level] || 0) - (LEVEL_RANK[a.level] || 0) || Date.parse(b.at) - Date.parse(a.at));
  }

  /* alerts() -> active hazards near the saved location: [{ id, level, title, source, at, href, kind, dismissed }] */
  function alerts() {
    return alertCache.slice();
  }

  function dismissAlert(id) {
    store.update((s) => {
      const list = (s.news.dismissedAlerts || []).filter((x) => x !== id);
      list.push(id);
      s.news.dismissedAlerts = list.slice(-200);
    });
  }

  function restoreAlert(id) {
    store.update((s) => {
      s.news.dismissedAlerts = (s.news.dismissedAlerts || []).filter((x) => x !== id);
    });
  }

  function providerInfo(provider) {
    const srcs = allSources().filter((s) => s.provider === provider);
    const custom = provider.startsWith('custom:');
    return {
      id: provider,
      name: custom ? provider.slice(7) : (PROVIDERS[provider] || provider),
      termsUrl: srcs.find((s) => s.termsUrl)?.termsUrl || null,
      point: srcs.some((s) => s.point || s.id === 'alert_nws'),
      proxy: srcs.length > 0 && srcs.every((s) => s.verified === 'needs-proxy'),
      services: srcs.some((s) => s.service || s.point || s.id === 'gdacs_json'),
      sources: srcs,
    };
  }

  function dataSentText(info) {
    const parts = [info.point ? t('news.consent.ipLocation') : t('news.consent.ip')];
    if (info.proxy) parts.push(t('news.consent.viaProxy'));
    return parts.join(' ');
  }

  /* Providers relevant for the current filters that could be fetched once consent is given. */
  function pendingProviders({ region, langs } = {}) {
    const c = ctx();
    const map = new Map();
    for (const src of allSources()) {
      if (src.custom) continue;
      const av = availability(src, { region, langs, c });
      if (av.reason !== 'consent') continue;
      if (src.id === 'alert_swpc_kp' && kpFromSpaceweather()) continue;
      if (!map.has(src.provider)) map.set(src.provider, providerInfo(src.provider));
    }
    return [...map.values()].sort((a, b) => Number(b.services) - Number(a.services) || a.name.localeCompare(b.name));
  }

  function consentedProviders() {
    const ids = new Set(allSources().map((s) => s.provider));
    return [...ids].filter((p) => hasConsent(p));
  }

  function grantProviders(providers) {
    if (!providers.length) return;
    const now = new Date().toISOString();
    store.update((s) => {
      for (const p of providers) s.consent[consentId(p)] = now;
    });
  }

  function askProvider(provider) {
    const info = providerInfo(provider);
    return net.consent.ask(consentId(provider), { provider: info.name, dataSent: dataSentText(info), privacyUrl: info.termsUrl });
  }

  function revokeProvider(provider) {
    net.consent.revoke(consentId(provider));
  }

  function setFeedEnabled(id, on) {
    store.update((s) => {
      s.news.feedToggles = { ...(s.news.feedToggles || {}), [id]: !!on };
    });
  }

  function sources({ region, langs } = {}) {
    const c = ctx();
    return allSources().map((src) => ({
      src,
      availability: availability(src, { region, langs, c }),
      status: statusMap[src.id] || null,
      fetchedAt: cachedRaw(src.id)?.fetchedAt || null,
      enabled: isEnabled(src),
    }));
  }

  function lastUpdated() {
    let best = null;
    for (const src of allSources()) {
      if (!availability(src, { ignoreFilters: true }).ok) continue;
      const f = cachedRaw(src.id)?.fetchedAt;
      if (f && (!best || f > best)) best = f;
    }
    return best;
  }

  function hasAnyConsent() {
    return consentedProviders().length > 0;
  }

  async function testFeed({ url, kind }) {
    const safe = util.sanitizeUrl(url);
    if (!safe) return { ok: false, kind: 'invalidUrl' };
    const host = hostOf(safe);
    const provider = `custom:${host}`;
    const allowed = await net.consent.ask(consentId(provider), {
      provider: host, dataSent: t('news.consent.ip'), privacyUrl: null,
    });
    if (!allowed) return { ok: false, kind: 'consent' };
    const xml = kind !== 'json';
    const res = xml ? await net.fetchText(safe, { timeout: 15000 }) : await net.fetchJSON(safe, { timeout: 15000 });
    if (!res.ok) return { ok: false, kind: res.error?.kind || 'http', status: res.error?.status };
    try {
      const list = xml ? parse().parseXml(res.data, safe) : parse().parseJson('custom', res.data, { base: safe });
      if (!list.length) return { ok: false, kind: 'empty' };
      return { ok: true, count: list.length, latest: list[0].title };
    } catch {
      return { ok: false, kind: 'parse' };
    }
  }

  function addCustomFeed({ label, url, kind }) {
    const safe = util.sanitizeUrl(url);
    if (!safe) return null;
    const feed = { id: util.uid('f'), label: util.stripText(label || hostOf(safe), 60), url: safe, kind: kind === 'json' ? 'json' : 'rss' };
    store.update((s) => {
      s.news.customFeeds = [...(s.news.customFeeds || []), feed];
    });
    return feed;
  }

  function removeCustomFeed(id) {
    store.update((s) => {
      s.news.customFeeds = (s.news.customFeeds || []).filter((f) => f.id !== id);
    });
    store.cache.delete(`news:feed:custom_${id}`);
    decorated.delete(`custom_${id}`);
  }

  return {
    TOPICS, TOPIC_ICON, start, refresh, items, alerts, sources, source, availability, providerInfo, pendingProviders,
    consentedProviders, grantProviders, askProvider, revokeProvider, dataSentText, consentId, hasAnyConsent,
    setFeedEnabled, isEnabled, dismissAlert, restoreAlert, effectiveRegion, effectiveLangs, lastUpdated, kpNow,
    testFeed, addCustomFeed, removeCustomFeed, resolveUrl, ctx,
    isOffline: () => !net.online(),
    isRunning: () => !!running,
    lastSummary: () => lastSummary,
    minIntervalMin: (src) => Math.round(minInterval(src) / 60000),
  };
});
