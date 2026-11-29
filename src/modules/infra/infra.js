P.define('infra', (use) => {
  const util = use('util');
  const { haversine, bearing } = util;
  const store = () => use('store');
  const net = () => use('net');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);

  const INFRA_RADII = [5, 25, 100];
  const MIL_RADII = [5, 25, 100, 250];
  const DEFAULT_INFRA_RADIUS = 25;
  const DEFAULT_MIL_RADIUS = 25;
  const TTL_MS = 24 * 3600 * 1000;
  // Query centres are rounded to 0.01 degrees (about 1 km) before they leave the device;
  // the radius is widened by this slack so the full circle around the true point is covered.
  const SLACK_KM = 1;
  const OSM_COPYRIGHT = 'https://www.openstreetmap.org/copyright';

  const TIERS = {
    local: [2, 10],
    service: [5, 25],
    regional: [25, 50],
    strategic: [100, 100],
  };

  const has = (tags, k, v) => (v === undefined ? tags[k] != null : tags[k] === v);
  const SUBSTATION_VOLTAGE = '(^|;)(2[2-9][0-9]|[3-9][0-9][0-9])[0-9][0-9][0-9]($|;)';
  const reVoltage = new RegExp(SUBSTATION_VOLTAGE);
  const reNotMainline = /^(subway|light_rail|monorail|funicular)$/;

  // Each kind lists the exact Overpass filters (q) and the same rule in JS (match) used to classify results.
  const KINDS = [
    { id: 'hospital', icon: 'hospital', tier: 'service', q: ['nwr["amenity"="hospital"]'], match: (g) => has(g, 'amenity', 'hospital') },
    { id: 'pharmacy', icon: 'pill', tier: 'local', q: ['nwr["amenity"="pharmacy"]'], match: (g) => has(g, 'amenity', 'pharmacy') },
    { id: 'fire', icon: 'flame', tier: 'service', q: ['nwr["amenity"="fire_station"]'], match: (g) => has(g, 'amenity', 'fire_station') },
    { id: 'police', icon: 'siren', tier: 'service', q: ['nwr["amenity"="police"]'], match: (g) => has(g, 'amenity', 'police') },
    {
      id: 'shelter', icon: 'users', tier: 'service',
      q: ['nwr["emergency"="assembly_point"]', 'nwr["emergency"="disaster_help_point"]', 'nwr["amenity"="shelter"]["shelter_type"="bomb_shelter"]'],
      match: (g) => has(g, 'emergency', 'assembly_point') || has(g, 'emergency', 'disaster_help_point') || (has(g, 'amenity', 'shelter') && has(g, 'shelter_type', 'bomb_shelter')),
      sub: (g) => (g.emergency === 'assembly_point' ? 'assembly' : g.emergency === 'disaster_help_point' ? 'helpPoint' : 'publicShelter'),
    },
    { id: 'fuel', icon: 'fuel', tier: 'local', q: ['nwr["amenity"="fuel"]'], match: (g) => has(g, 'amenity', 'fuel') },
    { id: 'supermarket', icon: 'shopping-cart', tier: 'local', q: ['nwr["shop"="supermarket"]'], match: (g) => has(g, 'shop', 'supermarket') },
    {
      id: 'water', icon: 'droplet', tier: 'local',
      q: ['nwr["amenity"="drinking_water"]', 'nwr["amenity"="water_point"]', 'nwr["emergency"="drinking_water"]',
        'nwr["man_made"="water_well"]["drinking_water"!="no"]', 'nwr["natural"="spring"]["drinking_water"!="no"]'],
      match: (g) => has(g, 'amenity', 'drinking_water') || has(g, 'amenity', 'water_point') || has(g, 'emergency', 'drinking_water')
        || ((has(g, 'man_made', 'water_well') || has(g, 'natural', 'spring')) && g.drinking_water !== 'no'),
      sub: (g) => (g.natural === 'spring' ? 'spring' : g.man_made === 'water_well' ? 'well' : g.emergency === 'drinking_water' ? 'emergencyWater' : 'tap'),
    },
    { id: 'nuclear', icon: 'radiation', tier: 'strategic', q: ['nwr["power"="plant"]["plant:source"="nuclear"]'], match: (g) => has(g, 'power', 'plant') && has(g, 'plant:source', 'nuclear') },
    {
      id: 'substation', icon: 'zap', tier: 'regional', q: [`nwr["power"="substation"]["voltage"~"${SUBSTATION_VOLTAGE}"]`],
      match: (g) => has(g, 'power', 'substation') && reVoltage.test(String(g.voltage || '')),
    },
    { id: 'dam', icon: 'dam', tier: 'strategic', q: ['nwr["waterway"="dam"]["name"]'], match: (g) => has(g, 'waterway', 'dam') && has(g, 'name') },
    {
      id: 'airport', icon: 'plane', tier: 'strategic', q: ['nwr["aeroway"="aerodrome"]["iata"]', 'nwr["aeroway"="aerodrome"]["aerodrome"="international"]'],
      match: (g) => has(g, 'aeroway', 'aerodrome') && (has(g, 'iata') || has(g, 'aerodrome', 'international')),
    },
    { id: 'port', icon: 'anchor', tier: 'regional', q: ['nwr["industrial"="port"]'], match: (g) => has(g, 'industrial', 'port') },
    {
      id: 'rail', icon: 'train-front', tier: 'regional', q: ['nwr["railway"="station"]["train"="yes"]["station"!~"^(subway|light_rail|monorail|funicular)$"]'],
      match: (g) => has(g, 'railway', 'station') && has(g, 'train', 'yes') && !reNotMainline.test(String(g.station || '')),
    },
    { id: 'chemical', icon: 'flask-conical', tier: 'regional', q: ['nwr["industrial"="chemical"]'], match: (g) => has(g, 'industrial', 'chemical') },
  ];
  const KIND_BY_ID = new Map(KINDS.map((k) => [k.id, k]));

  const MIL_TYPES = ['base', 'barracks', 'airfield', 'naval_base', 'range', 'training_area'];
  const LANDUSE_KEYS = ['farmland', 'meadow', 'forest', 'wood', 'residential', 'industrial', 'commercial', 'retail'];

  const WIKIDATA_COUNTRY = {
    DE: 'Q183', AT: 'Q40', CH: 'Q39', FR: 'Q142', ES: 'Q29', IT: 'Q38', NL: 'Q55', BE: 'Q31', LU: 'Q32', PL: 'Q36', CZ: 'Q213',
    DK: 'Q35', SE: 'Q34', NO: 'Q20', FI: 'Q33', GB: 'Q145', IE: 'Q27', PT: 'Q45', HU: 'Q28', US: 'Q30', CA: 'Q16', AU: 'Q408',
  };

  const round2 = (n) => Math.round(n * 100) / 100;
  const f5 = (n) => Number(n).toFixed(5);
  const metres = (km) => Math.round(km * 1000);

  function savedLocation() {
    const s = store().get().location?.saved;
    return s && Number.isFinite(s.lat) && Number.isFinite(s.lon) ? s : null;
  }

  function countryCode() {
    const st = store().get();
    const cc = st.location?.saved?.countryCode || st.settings?.country || '';
    return String(cc).toUpperCase() || null;
  }

  function infraRadius() {
    const r = Number(store().get().layers?.infraRadiusKm);
    return INFRA_RADII.includes(r) ? r : DEFAULT_INFRA_RADIUS;
  }

  function militaryRadius() {
    const r = Number(store().get().layers?.militaryRadiusKm);
    return MIL_RADII.includes(r) ? r : DEFAULT_MIL_RADIUS;
  }

  function setRadius(key, km) {
    store().update((s) => {
      if (!s.layers || typeof s.layers !== 'object') s.layers = { enabled: {}, militaryRadiusKm: DEFAULT_MIL_RADIUS };
      s.layers[key] = km;
    });
  }

  const kindRadius = (kind, R) => {
    const [lo, hi] = TIERS[KIND_BY_ID.get(kind).tier];
    return Math.min(hi, Math.max(lo, R));
  };

  function centerOf(lat, lon) {
    return { lat: round2(lat), lon: round2(lon) };
  }

  const cKey = (c) => `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`;

  function elementPoint(el) {
    if (Number.isFinite(el.lat) && Number.isFinite(el.lon)) return { lat: el.lat, lon: el.lon };
    if (el.center && Number.isFinite(el.center.lat)) return { lat: el.center.lat, lon: el.center.lon };
    return null;
  }

  const elId = (el) => `${(el.type || 'x')[0]}${el.id}`;

  function cleanName(tags) {
    const lang = use('i18n').lang();
    const n = tags[`name:${lang}`] || tags.name || tags.official_name || null;
    return n ? util.stripText(n, 90) : null;
  }

  // Greedy merge: higher-ranked items (named first) are kept; later items closer than minKm to a kept one are folded into it.
  function dedupe(items, minKm, rank) {
    const sorted = [...items].sort((a, b) => rank(b) - rank(a));
    const out = [];
    for (const it of sorted) {
      const dup = out.find((o) => o.k === it.k && haversine(o.la, o.lo, it.la, it.lo) < minKm);
      if (dup) {
        if (!dup.n && it.n) dup.n = it.n;
        if (!dup.op && it.op) dup.op = it.op;
      } else {
        out.push({ ...it });
      }
    }
    return out;
  }

  // ---------- Queries ----------

  function amenityQL(c, R) {
    const lines = [];
    for (const k of KINDS) {
      const r = metres(kindRadius(k.id, R) + SLACK_KM);
      for (const f of k.q) lines.push(`${f}(around:${r},${f5(c.lat)},${f5(c.lon)});`);
    }
    return `[out:json][timeout:30];(${lines.join('')});out center tags;`;
  }

  function militaryQL(c, R) {
    const r = metres(R + SLACK_KM);
    const at = `(around:${r},${f5(c.lat)},${f5(c.lon)})`;
    const timeout = R > 100 ? 90 : 25;
    return `[out:json][timeout:${timeout}];(nwr["military"~"^(base|barracks|airfield|naval_base|range|training_area)$"]${at};nwr["landuse"="military"]${at};nwr["aeroway"="aerodrome"]["military"="airfield"]${at};);out center tags;`;
  }

  function contextQL(c) {
    const at5 = `(around:5000,${f5(c.lat)},${f5(c.lon)})`;
    const parts = ['[out:json][timeout:25];', `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)$"]${at5};out count;`];
    for (const k of LANDUSE_KEYS) {
      parts.push(k === 'wood' ? `wr["natural"="wood"]${at5};out count;` : `wr["landuse"="${k}"]${at5};out count;`);
    }
    parts.push(`node["place"~"^(city|town)$"]["population"](around:150000,${f5(c.lat)},${f5(c.lon)});out;`);
    return parts.join('');
  }

  function transformAmenities(c, R) {
    return (elements, meta) => {
      const items = [];
      for (const el of elements) {
        const tags = el.tags || {};
        const p = elementPoint(el);
        if (!p) continue;
        for (const k of KINDS) {
          if (!k.match(tags)) continue;
          if (haversine(c.lat, c.lon, p.lat, p.lon) > kindRadius(k.id, R) + SLACK_KM + 0.05) continue;
          items.push({ id: elId(el), k: k.id, n: cleanName(tags), op: tags.operator ? util.stripText(tags.operator, 60) : null, s: k.sub ? k.sub(tags) : null, la: p.lat, lo: p.lon });
        }
      }
      const radii = Object.fromEntries(KINDS.map((k) => [k.id, kindRadius(k.id, R)]));
      return { ...meta, center: c, radiusKm: R, radii, items: dedupe(items, 0.04, (i) => (i.n ? 1 : 0)) };
    };
  }

  function militaryType(tags) {
    if (MIL_TYPES.includes(tags.military)) return tags.military;
    if (tags.aeroway === 'aerodrome') return 'airfield';
    return 'area';
  }

  function isHistoric(tags) {
    if (tags.historic || tags.ruins === 'yes') return true;
    if (Object.keys(tags).some((k) => k.startsWith('abandoned') || k.startsWith('disused') || k.startsWith('demolished') || k.startsWith('was:'))) return true;
    if ((tags.military === 'bunker' || tags.military === 'trench') && tags.landuse !== 'military') return true;
    return false;
  }

  const MIL_RANK = { base: 5, naval_base: 5, airfield: 5, barracks: 3, range: 2, training_area: 2, area: 1 };

  function transformMilitary(c, R) {
    return (elements, meta) => {
      const sites = [];
      for (const el of elements) {
        const tags = el.tags || {};
        const p = elementPoint(el);
        if (!p || isHistoric(tags)) continue;
        if (haversine(c.lat, c.lon, p.lat, p.lon) > R + SLACK_KM + 0.05) continue;
        // Only name, type and operator are kept; no other tags are stored or shown.
        sites.push({ id: elId(el), k: 'military', n: cleanName(tags), ty: militaryType(tags), op: tags.operator ? util.stripText(tags.operator, 60) : null, la: p.lat, lo: p.lon });
      }
      const merged = dedupe(sites, 0.3, (s) => (s.n ? 10 : 0) + (MIL_RANK[s.ty] || 0));
      return { ...meta, center: c, radiusKm: R, sites: merged };
    };
  }

  function transformContext(c) {
    return (elements, meta) => {
      const counts = elements.filter((e) => e.type === 'count').map((e) => Number(e.tags?.ways ?? 0) + Number(e.tags?.relations ?? 0));
      const landuse = {};
      LANDUSE_KEYS.forEach((k, i) => {
        landuse[k] = Number.isFinite(counts[i + 1]) ? counts[i + 1] : null;
      });
      const places = elements.filter((e) => e.type === 'node' && e.tags).map((e) => ({
        n: cleanName(e.tags), pop: Number(String(e.tags.population || '').replace(/[^\d]/g, '')) || 0, la: e.lat, lo: e.lon,
      })).filter((p) => p.n && p.pop > 0);
      return { ...meta, center: c, roads5: Number.isFinite(counts[0]) ? counts[0] : null, landuse, places };
    };
  }

  // ---------- Cache lookup ----------

  function findCache(prefix, from, { minRadius = 0, maxOffsetKm = 2 } = {}) {
    let best = null;
    for (const { id } of store().cache.list()) {
      if (!id.startsWith(prefix)) continue;
      const entry = store().cache.get(id);
      const d = entry?.data;
      if (!d?.center) continue;
      if ((d.radiusKm ?? Infinity) < minRadius) continue;
      if (haversine(from.lat, from.lon, d.center.lat, d.center.lon) > maxOffsetKm) continue;
      if (!best || entry.fetchedAt > best.fetchedAt) best = { ...entry, id };
    }
    return best;
  }

  const isFresh = (entry) => !!entry && Date.now() - Date.parse(entry.fetchedAt) < TTL_MS;

  function withGeo(item, from, fetchedAt) {
    return {
      ...item,
      name: item.n,
      kind: item.k,
      lat: item.la,
      lon: item.lo,
      km: haversine(from.lat, from.lon, item.la, item.lo),
      bearingDeg: bearing(from.lat, from.lon, item.la, item.lo),
      fetchedAt,
    };
  }

  // ---------- Fetchers ----------

  async function fetchAmenities({ lat, lon, radiusKm, interactive = true } = {}) {
    const from = lat != null ? { lat, lon } : savedLocation();
    if (!from) return { ok: false, data: null, fromCache: false, fetchedAt: null, error: { kind: 'nolocation', message: t('infra.errors.nolocation') } };
    const R = INFRA_RADII.includes(radiusKm) ? radiusKm : infraRadius();
    const c = centerOf(from.lat, from.lon);
    const res = await use('overpass').query(amenityQL(c, R), {
      cacheId: `infra:amen:${cKey(c)}:${R}`, layerId: 'infra', interactive, timeoutS: 40, transform: transformAmenities(c, R),
    });
    if (res.ok) events.emit('layer:data', { id: 'infra' });
    return res;
  }

  async function fetchMilitary({ lat, lon, radiusKm, interactive = true } = {}) {
    const from = lat != null ? { lat, lon } : savedLocation();
    if (!from) return { ok: false, data: null, fromCache: false, fetchedAt: null, error: { kind: 'nolocation', message: t('infra.errors.nolocation') } };
    const R = MIL_RADII.includes(radiusKm) ? radiusKm : militaryRadius();
    const c = centerOf(from.lat, from.lon);
    const res = await use('overpass').query(militaryQL(c, R), {
      cacheId: `infra:mil:${cKey(c)}:${R}`, layerId: 'military', interactive, timeoutS: R > 100 ? 100 : 35, transform: transformMilitary(c, R),
    });
    if (res.ok) events.emit('layer:data', { id: 'military' });
    return res;
  }

  async function fetchContext({ lat, lon, interactive = true } = {}) {
    const c = centerOf(lat, lon);
    return use('overpass').query(contextQL(c), {
      cacheId: `infra:ctx:${cKey(c)}`, layerId: 'infra', interactive, timeoutS: 35, transform: transformContext(c),
    });
  }

  // Cached result for the current radius, or a fresh-enough larger radius cut down locally.
  function militaryEntry(from, R) {
    if (!from) return null;
    return findCache('infra:mil:', from, { minRadius: R });
  }

  // ---------- Public read API (cache only) ----------

  function nearest(kind, from) {
    const p = from && Number.isFinite(from.lat) ? from : savedLocation();
    if (!p) return null;
    if (kind === 'military') {
      const entry = findCache('infra:mil:', p);
      if (!entry) return null;
      const list = entry.data.sites.map((s) => withGeo(s, p, entry.fetchedAt)).sort((a, b) => a.km - b.km);
      return list[0] ? pick(list[0]) : null;
    }
    if (!KIND_BY_ID.has(kind)) return null;
    const entry = findCache('infra:amen:', p);
    if (!entry) return null;
    let best = null;
    for (const it of entry.data.items) {
      if (it.k !== kind) continue;
      const g = withGeo(it, p, entry.fetchedAt);
      if (!best || g.km < best.km) best = g;
    }
    return best ? pick(best) : null;
  }

  function pick(g) {
    return { name: g.name, km: g.km, bearingDeg: g.bearingDeg, lat: g.lat, lon: g.lon, fetchedAt: g.fetchedAt, kind: g.kind, sub: g.s || g.ty || null, operator: g.op || null, id: g.id };
  }

  function military(radiusKm) {
    const from = savedLocation();
    const R = Number(radiusKm) || militaryRadius();
    const entry = militaryEntry(from, R) || (from ? findCache('infra:mil:', from) : null);
    if (!entry) return [];
    return entry.data.sites
      .map((s) => withGeo(s, from, entry.fetchedAt))
      .filter((s) => s.km <= R)
      .sort((a, b) => a.km - b.km)
      .map((s) => ({ ...pick(s), type: s.ty }));
  }

  function amenityList(from, entry) {
    if (!entry || !from) return [];
    return entry.data.items.map((it) => withGeo(it, from, entry.fetchedAt)).sort((a, b) => a.km - b.km);
  }

  function facts(lat, lon) {
    const p = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : savedLocation();
    const out = {
      counts: {}, nearestKm: {}, roads: { r5: null }, landuse: null, landuseMethod: 'polygonCount5km',
      places: { city50k: null, city250k: null }, fetchedAt: null, completeness: 0,
      source: 'OpenStreetMap contributors (ODbL) via Overpass API', sourceUrl: OSM_COPYRIGHT, mirror: null,
    };
    if (!p) return out;
    const amen = findCache('infra:amen:', p);
    const ctx = findCache('infra:ctx:', p);
    const mil = findCache('infra:mil:', p);
    const stamps = [];
    let completeness = 0;
    if (amen) {
      const offset = haversine(p.lat, p.lon, amen.data.center.lat, amen.data.center.lon);
      const list = amenityList(p, amen);
      for (const k of KINDS) {
        const covered = (amen.data.radii?.[k.id] ?? 0) + SLACK_KM - offset;
        const ofKind = list.filter((i) => i.k === k.id);
        const count = (r) => (r <= covered ? ofKind.filter((i) => i.km <= r).length : null);
        out.counts[k.id] = { r1: count(1), r5: count(5), r25: count(25), r100: count(100) };
        out.nearestKm[k.id] = ofKind[0] && ofKind[0].km <= covered ? ofKind[0].km : null;
      }
      stamps.push(amen.fetchedAt);
      out.mirror = amen.data.mirror;
      completeness += 0.55;
    }
    if (mil) {
      const sites = mil.data.sites.map((s) => withGeo(s, p, mil.fetchedAt)).sort((a, b) => a.km - b.km);
      const covered = mil.data.radiusKm + SLACK_KM - haversine(p.lat, p.lon, mil.data.center.lat, mil.data.center.lon);
      const count = (r) => (r <= covered ? sites.filter((s) => s.km <= r).length : null);
      out.counts.military = { r1: count(1), r5: count(5), r25: count(25), r100: count(100) };
      out.nearestKm.military = sites[0] && sites[0].km <= covered ? sites[0].km : null;
      stamps.push(mil.fetchedAt);
      completeness += 0.1;
    }
    if (ctx) {
      out.roads.r5 = ctx.data.roads5;
      out.landuse = { ...ctx.data.landuse };
      const placeList = (ctx.data.places || []).map((pl) => ({ name: pl.n, pop: pl.pop, km: haversine(p.lat, p.lon, pl.la, pl.lo) })).sort((a, b) => a.km - b.km);
      const first = (min) => {
        const f = placeList.find((pl) => pl.pop >= min);
        return f ? { name: f.name, km: f.km, population: f.pop } : null;
      };
      out.places = { city50k: first(50000), city250k: first(250000) };
      stamps.push(ctx.fetchedAt);
      completeness += 0.35;
    }
    out.fetchedAt = stamps.length ? stamps.sort()[0] : null;
    out.completeness = Math.round(completeness * 100) / 100;
    return out;
  }

  async function loadFacts(lat, lon, { interactive = true, military: withMilitary = false } = {}) {
    const p = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : savedLocation();
    if (!p) return facts();
    const amen = findCache('infra:amen:', p);
    if (!isFresh(amen)) await fetchAmenities({ lat: p.lat, lon: p.lon, interactive });
    if (!isFresh(findCache('infra:ctx:', p))) await fetchContext({ lat: p.lat, lon: p.lon, interactive });
    if (withMilitary && !isFresh(findCache('infra:mil:', p))) await fetchMilitary({ lat: p.lat, lon: p.lon, interactive });
    return facts(p.lat, p.lon);
  }

  // ---------- Wikidata context and user-provided GeoJSON ----------

  function wikidataSparql(qid) {
    return [
      'SELECT DISTINCT ?item ?itemLabel ?coord WHERE {',
      `  ?item wdt:P31/wdt:P279* wd:Q245016 ; wdt:P17 wd:${qid} ; wdt:P625 ?coord .`,
      '  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved . }',
      `  SERVICE wikibase:label { bd:serviceParam wikibase:language "${use('i18n').lang()},en". }`,
      '}',
      'LIMIT 3000',
    ].join('\n');
  }

  function parseWkt(s) {
    const m = /Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i.exec(String(s || ''));
    return m ? { lon: Number(m[1]), lat: Number(m[2]) } : null;
  }

  async function fetchWikidata({ interactive = true } = {}) {
    const cc = countryCode();
    const qid = cc ? WIKIDATA_COUNTRY[cc] : null;
    if (!qid) return { ok: false, data: null, fromCache: false, fetchedAt: null, error: { kind: 'nocountry', message: t('infra.wikidata.noCountry') } };
    const consentKey = 'wikidata';
    if (!net().consent.has(consentKey)) {
      const ok = interactive && await net().consent.ask(consentKey, {
        provider: t('infra.wikidata.provider'), dataSent: t('infra.wikidata.dataSent'), privacyUrl: 'https://foundation.wikimedia.org/wiki/Policy:Privacy_policy',
      });
      if (!ok) {
        const cached = store().cache.get(`infra:wd:${cc}`);
        return { ok: false, data: cached?.data || null, fromCache: !!cached, fetchedAt: cached?.fetchedAt || null, error: { kind: 'consent', message: net().errorText({ kind: 'consent' }) } };
      }
    }
    const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(wikidataSparql(qid))}`;
    const res = await net().fetchJSON(url, { timeout: 30000, headers: { Accept: 'application/sparql-results+json' }, useProxy: false });
    if (!res.ok) {
      const cached = store().cache.get(`infra:wd:${cc}`);
      return { ...res, data: cached?.data || null, fromCache: !!cached, fetchedAt: cached?.fetchedAt || null };
    }
    const seen = new Set();
    const items = [];
    for (const b of res.data?.results?.bindings || []) {
      const id = String(b.item?.value || '').split('/').pop();
      const pt = parseWkt(b.coord?.value);
      if (!id || !pt || seen.has(id)) continue;
      seen.add(id);
      const label = b.itemLabel?.value;
      items.push({ id, k: 'wikidata', n: label && label !== id ? util.stripText(label, 90) : null, ty: 'wikidata', la: pt.lat, lo: pt.lon });
    }
    const entry = await store().cache.set(`infra:wd:${cc}`, { country: cc, items });
    events.emit('layer:data', { id: 'military' });
    return { ok: true, data: entry.data, fromCache: false, fetchedAt: entry.fetchedAt, error: null };
  }

  function wikidataCached() {
    const cc = countryCode();
    return cc ? store().cache.get(`infra:wd:${cc}`) : null;
  }

  function byoMilitaryEntries() {
    const list = store().get().byo?.customLayers;
    if (!Array.isArray(list)) return [];
    return list.filter((e) => e && e.kind === 'geojson' && (e.military === true || (Array.isArray(e.tags) && e.tags.includes('military'))));
  }

  function featurePoint(geom) {
    if (!geom) return null;
    if (geom.type === 'Point') return { lon: geom.coordinates[0], lat: geom.coordinates[1] };
    let ring = null;
    if (geom.type === 'Polygon') [ring] = geom.coordinates;
    else if (geom.type === 'MultiPolygon') [[ring]] = geom.coordinates;
    else if (geom.type === 'LineString' || geom.type === 'MultiPoint') ring = geom.coordinates;
    if (!Array.isArray(ring) || !ring.length) return null;
    const s = ring.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1]], [0, 0]);
    return { lon: s[0] / ring.length, lat: s[1] / ring.length };
  }

  function parseByo(entry, gj) {
    const feats = Array.isArray(gj?.features) ? gj.features.slice(0, 5000) : [];
    const out = [];
    feats.forEach((f, i) => {
      const pt = featurePoint(f?.geometry);
      if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lon)) return;
      const pr = f.properties || {};
      const name = pr.name || pr.NAME || pr.title || pr.label || pr.SITE_NAME || pr.siteName || null;
      out.push({ id: `${entry.id}-${i}`, k: 'custom', n: name ? util.stripText(String(name), 90) : null, ty: 'custom', srcLabel: entry.label || entry.id, la: pt.lat, lo: pt.lon });
    });
    return out;
  }

  async function fetchByo({ interactive = true } = {}) {
    const results = [];
    for (const e of byoMilitaryEntries()) {
      if (e.data && typeof e.data === 'object') {
        results.push({ entry: e, items: parseByo(e, e.data), fetchedAt: null, ok: true });
        continue;
      }
      const url = util.sanitizeUrl(e.url);
      if (!url) continue;
      const cid = `byo:${e.id}`;
      if (!net().consent.has(cid)) {
        const ok = interactive && await net().consent.ask(cid, { provider: new URL(url).host, dataSent: null, privacyUrl: null });
        if (!ok) continue;
      }
      const res = await net().fetchJSON(url, { cacheId: `infra:byo:${e.id}`, timeout: 20000 });
      results.push({ entry: e, items: res.data ? parseByo(e, res.data) : [], fetchedAt: res.fetchedAt, ok: res.ok, error: res.error });
    }
    return results;
  }

  function byoCached() {
    return byoMilitaryEntries().map((e) => {
      if (e.data && typeof e.data === 'object') return { entry: e, items: parseByo(e, e.data), fetchedAt: null };
      const c = store().cache.get(`infra:byo:${e.id}`);
      return { entry: e, items: c ? parseByo(e, c.data) : [], fetchedAt: c?.fetchedAt || null, missing: !c };
    });
  }

  function legalNote(cc) {
    const notes = {
      DE: { url: 'https://www.gesetze-im-internet.de/stgb/__109g.html', verified: true },
      US: { url: 'https://www.law.cornell.edu/uscode/text/18/795', verified: true },
      GB: { url: 'https://www.legislation.gov.uk/ukpga/2023/32/section/4', verified: true },
      CH: { url: 'https://www.fedlex.admin.ch/eli/cc/54/757_781_799/de', verified: true },
      PL: { url: 'https://bip.brpo.gov.pl/pl/content/rpo-obiekty-strategiczne-zakaz-fotografowania-mon-odpowiedz', verified: true },
      FR: { url: 'https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006165357/', verified: false },
      ES: { url: 'https://www.boe.es/buscar/act.php?id=BOE-A-1975-5292', verified: false },
    };
    const n = cc ? notes[cc] : null;
    return n ? { country: cc, textKey: `infra.legal.${cc}`, ...n } : null;
  }

  return {
    KINDS: KINDS.map(({ id, icon, tier }) => ({ id, icon, tier, labelKey: `infra.kinds.${id}`, filters: KIND_BY_ID.get(id).q })),
    INFRA_RADII, MIL_RADII, TTL_MS,
    kind: (id) => KIND_BY_ID.get(id) || null,
    kindRadius,
    infraRadius, militaryRadius,
    setInfraRadius: (km) => setRadius('infraRadiusKm', km),
    setMilitaryRadius: (km) => setRadius('militaryRadiusKm', km),
    savedLocation, countryCode,
    queries: { amenityQL, militaryQL, contextQL, wikidataSparql },
    fetchAmenities, fetchMilitary, fetchContext, fetchWikidata, fetchByo,
    amenityEntry: (from, R) => (from ? findCache('infra:amen:', from, { minRadius: R || 0 }) : null),
    militaryEntry,
    amenityList,
    militarySites(entry, from, R) {
      if (!entry || !from) return [];
      return entry.data.sites.map((s) => withGeo(s, from, entry.fetchedAt)).filter((s) => s.km <= R).sort((a, b) => a.km - b.km);
    },
    wikidataCached, byoCached, byoMilitaryEntries, withGeo,
    isFresh,
    nearest, military, facts, loadFacts,
    legalNote,
    attribution: { text: '© OpenStreetMap contributors (ODbL)', url: OSM_COPYRIGHT },
    renderMilitaryList: (el) => use('infra-ui').renderMilitaryList(el),
    renderInfraList: (el) => use('infra-ui').renderInfraList(el),
  };
});
