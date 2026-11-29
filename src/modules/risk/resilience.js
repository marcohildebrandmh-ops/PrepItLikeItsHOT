/*
  Resilience index: a transparent planning heuristic, not a prediction. Each sub-score is a weighted
  mean of factor scores (0..1, higher = more resilient). Factor scores come from piecewise-linear
  threshold curves (CURVES below, shown in the "how calculated" panel). Missing inputs are skipped and
  lower completeness; they are never guessed. Scenario weights only re-weight the overall index.
*/
P.define('resilience', (use) => {
  const SUBS = ['hazards', 'supply', 'water', 'food', 'heat', 'infra', 'evac', 'strategic', 'social'];
  const SCENARIOS = ['general', 'blackout', 'flood', 'nuclear', 'solar', 'supply', 'winter'];
  const BANDS = ['low', 'moderate', 'elevated', 'high'];
  const BAND_CUTS = { low: 0.75, moderate: 0.55, elevated: 0.35 };
  const BAND_STATUS = { low: 'ok', moderate: 'watch', elevated: 'warning', high: 'critical' };
  const MIN_COMPLETENESS = 0.2;
  const VERSION = 1;

  const WEIGHTS = {
    general: { hazards: 1, supply: 1, water: 1, food: 0.75, heat: 0.75, infra: 1, evac: 0.75, strategic: 0.5, social: 1.25 },
    blackout: { hazards: 0.5, supply: 1, water: 1.25, food: 0.75, heat: 1.5, infra: 1, evac: 0.5, strategic: 0.25, social: 1.25 },
    flood: { hazards: 2, supply: 0.75, water: 1, food: 0.5, heat: 0.5, infra: 1, evac: 1.5, strategic: 0.5, social: 1 },
    nuclear: { hazards: 0.25, supply: 0.75, water: 1, food: 0.5, heat: 0.5, infra: 0.75, evac: 1, strategic: 2, social: 1 },
    solar: { hazards: 0.25, supply: 1.25, water: 1.25, food: 0.75, heat: 1.25, infra: 1, evac: 0.5, strategic: 0.25, social: 1 },
    supply: { hazards: 0.25, supply: 2, water: 0.75, food: 1.5, heat: 0.75, infra: 0.5, evac: 0.25, strategic: 0.25, social: 1.25 },
    winter: { hazards: 0.5, supply: 1, water: 1, food: 0.75, heat: 2, infra: 1, evac: 0.75, strategic: 0.25, social: 1.25 },
  };

  const SOURCES = {
    elevation: { name: 'Open-Meteo Elevation (Copernicus DEM GLO-90)', url: 'https://open-meteo.com/en/docs/elevation-api' },
    glofas: { name: 'Open-Meteo Flood API (Copernicus GloFAS)', url: 'https://open-meteo.com/en/docs/flood-api' },
    usgs: { name: 'USGS Earthquake Catalog (FDSN event service)', url: 'https://earthquake.usgs.gov/fdsnws/event/1/' },
    osm: { name: 'OpenStreetMap contributors (via Overpass)', url: 'https://www.openstreetmap.org/copyright' },
    heating: { name: 'Your heating inventory', url: null },
    you: { name: 'Your own answers', url: null },
  };

  const PROVIDERS = {
    openmeteo: { id: 'openmeteo', provider: 'Open-Meteo', privacyUrl: 'https://open-meteo.com/en/terms' },
    usgs: { id: 'usgs', provider: 'U.S. Geological Survey (USGS)', privacyUrl: 'https://www.usgs.gov/policies-and-notices' },
  };

  // Piecewise-linear threshold curves: [input, score] pairs. Heuristics, documented in the UI.
  const CURVES = {
    elevation: [[0, 0.2], [5, 0.4], [15, 0.6], [40, 0.8], [100, 0.9]],
    floodRatio: [[1, 1], [1.5, 0.95], [3, 0.6], [6, 0.25], [10, 0.15]],
    riverSize: [[1, 1], [10, 0.85], [100, 0.65], [1000, 0.45], [5000, 0.35]],
    quakes: [[0, 1], [2, 0.85], [10, 0.65], [50, 0.45], [300, 0.2]],
    supermarketKm: [[1, 0.9], [3, 0.8], [10, 0.6], [30, 0.3]],
    fuelKm: [[2, 0.85], [8, 0.7], [20, 0.5], [50, 0.3]],
    farmShareSupply: [[0, 0.35], [0.1, 0.5], [0.3, 0.75], [0.5, 0.85]],
    builtShare: [[0, 0.8], [0.2, 0.75], [0.5, 0.55], [0.8, 0.4]],
    waterCount: [[0, 0.3], [1, 0.55], [3, 0.75], [8, 0.9]],
    waterKm: [[0.5, 0.9], [2, 0.75], [5, 0.55], [15, 0.3]],
    riverPresent: [[0, 0.35], [0.5, 0.5], [5, 0.7], [50, 0.85]],
    farmShareFood: [[0, 0.3], [0.1, 0.5], [0.3, 0.75], [0.5, 0.9]],
    forestShare: [[0, 0.35], [0.1, 0.55], [0.3, 0.8], [0.5, 0.85]],
    heatDays: [[0, 0.15], [3, 0.45], [7, 0.7], [14, 0.85], [30, 0.95]],
    heatIndependence: [[0, 0.1], [1, 1]],
    hospitalKm: [[3, 0.9], [10, 0.75], [25, 0.5], [60, 0.25]],
    pharmacyKm: [[1, 0.9], [5, 0.7], [15, 0.45], [30, 0.3]],
    fireKm: [[2, 0.9], [8, 0.7], [20, 0.45], [40, 0.3]],
    policeKm: [[3, 0.85], [10, 0.7], [25, 0.5], [50, 0.35]],
    roads5: [[0, 0.15], [3, 0.4], [10, 0.65], [30, 0.85], [80, 0.9]],
    city50Km: [[0, 0.55], [5, 0.65], [15, 0.8], [60, 0.8], [150, 0.55]],
    city250Km: [[0, 0.5], [10, 0.6], [30, 0.8], [120, 0.75], [300, 0.5]],
    nuclearKm: [[2, 0.15], [10, 0.35], [30, 0.6], [80, 0.85], [150, 0.95]],
    militaryKm: [[1, 0.3], [5, 0.5], [15, 0.75], [40, 0.92]],
    damKm: [[1, 0.5], [5, 0.75], [15, 0.92]],
    substationKm: [[0.3, 0.6], [1, 0.75], [3, 0.9]],
    chemicalKm: [[1, 0.4], [3, 0.6], [10, 0.9]],
    airportKm: [[2, 0.6], [8, 0.8], [20, 0.95]],
    portKm: [[2, 0.6], [8, 0.8], [20, 0.95]],
  };

  const SOCIAL_WEIGHTS = { cohesion: 0.5, isolation: 0.25, coordination: 0.15, securityMax: 0.1 };
  const SOCIAL_CAP = { below: 0.3, cap: 0.6 };

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const clamp01 = (n) => Math.min(1, Math.max(0, n));
  const r3 = (n) => (n == null ? null : Math.round(n * 1000) / 1000);
  const r2 = (n) => Math.round(n * 100) / 100;

  function curve(points, x) {
    if (x == null) return null;
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i += 1) {
      const [x1, y1] = points[i];
      if (x <= x1) {
        const [x0, y0] = points[i - 1];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
    }
    return points[points.length - 1][1];
  }

  function bandOf(x) {
    const v = num(x);
    if (v == null) return null;
    if (v >= BAND_CUTS.low) return 'low';
    if (v >= BAND_CUTS.moderate) return 'moderate';
    if (v >= BAND_CUTS.elevated) return 'elevated';
    return 'high';
  }

  function uncertainty(score, completeness) {
    if (score == null) return null;
    const half = 0.07 + 0.25 * (1 - clamp01(completeness));
    return [r3(clamp01(score - half)), r3(clamp01(score + half))];
  }

  // Distance helper: a number from nearestKm, or "none within R km" when the largest counted radius
  // is zero. Absence only counts when the data source actually reported a count.
  // kind may list aliases (e.g. 'fire' and 'fire_station'); the first one with data wins.
  function distance(facts, kind) {
    if (!facts) return null;
    const kinds = Array.isArray(kind) ? kind : [kind];
    for (const k of kinds) {
      const km = num(facts.nearestKm?.[k]);
      if (km != null) return { x: km, value: km, unit: 'km' };
    }
    for (const k of kinds) {
      const c = facts.counts?.[k];
      if (c && typeof c === 'object') {
        for (const [key, r] of [['r100', 100], ['r25', 25], ['r5', 5]]) {
          if (num(c[key]) === 0) return { x: r * 1.5, value: r, unit: 'km', beyond: true };
        }
      }
    }
    return null;
  }

  function shares(facts) {
    const lu = facts?.landuse;
    if (!lu || typeof lu !== 'object') return null;
    const vals = Object.values(lu).map(num).filter((v) => v != null && v >= 0);
    const total = vals.reduce((a, b) => a + b, 0);
    if (!total) return null;
    const s = (k) => (num(lu[k]) || 0) / total;
    // Wood polygons count as forest and meadows as farmland, so every polygon in the total is in a share.
    return { farmland: s('farmland') + s('meadow'), forest: s('forest') + s('wood'), built: s('residential') + s('industrial') + s('commercial') + s('retail') };
  }

  const shareVal = (v) => (v == null ? null : { x: v, value: r2(v), unit: 'landShare' });
  const plain = (v, unit) => (num(v) == null ? null : { x: v, value: v, unit });

  // Factor definitions: key, weight, curve, source, getter, tip (i18n tip id + link).
  const DEFS = {
    hazards: {
      factors: [
        { key: 'elevation', w: 0.2, curve: 'elevation', src: 'elevation', get: (r) => plain(r.elevation?.m, 'm'), tip: 'floodPlan' },
        { key: 'floodRatio', w: 0.25, curve: 'floodRatio', src: 'glofas', get: (r) => plain(r.flood?.ratio, 'ratio'), tip: 'floodWatch' },
        { key: 'riverSize', w: 0.25, curve: 'riverSize', src: 'glofas', get: (r) => plain(r.flood?.normal, 'm3s'), tip: 'floodPlan' },
        { key: 'quakes', w: 0.3, curve: 'quakes', src: 'usgs', get: (r) => plain(r.quakes?.count, 'count'), tip: 'quakeSecure' },
      ],
      tips: ['hazardKnow'],
    },
    supply: {
      factors: [
        { key: 'supermarketKm', w: 0.3, curve: 'supermarketKm', src: 'osm', get: (r) => distance(r.facts, 'supermarket'), tip: 'stockDays' },
        { key: 'fuelKm', w: 0.2, curve: 'fuelKm', src: 'osm', get: (r) => distance(r.facts, 'fuel'), tip: 'fuelReserve' },
        { key: 'farmShare', w: 0.25, curve: 'farmShareSupply', src: 'osm', get: (r) => shareVal(shares(r.facts)?.farmland), tip: 'stockDays' },
        { key: 'builtShare', w: 0.25, curve: 'builtShare', src: 'osm', get: (r) => shareVal(shares(r.facts)?.built), tip: 'stockDays' },
      ],
      tips: ['stockDays'],
    },
    water: {
      factors: [
        { key: 'waterCount', w: 0.45, curve: 'waterCount', src: 'osm', get: (r) => plain(num(r.facts?.counts?.water?.r5), 'count'), tip: 'waterStore' },
        { key: 'waterKm', w: 0.3, curve: 'waterKm', src: 'osm', get: (r) => distance(r.facts, 'water'), tip: 'waterTreat' },
        { key: 'riverPresent', w: 0.25, curve: 'riverPresent', src: 'glofas', get: (r) => plain(r.flood?.normal, 'm3s'), tip: 'waterTreat' },
      ],
      tips: ['waterStore'],
    },
    food: {
      factors: [
        { key: 'farmShare', w: 0.55, curve: 'farmShareFood', src: 'osm', get: (r) => shareVal(shares(r.facts)?.farmland), tip: 'foodStore' },
        { key: 'forestShare', w: 0.45, curve: 'forestShare', src: 'osm', get: (r) => shareVal(shares(r.facts)?.forest), tip: 'forageCaution' },
      ],
      tips: ['foodStore', 'forageCaution'],
    },
    heat: {
      factors: [
        { key: 'heatDays', w: 0.6, curve: 'heatDays', src: 'heating', get: (r, c) => plain(c.heatDays, 'days'), tip: 'heatBackup' },
        { key: 'heatIndependence', w: 0.4, curve: 'heatIndependence', src: 'you', get: (r, c) => plain(num(c.sliders.heatIndependence), 'index'), tip: 'heatRoom' },
      ],
      tips: ['heatBackup'],
    },
    infra: {
      factors: [
        { key: 'hospitalKm', w: 0.35, curve: 'hospitalKm', src: 'osm', get: (r) => distance(r.facts, 'hospital'), tip: 'firstAid' },
        { key: 'pharmacyKm', w: 0.2, curve: 'pharmacyKm', src: 'osm', get: (r) => distance(r.facts, 'pharmacy'), tip: 'meds' },
        { key: 'fireKm', w: 0.25, curve: 'fireKm', src: 'osm', get: (r) => distance(r.facts, ['fire', 'fire_station']), tip: 'fireSafety' },
        { key: 'policeKm', w: 0.2, curve: 'policeKm', src: 'osm', get: (r) => distance(r.facts, 'police'), tip: 'emergencyNumbers' },
      ],
      tips: ['firstAid'],
    },
    evac: {
      factors: [
        { key: 'roads5', w: 0.5, curve: 'roads5', src: 'osm', get: (r) => plain(num(r.facts?.roads?.r5), 'count'), tip: 'evacRoutes' },
        { key: 'city50Km', w: 0.25, curve: 'city50Km', src: 'osm', get: (r) => plain(num(r.facts?.places?.city50k?.km), 'km'), tip: 'meetingPoint' },
        { key: 'city250Km', w: 0.25, curve: 'city250Km', src: 'osm', get: (r) => plain(num(r.facts?.places?.city250k?.km), 'km'), tip: 'goBag' },
      ],
      tips: ['evacRoutes'],
    },
    strategic: {
      factors: [
        { key: 'nuclearKm', w: 0.3, curve: 'nuclearKm', src: 'osm', get: (r) => distance(r.facts, 'nuclear'), tip: 'radiologicalGuide' },
        { key: 'militaryKm', w: 0.25, curve: 'militaryKm', src: 'osm', get: (r) => distance(r.facts, 'military'), tip: 'knowWarnings' },
        { key: 'damKm', w: 0.15, curve: 'damKm', src: 'osm', get: (r) => distance(r.facts, 'dam'), tip: 'floodPlan' },
        { key: 'substationKm', w: 0.08, curve: 'substationKm', src: 'osm', get: (r) => distance(r.facts, 'substation'), tip: 'knowWarnings' },
        { key: 'chemicalKm', w: 0.12, curve: 'chemicalKm', src: 'osm', get: (r) => distance(r.facts, 'chemical'), tip: 'chemicalGuide' },
        { key: 'airportKm', w: 0.05, curve: 'airportKm', src: 'osm', get: (r) => distance(r.facts, 'airport'), tip: 'knowWarnings' },
        { key: 'portKm', w: 0.05, curve: 'portKm', src: 'osm', get: (r) => distance(r.facts, 'port'), tip: 'knowWarnings' },
      ],
      tips: ['knowWarnings'],
    },
  };

  const TIPS = {
    floodPlan: '#/guides/scenarios/flood',
    floodWatch: '#/news/alerts',
    quakeSecure: '#/guides/scenarios/earthquake',
    hazardKnow: '#/map/layers',
    stockDays: '#/inventory/overview',
    fuelReserve: '#/inventory/items',
    waterStore: '#/inventory/items',
    waterTreat: '#/guides/checklists',
    foodStore: '#/inventory/overview',
    forageCaution: null,
    heatBackup: '#/inventory/heating',
    heatRoom: '#/guides/scenarios/winter_outage',
    firstAid: '#/guides/checklists',
    meds: '#/inventory/items',
    fireSafety: '#/inventory/heating',
    emergencyNumbers: '#/plan/family',
    evacRoutes: '#/plan/family',
    meetingPoint: '#/plan/family',
    goBag: '#/guides/checklists',
    radiologicalGuide: '#/guides/scenarios/radiological',
    knowWarnings: '#/news/alerts',
    chemicalGuide: '#/guides/scenarios/chemical',
    meetNeighbors: '#/plan/family',
    checkIn: '#/plan/family',
    writePlan: '#/plan/family',
    lockUp: null,
  };

  const tip = (key) => ({ key, href: TIPS[key] ?? null });

  function effectOf(score) {
    if (score == null) return 'missing';
    if (score >= 0.7) return 'helps';
    if (score <= 0.45) return 'hurts';
    return 'neutral';
  }

  function finishSub(id, factors, completeness, score, defaultTips) {
    const s = completeness >= MIN_COMPLETENESS && score != null ? clamp01(score) : null;
    const weak = factors.filter((f) => f.tip && f.score != null && f.score < 0.6).sort((a, b) => a.score - b.score);
    const keys = [...new Set(weak.map((f) => f.tip))];
    if (!keys.length && bandOf(s) !== 'low') keys.push(...defaultTips);
    if (!factors.some((f) => f.score != null)) keys.push(...defaultTips);
    const srcIds = [...new Set(factors.filter((f) => f.score != null || f.weight === 0).map((f) => f.source))];
    return {
      id,
      band: bandOf(s),
      score: r3(s),
      factors: factors.map(({ tip: t, ...rest }) => rest),
      source: srcIds.map((k) => SOURCES[k]?.name).filter(Boolean).join('; '),
      sources: srcIds.map((k) => ({ id: k, ...SOURCES[k] })),
      completeness: r3(completeness),
      uncertainty: uncertainty(s, completeness),
      tips: [...new Set(keys)].slice(0, 3).map(tip),
    };
  }

  function evalSub(id, raw, ctx) {
    const def = DEFS[id];
    let total = 0;
    let avail = 0;
    let acc = 0;
    const factors = def.factors.map((f) => {
      total += f.w;
      const v = f.get(raw, ctx);
      if (!v) return { key: f.key, value: null, unit: null, score: null, effect: 'missing', weight: f.w, source: f.src, curve: f.curve, tip: f.tip };
      const s = curve(CURVES[f.curve], v.x);
      avail += f.w;
      acc += s * f.w;
      return { key: f.key, value: v.value, unit: v.unit, beyond: !!v.beyond, score: r3(s), effect: effectOf(s), weight: f.w, source: f.src, curve: f.curve, tip: f.tip };
    });
    return finishSub(id, factors, total ? avail / total : 0, avail ? acc / avail : null, def.tips);
  }

  function evalSocial(ctx) {
    const st = ctx.state || {};
    const sl = ctx.sliders;
    const com = st.community || {};
    const plan = st.plan || {};
    const sp = st.selfProtection || {};
    const cohesionSlider = num(sl.cohesion) ?? 0.5;
    const helpers = Math.max(0, num(sl.helpers) ?? 0);
    const know = clamp01((num(com.knowNeighbors) ?? 0) / 3);
    const cohesion = 0.35 * clamp01(cohesionSlider) + 0.25 * know + 0.15 * Math.min(1, helpers / 4)
      + 0.1 * (com.localGroups ? 1 : 0) + 0.05 * (com.volunteerFire ? 1 : 0) + 0.1 * (com.sharedResources ? 1 : 0);

    const remoteness = num(sl.remoteness);
    const isoParts = [[0.4, plan.checks?.neighborContact ? 1 : 0], [0.3, (plan.contacts || []).length ? 1 : 0]];
    if (remoteness != null) isoParts.push([0.3, 1 - 0.5 * clamp01(remoteness)]);
    const isoW = isoParts.reduce((a, [w]) => a + w, 0);
    const isolation = isoParts.reduce((a, [w, v]) => a + w * v, 0) / isoW;

    const coordParts = [plan.checks?.writtenPlan, (plan.meetingPoints || []).length > 0, plan.checks?.radioKnown, plan.checks?.practiced];
    const coordination = coordParts.filter(Boolean).length / coordParts.length;

    const secW = sp.enabled ? Math.min(SOCIAL_WEIGHTS.securityMax, Math.max(0, num(sp.weight) ?? 0.03)) : 0;
    const security = sp.enabled ? (sp.capable ? 1 : 0.4) : null;

    const wSum = SOCIAL_WEIGHTS.cohesion + SOCIAL_WEIGHTS.isolation + SOCIAL_WEIGHTS.coordination + secW;
    let score = (SOCIAL_WEIGHTS.cohesion * cohesion + SOCIAL_WEIGHTS.isolation * isolation
      + SOCIAL_WEIGHTS.coordination * coordination + (secW ? secW * security : 0)) / wSum;
    const capped = cohesion < SOCIAL_CAP.below && score > SOCIAL_CAP.cap;
    if (capped) score = SOCIAL_CAP.cap;

    const f = (key, value, unit, s, weight, t) => ({ key, value, unit, score: s == null ? null : r3(s), effect: s == null ? 'neutral' : effectOf(s), weight, source: 'you', tip: t });
    const factors = [
      f('cohesion', r2(cohesion), 'index', cohesion, SOCIAL_WEIGHTS.cohesion, 'meetNeighbors'),
      f('isolation', r2(isolation), 'index', isolation, SOCIAL_WEIGHTS.isolation, 'checkIn'),
      f('coordination', r2(coordination), 'index', coordination, SOCIAL_WEIGHTS.coordination, 'writePlan'),
      f('urbanRural', num(sl.urbanRural), 'index', null, 0, null),
    ];
    if (sp.enabled) factors.push(f('security', r2(security), 'index', security, r3(secW), 'lockUp'));
    const completeness = remoteness == null ? 0.9 : 1;
    const out = finishSub('social', factors, completeness, score, ['meetNeighbors']);
    out.capped = capped;
    return out;
  }

  function evaluate(raw, { scenario = 'general', sliders = {}, state = null, heatDays = null } = {}) {
    const sc = SCENARIOS.includes(scenario) ? scenario : 'general';
    const base = state?.resilience?.sliders || {};
    const ctx = { state, sliders: { ...base, ...sliders }, heatDays: num(heatDays) };
    const r = raw || {};
    const subs = SUBS.map((id) => (id === 'social' ? evalSocial(ctx) : evalSub(id, r, ctx)));
    const w = WEIGHTS[sc];
    let wAll = 0;
    let wKnown = 0;
    let acc = 0;
    let comp = 0;
    for (const s of subs) {
      wAll += w[s.id];
      comp += w[s.id] * s.completeness;
      if (s.score != null) {
        wKnown += w[s.id];
        acc += w[s.id] * s.score;
      }
    }
    const completeness = wAll ? comp / wAll : 0;
    const score = wKnown && completeness >= MIN_COMPLETENESS ? acc / wKnown : null;
    return {
      version: VERSION,
      lat: num(r.lat),
      lon: num(r.lon),
      scenario: sc,
      weights: { ...w },
      band: bandOf(score),
      score: r3(score),
      uncertainty: uncertainty(score, completeness),
      completeness: r3(completeness),
      subs,
      fetchedAt: r.fetchedAt || null,
      errors: Array.isArray(r.errors) ? r.errors : [],
    };
  }

  /* Network side */

  const round2 = (n) => Math.round(Number(n) * 100) / 100;
  const keyOf = (lat, lon) => `${round2(lat).toFixed(2)},${round2(lon).toFixed(2)}`;
  const rawKey = (lat, lon) => `resilience-raw:${keyOf(lat, lon)}`;
  const resultKey = (lat, lon, scenario) => `resilience:${keyOf(lat, lon)}:${scenario}`;

  async function fetchRetry(url, opts) {
    const net = use('net');
    let res = await net.fetchJSON(url, opts);
    if (!res.ok && !res.fromCache && res.error && ['timeout', 'cors'].includes(res.error.kind)) res = await net.fetchJSON(url, opts);
    return res;
  }

  function median(arr) {
    const a = arr.slice().sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  function parseFlood(data) {
    const d = data?.daily;
    if (!d || !Array.isArray(d.time)) return null;
    const today = new Date().toISOString().slice(0, 10);
    const past = [];
    let peak = null;
    d.time.forEach((t, i) => {
      const q = num(d.river_discharge?.[i]);
      const qMax = num(d.river_discharge_max?.[i]) ?? q;
      if (t < today) {
        if (q != null) past.push(q);
      } else if (qMax != null) {
        peak = peak == null ? qMax : Math.max(peak, qMax);
      }
    });
    const normal = median(past);
    if (normal == null && peak == null) return null;
    let ratio = null;
    if (normal != null && peak != null) ratio = normal > 0.05 ? peak / normal : (peak > 0.5 ? 10 : 1);
    return { normal: normal == null ? null : r2(normal), peak: peak == null ? null : r2(peak), ratio: ratio == null ? null : r2(ratio), pastDays: past.length };
  }

  function dataSentText() {
    return use('i18n').t('risk.consent.dataSent');
  }

  async function askConsent(which) {
    const p = PROVIDERS[which];
    return use('net').consent.ask(p.id, { provider: p.provider, dataSent: dataSentText(), privacyUrl: p.privacyUrl });
  }

  function consentState() {
    const net = use('net');
    return { openmeteo: net.consent.has('openmeteo'), usgs: net.consent.has('usgs') };
  }

  async function gather(lat, lon, { ask = true } = {}) {
    const la = round2(lat);
    const lo = round2(lon);
    const k = keyOf(lat, lon);
    const errors = [];
    const om = ask ? await askConsent('openmeteo') : use('net').consent.has('openmeteo');
    const us = ask ? await askConsent('usgs') : use('net').consent.has('usgs');
    if (!om) errors.push({ provider: 'openmeteo', kind: 'consent' });
    if (!us) errors.push({ provider: 'usgs', kind: 'consent' });

    const start = new Date();
    start.setUTCFullYear(start.getUTCFullYear() - 20);
    const jobs = {
      elevation: om ? fetchRetry(`https://api.open-meteo.com/v1/elevation?latitude=${la}&longitude=${lo}`, { cacheId: `risk-elev:${k}`, timeout: 15000 }) : null,
      flood: om ? fetchRetry(`https://flood-api.open-meteo.com/v1/flood?latitude=${la}&longitude=${lo}&daily=river_discharge,river_discharge_max&past_days=92&forecast_days=30`, { cacheId: `risk-flood:${k}`, timeout: 20000 }) : null,
      quakes: us ? fetchRetry(`https://earthquake.usgs.gov/fdsnws/event/1/count?format=geojson&latitude=${la}&longitude=${lo}&maxradiuskm=100&minmagnitude=4&starttime=${start.toISOString().slice(0, 10)}`, { cacheId: `risk-quakes:${k}`, timeout: 20000 }) : null,
    };
    const factsJob = (async () => {
      if (!P.has('infra')) return { facts: null, error: { provider: 'osm', kind: 'unavailable' } };
      try {
        const infra = use('infra');
        const facts = typeof infra.loadFacts === 'function' ? await infra.loadFacts(lat, lon) : await infra.facts(lat, lon);
        return facts && typeof facts === 'object' ? { facts } : { facts: null, error: { provider: 'osm', kind: 'nodata' } };
      } catch {
        return { facts: null, error: { provider: 'osm', kind: 'failed' } };
      }
    })();
    const [elev, flood, quakes, fx] = await Promise.all([jobs.elevation, jobs.flood, jobs.quakes, factsJob]);
    const note = (res, provider) => {
      if (res && !res.ok) errors.push({ provider, kind: res.error?.kind || 'failed', fromCache: !!res.fromCache });
    };
    note(elev, 'openmeteo');
    note(flood, 'glofas');
    note(quakes, 'usgs');
    if (fx.error) errors.push(fx.error);

    const elevM = num(elev?.data?.elevation?.[0]);
    const raw = {
      lat: la,
      lon: lo,
      fetchedAt: new Date().toISOString(),
      elevation: elevM == null ? null : { m: elevM, fetchedAt: elev.fetchedAt },
      flood: flood?.data ? parseFlood(flood.data) : null,
      quakes: num(quakes?.data?.count) == null ? null : { count: quakes.data.count, radiusKm: 100, minMag: 4, years: 20 },
      facts: fx.facts,
      errors,
    };
    await use('store').cache.set(rawKey(lat, lon), raw);
    return raw;
  }

  function heatDaysNow(state) {
    if (!P.has('heating')) return null;
    try {
      return num(use('heating').days(state)?.heatDays);
    } catch {
      return null;
    }
  }

  function cachedRaw(lat, lon) {
    return use('store').cache.get(rawKey(lat, lon))?.data || null;
  }

  async function compute(lat, lon, { scenario, sliders, network = false, ask = true } = {}) {
    const store = use('store');
    const state = store.get();
    const sc = SCENARIOS.includes(scenario) ? scenario : (state.resilience?.scenario || 'general');
    const raw = network ? await gather(lat, lon, { ask }) : (cachedRaw(lat, lon) || { lat: round2(lat), lon: round2(lon), fetchedAt: null, errors: [] });
    const result = evaluate(raw, { scenario: sc, sliders, state, heatDays: heatDaysNow(state) });
    result.lat = round2(lat);
    result.lon = round2(lon);
    await store.cache.set(resultKey(lat, lon, sc), result);
    return result;
  }

  // Synchronous: the last computed result for this place and scenario from the cache, or null.
  function cached(lat, lon, scenario) {
    if (num(Number(lat)) == null || num(Number(lon)) == null) return null;
    const sc = SCENARIOS.includes(scenario) ? scenario : (use('store').get().resilience?.scenario || 'general');
    return use('store').cache.get(resultKey(lat, lon, sc))?.data || null;
  }

  // Synchronous view of the saved location for other modules (engine, home): re-evaluates cached raw
  // data with the current state, never touches the network.
  function latest() {
    const state = use('store').get();
    const loc = state.location?.saved;
    if (!loc) return null;
    const raw = cachedRaw(loc.lat, loc.lon);
    if (!raw) return null;
    const out = evaluate(raw, { scenario: state.resilience?.scenario, state, heatDays: heatDaysNow(state) });
    out.lat = round2(loc.lat);
    out.lon = round2(loc.lon);
    return out;
  }

  return {
    compute, evaluate, gather, cached, cachedRaw, latest, bandOf, curve, consentState, askConsent,
    SUBS, SCENARIOS, BANDS, BAND_CUTS, BAND_STATUS, WEIGHTS, CURVES, DEFS, SOCIAL_WEIGHTS, SOCIAL_CAP, SOURCES, PROVIDERS,
    MIN_COMPLETENESS, keyOf,
  };
});
