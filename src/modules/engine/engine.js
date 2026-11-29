/*
  Prepper Engine: deterministic, rule-based, offline. Every figure it returns can be traced to
  the official dataset (src/data/official.json), the social research dataset (src/data/social.json)
  or a labelled assumption listed in ASSUME below.
*/
P.define('engine', (use) => {
  const VERSION = 1;
  const WEIGHTS = { water: 15, food: 15, heat: 10, medical: 10, power: 8, plan: 8, comms: 7, location: 7, community: 6, light: 5, docs: 5 };
  const SUB_ORDER = ['water', 'food', 'heat', 'power', 'light', 'comms', 'medical', 'docs', 'plan', 'community', 'location', 'selfProtection'];
  const SP = { defaultWeight: 0.03, maxWeight: 0.05 };
  const HISTORY_MAX = 90;
  const AGE_GROUPS = ['infant', 'child', 'teen', 'adult', 'senior'];
  const ACTIVITIES = ['low', 'moderate', 'high'];
  const HREF = {
    items: '#/inventory/items', heating: '#/inventory/heating', household: '#/plan/household',
    family: '#/plan/family', score: '#/plan/score', mapIndex: '#/map/index',
  };

  // Labelled assumptions (no official figure exists). Shown in the UI as "assumption".
  const ASSUME = {
    phoneWh: 15, // one smartphone charge: about 4,000 mAh x 3.85 V = 15.4 Wh (unit conversion)
    lightWh: 12, // one 3 W LED lamp for 4 hours in the evening
    radioWh: 4, // one 1 W radio for 4 hours
    lightDeviceDays: 3, // a battery light without a stated capacity: one set of batteries for 3 evenings
    galToL: 3.785, // US gallon to litres (unit conversion)
  };

  // Presence weights inside the presence-based sub-scores (sum to 1 per sub-score).
  const PRESENCE = {
    comms: [['radio_battery_or_crank', 0.45], ['spare_batteries', 0.2], ['contact_list_paper', 0.2], ['radio_known', 0.15]],
    medical: [['first_aid_kit', 0.4], ['prescription_meds', 0.3], ['hygiene', 0.3]],
    docs: [['documents_copies', 0.5], ['cash', 0.5]],
    plan: [['meeting_point', 0.25], ['out_of_area', 0.2], ['contacts', 0.15], ['written_plan', 0.25], ['practiced', 0.15]],
    community: [['know_neighbors', 0.5], ['check_in', 0.2], ['local_groups', 0.1], ['shared_resources', 0.1], ['volunteer_fire', 0.1]],
    heatKit: [['cooking_heat_source', 0.3], ['fuel_reserve', 0.2], ['blankets_sleeping_bags', 0.2], ['warm_clothing', 0.15], ['co_detector', 0.15]],
    heatSafety: [['blankets_sleeping_bags', 0.4], ['warm_clothing', 0.3], ['co_detector', 0.3]],
  };

  // Extra energy per day during pregnancy and lactation compared with prepregnancy needs.
  // Source: Dietary Guidelines for Americans 2020-2025, Appendix 2, Table A2-3 (page 141), intl1.
  // 1st trimester: +0 kcal, so it is not offered as a separate stage.
  const PREGNANCY = { none: 0, pregnant_t2: 340, pregnant_t3: 452, nursing_0_6: 330, nursing_7_12: 400 };
  const PREGNANCY_SOURCE = 'intl1';
  const EU_MEMBERS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];

  // Band of the location resilience index (risk band) mapped to a ratio. Higher risk = lower ratio.
  const BAND_RATIO = { low: 1, moderate: 0.7, elevated: 0.4, high: 0.15 };

  // Inventory matching: official kit ids -> inventory categories + name keywords (en, de, fr, es).
  // A kit id is present if an active item matches one of its categories and (when keywords are
  // given) one keyword, or if anyCategory is set and the item has that category.
  const KIT = {
    radio_battery_or_crank: { cats: ['comms', 'power', 'tools', 'light', 'batteries'], kw: ['radio', 'kurbel', 'crank', 'dynamo', 'manivelle', 'manivela', 'weltempfanger', 'transistor'] },
    spare_batteries: { anyCats: ['batteries'], cats: ['power', 'tools', 'light', 'comms'], kw: ['batter', 'akku', 'pile', 'pila'] },
    contact_list_paper: { cats: ['docs', 'comms'], kw: ['contact', 'kontakt', 'telefonliste', 'phone list', 'numero', 'contacto', 'adressbuch', 'notfallnummer'] },
    first_aid_kit: { cats: ['medical'], kw: ['first aid', 'first-aid', 'erste hilfe', 'erste-hilfe', 'verband', 'premiers secours', 'trousse', 'botiquin', 'primeros auxilios', 'pansement', 'bandage'] },
    prescription_meds: { cats: ['medical'], kw: ['medic', 'medik', 'prescription', 'rezept', 'arznei', 'tablet', 'pill', 'insulin', 'ordonnance', 'receta', 'farmaco', 'pastill'] },
    hygiene: { anyCats: ['hygiene'] },
    documents_copies: { cats: ['docs'], kw: ['cop', 'kopie', 'dokument', 'document', 'documento', 'passport', 'reisepass', 'ausweis', 'passeport', 'pasaporte', 'id card'] },
    cash: { anyCats: ['cash'] },
    cooking_heat_source: { cats: ['heating', 'fuel', 'tools'], kw: ['stove', 'kocher', 'rechaud', 'hornillo', 'cooker', 'camping', 'grill', 'herd', 'cocina', 'fondue', 'esbit'] },
    fuel_reserve: { anyCats: ['fuel'] },
    blankets_sleeping_bags: { cats: null, kw: ['blanket', 'decke', 'schlafsack', 'sleeping bag', 'couverture', 'sac de couchage', 'manta', 'saco de dormir', 'rettungsdecke'] },
    warm_clothing: { cats: null, kw: ['cloth', 'kleidung', 'jacke', 'jacket', 'vetement', 'ropa', 'abrigo', 'pullover', 'fleece', 'thermo', 'thermal', 'wool', 'wolle', 'laine', 'lana'] },
    co_detector: { cats: null, kw: ['co detector', 'co alarm', 'co-melder', 'co melder', 'co-warnmelder', 'kohlenmonoxid', 'carbon monoxide', 'monoxyde', 'monoxido', 'detecteur de co', 'detector de co'] },
    pet_food: { cats: ['pets_baby', 'food'], kw: ['dog', 'cat', 'pet', 'hund', 'katze', 'tierfutter', 'futter', 'chien', 'chat', 'croquette', 'perro', 'gato', 'mascota', 'pienso'] },
  };

  // Default inventory entries used by tips (and offered as prefill to the inventory module).
  const KIT_PREFILL = {
    radio_battery_or_crank: { category: 'comms', quantity: 1, unit: 'pcs' },
    spare_batteries: { category: 'batteries', quantity: 1, unit: 'pcs' },
    contact_list_paper: { category: 'docs', quantity: 1, unit: 'pcs' },
    first_aid_kit: { category: 'medical', quantity: 1, unit: 'pcs' },
    prescription_meds: { category: 'medical', quantity: 1, unit: 'pcs' },
    hygiene: { category: 'hygiene', quantity: 1, unit: 'pcs' },
    cooking_heat_source: { category: 'heating', quantity: 1, unit: 'pcs' },
    fuel_reserve: { category: 'fuel', quantity: 1, unit: 'pcs' },
    blankets_sleeping_bags: { category: 'tools', quantity: 1, unit: 'pcs' },
    warm_clothing: { category: 'tools', quantity: 1, unit: 'pcs' },
  };

  // English default names for injected tip items; each matches its own keyword list.
  const KIT_EN = {
    radio_battery_or_crank: 'Crank radio', spare_batteries: 'Spare batteries', contact_list_paper: 'Paper contact list',
    first_aid_kit: 'First aid kit', prescription_meds: 'Prescription medication', hygiene: 'Hygiene supplies',
    cooking_heat_source: 'Camping stove', fuel_reserve: 'Fuel reserve', blankets_sleeping_bags: 'Sleeping bag',
    warm_clothing: 'Warm clothing',
  };

  const has = (name) => typeof P !== 'undefined' && P.has(name);
  const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
  const r1 = (n) => Math.round(n * 10) / 10;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function todayISO(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function addDays(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    return todayISO(new Date(y, m - 1, d + n));
  }

  function median(values) {
    const v = values.filter((x) => typeof x === 'number').sort((a, b) => a - b);
    if (!v.length) return null;
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }

  function status(ratio) {
    if (ratio == null) return 'unknown';
    if (ratio >= 0.9) return 'ok';
    if (ratio >= 0.6) return 'watch';
    if (ratio >= 0.3) return 'warning';
    return 'critical';
  }

  /* ---------- data ---------- */

  function official() {
    try {
      return use('data').get('official') || {};
    } catch {
      return {};
    }
  }

  let sourceMap = null;
  function sources() {
    if (!sourceMap) {
      sourceMap = {};
      for (const c of Object.values(official().countries || {})) Object.assign(sourceMap, c.sources || {});
    }
    return sourceMap;
  }

  function source(id) {
    const s = id && sources()[id];
    return s ? { id, title: s.title, url: s.url, retrieved: s.retrieved } : null;
  }

  function sourceList(ids) {
    const seen = new Set();
    const out = [];
    for (const id of ids.flat()) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const s = source(id);
      if (s) out.push(s);
    }
    return out;
  }

  /* ---------- country ---------- */

  function country(state) {
    const off = official();
    const all = off.countries || {};
    const fb = off.fallbackCountry || 'EU';
    const requested = state?.settings?.country || null;
    const matched = !!(requested && all[requested] && all[requested].days);
    const code = matched ? requested : fb;
    const c = all[code] || {};
    const eu = all[fb] || {};
    const national = Object.entries(all).filter(([k, v]) => k !== fb && v && v.days);

    function field(name) {
      const own = c[name] || null;
      const mins = national.map(([, v]) => num(v[name]?.min) ?? num(v[name]?.value)).filter((x) => x != null);
      const maxs = national.map(([, v]) => num(v[name]?.max) ?? num(v[name]?.value)).filter((x) => x != null);
      const range = { min: mins.length ? Math.min(...mins) : null, max: maxs.length ? Math.max(...maxs) : null, countries: national.length };
      const base = { range, ownSource: own?.source || null, ownNote: own?.note || null, min: num(own?.min), max: num(own?.max) };
      if (num(own?.value) != null) {
        return { ...base, value: num(own.value), from: 'country', derived: false, source: own.source || null, note: own.note || null };
      }
      const fromEu = eu[name];
      if (code !== fb && num(fromEu?.value) != null) {
        return { ...base, value: num(fromEu.value), from: 'eu', derived: true, source: fromEu.source || null, note: fromEu.note || null };
      }
      const values = national.map(([, v]) => num(v[name]?.value)).filter((x) => x != null);
      return { ...base, value: median(values), from: 'median', derived: true, source: null, note: null, medianOf: values.length };
    }

    return {
      code,
      requested,
      matched,
      fallback: !matched,
      unknownCountry: !!requested && !matched,
      name: c.name || null,
      authority: c.authority || null,
      days: field('days'),
      waterLPerPersonDay: field('waterLPerPersonDay'),
      kit: Array.isArray(c.kit) ? c.kit : (off.kitIds || []),
      emergency: c.emergencyNumbers || null,
    };
  }

  /* ---------- needs ---------- */

  function members(state) {
    return Array.isArray(state?.household?.members) ? state.household.members : [];
  }

  // Stage of pregnancy or lactation; the old boolean pregnantOrNursing reads as the 2nd trimester.
  function pregnancyOf(m) {
    if (!m || !['teen', 'adult'].includes(AGE_GROUPS.includes(m.ageGroup) ? m.ageGroup : 'adult')) return 'none';
    if (typeof m.pregnancy === 'string' && m.pregnancy in PREGNANCY) return m.pregnancy;
    return m.pregnantOrNursing ? 'pregnant_t2' : 'none';
  }

  function needs(state) {
    const c = country(state);
    const energy = official().energyReference || {};
    const table = energy.kcal || {};
    const real = members(state);
    const assumedHousehold = real.length === 0;
    const list = assumedHousehold ? [{ id: null, ageGroup: 'adult', activity: 'moderate', pregnancy: 'none' }] : real;
    const waterPP = c.waterLPerPersonDay.value;
    const perMember = list.map((m) => {
      const ageGroup = AGE_GROUPS.includes(m.ageGroup) ? m.ageGroup : 'adult';
      const activity = ACTIVITIES.includes(m.activity) ? m.activity : 'moderate';
      const row = table[ageGroup] || table.adult || {};
      const baseKcal = num(row[activity]) ?? num(row.moderate) ?? 0;
      const pregnancy = pregnancyOf(m);
      const extraKcal = PREGNANCY[pregnancy];
      return { id: m.id ?? null, ageGroup, activity, kcal: baseKcal + extraKcal, baseKcal, extraKcal, pregnancy, waterL: waterPP ?? 0, pregnantOrNursing: pregnancy !== 'none' };
    });
    const pets = Array.isArray(state?.household?.pets) ? state.household.pets : [];
    const perPet = pets.map((p) => {
      const count = Math.max(0, num(p.count) ?? 1);
      const per = num(p.waterLPerDay);
      return { id: p.id ?? null, kind: p.kind || 'other', count, waterLPerAnimal: per, waterL: per != null && per >= 0 ? per * count : null };
    });
    const petWaterL = perPet.reduce((s, p) => s + (p.waterL || 0), 0);
    const humanWater = perMember.reduce((s, m) => s + m.waterL, 0);
    const kcalPerDay = perMember.reduce((s, m) => s + m.kcal, 0);
    const assumptions = [];
    if (assumedHousehold) assumptions.push({ key: 'engine.assumptions.noMembers' });
    const pregnant = perMember.filter((m) => m.extraKcal > 0);
    if (pregnant.length) {
      assumptions.push({ key: 'engine.assumptions.pregnancy', params: { count: pregnant.length, kcal: pregnant.reduce((s, m) => s + m.extraKcal, 0) }, source: PREGNANCY_SOURCE });
      assumptions.push({ key: 'engine.assumptions.nursingWater', source: 'us2' });
    }
    if (perMember.some((m) => m.ageGroup === 'infant')) assumptions.push({ key: 'engine.assumptions.infant', source: energy.source || 'intl1' });
    if (perPet.some((p) => p.waterL == null)) assumptions.push({ key: 'engine.assumptions.petWater', params: { count: perPet.filter((p) => p.waterL == null).length } });
    assumptions.push({ key: 'engine.assumptions.waterSame' });
    return {
      persons: real.length,
      calcPersons: perMember.length,
      assumedHousehold,
      kcalPerDay,
      waterLPerDay: humanWater + petWaterL,
      humanWaterLPerDay: humanWater,
      waterLPerPersonDay: waterPP,
      perMember,
      petWaterL,
      perPet,
      petsUncounted: perPet.filter((p) => p.waterL == null).length,
      pregnancyKcal: pregnant.reduce((s, m) => s + m.extraKcal, 0),
      sources: [energy.source || 'intl1', c.waterLPerPersonDay.source].filter(Boolean),
      assumptions,
    };
  }

  /* ---------- inventory helpers ---------- */

  function activeItems(state, today) {
    const items = Array.isArray(state?.inventory?.items) ? state.inventory.items : [];
    const active = [];
    const expired = [];
    for (const it of items) {
      if (!it || !(num(it.quantity) > 0)) continue;
      if (it.expiry && typeof it.expiry === 'string' && it.expiry < today) expired.push(it);
      else active.push(it);
    }
    return { active, expired, all: items };
  }

  function itemMatches(it, def) {
    if (!def) return false;
    if (def.anyCats && def.anyCats.includes(it.category)) return true;
    if (!def.kw) return false;
    if (def.cats && !def.cats.includes(it.category)) return false;
    const name = norm(`${it.name || ''} ${it.notes || ''}`);
    return def.kw.some((k) => name.includes(k));
  }

  function kitPresent(id, items) {
    return items.some((it) => itemMatches(it, KIT[id]));
  }

  function waterLiters(it) {
    const q = num(it.quantity) || 0;
    const per = num(it.litersPerUnit);
    if (per != null && per > 0) return q * per;
    const u = norm(it.unit).replace(/\s+/g, '');
    if (['l', 'liter', 'litre', 'liters', 'litres', 'ltr'].includes(u)) return q;
    if (u === 'ml') return q / 1000;
    if (u === 'cl') return q / 100;
    if (['gal', 'gallon', 'gallons'].includes(u)) return q * ASSUME.galToL;
    return null;
  }

  function adultsLike(state) {
    const list = members(state);
    if (!list.length) return 1;
    return Math.max(1, list.filter((m) => ['teen', 'adult', 'senior'].includes(m.ageGroup)).length);
  }

  /* ---------- coverage ---------- */

  function heatingDays(state) {
    const override = state?.__engine?.heat;
    if (override) return { heatDays: override.heatDays, cookDays: override.cookDays, assumptions: [], warnings: [], recorded: true };
    if (!has('heating')) return { heatDays: null, cookDays: null, assumptions: [], warnings: [], recorded: false };
    try {
      const r = P.use('heating').days(state) || {};
      return {
        heatDays: num(r.heatDays), cookDays: num(r.cookDays),
        assumptions: Array.isArray(r.assumptions) ? r.assumptions : [], warnings: Array.isArray(r.warnings) ? r.warnings : [],
        recorded: num(r.heatDays) != null || num(r.cookDays) != null,
      };
    } catch {
      return { heatDays: null, cookDays: null, assumptions: [], warnings: [], recorded: false };
    }
  }

  function coverage(state, ctx) {
    const today = ctx?.today || todayISO();
    const n = needs(state);
    const c = country(state);
    const { active, expired } = activeItems(state, today);
    let waterL = 0;
    let kcal = 0;
    let wh = 0;
    let lightWh = 0;
    let lightDevices = 0;
    let uncountedWater = 0;
    let uncountedPower = 0;
    let petFoodItems = 0;
    for (const it of active) {
      const q = num(it.quantity) || 0;
      if (it.category === 'water') {
        const l = waterLiters(it);
        if (l == null) uncountedWater += 1;
        else waterL += l;
      }
      const k = num(it.kcalPerUnit);
      if (k != null && k > 0) {
        if (itemMatches(it, KIT.pet_food)) petFoodItems += 1;
        else kcal += q * k;
      }
      const w = num(it.whPerUnit);
      if (it.category === 'power' || it.category === 'batteries') {
        if (w != null && w > 0) wh += q * w;
        else if (it.category === 'power') uncountedPower += 1;
      } else if (it.category === 'light') {
        if (w != null && w > 0) lightWh += q * w;
        else lightDevices += q;
      }
    }
    const phones = adultsLike(state);
    const powerNeed = phones * ASSUME.phoneWh + ASSUME.lightWh + ASSUME.radioWh;
    const heat = heatingDays(state);
    const div = (a, b) => (b > 0 ? a / b : null);
    const assumptions = [
      ...n.assumptions,
      { key: 'engine.assumptions.power', params: { phones, phoneWh: ASSUME.phoneWh, lightWh: ASSUME.lightWh, radioWh: ASSUME.radioWh, total: powerNeed }, label: 'assumption' },
      { key: 'engine.assumptions.light', params: { lightWh: ASSUME.lightWh, deviceDays: ASSUME.lightDeviceDays }, label: 'assumption' },
    ];
    if (expired.length) assumptions.push({ key: 'engine.assumptions.expired', params: { count: expired.length } });
    if (uncountedWater) assumptions.push({ key: 'engine.assumptions.uncountedWater', params: { count: uncountedWater } });
    if (uncountedPower) assumptions.push({ key: 'engine.assumptions.uncountedPower', params: { count: uncountedPower } });
    if (petFoodItems) assumptions.push({ key: 'engine.assumptions.petFood', params: { count: petFoodItems } });
    if (!heat.recorded) assumptions.push({ key: 'engine.assumptions.heatNotRecorded' });
    return {
      waterDays: div(waterL, n.waterLPerDay),
      foodDays: div(kcal, n.kcalPerDay),
      powerDays: div(wh, powerNeed),
      lightDays: lightWh / ASSUME.lightWh + lightDevices * ASSUME.lightDeviceDays,
      heatDays: heat.heatDays,
      cookDays: heat.cookDays,
      heatRecorded: heat.recorded,
      recommendedDays: c.days.value,
      totals: { waterL, kcal, wh, lightWh, lightDevices, powerWhPerDay: powerNeed, phones, expiredItems: expired.length, uncountedWater, uncountedPower, petFoodItems, activeItems: active.length },
      needs: { kcalPerDay: n.kcalPerDay, waterLPerDay: n.waterLPerDay },
      heatWarnings: heat.warnings,
      assumptions: [...assumptions, ...heat.assumptions.map((a) => (typeof a === 'string' ? { text: a } : a))],
    };
  }

  /* ---------- presence checks ---------- */

  function presence(state, items) {
    const plan = state?.plan || {};
    const checks = plan.checks || {};
    const contacts = Array.isArray(plan.contacts) ? plan.contacts : [];
    const points = Array.isArray(plan.meetingPoints) ? plan.meetingPoints : [];
    const heating = state?.heating || {};
    const community = state?.community || {};
    const filled = (p) => !!(String(p?.label || '').trim() || String(p?.address || '').trim());
    return {
      radio_battery_or_crank: kitPresent('radio_battery_or_crank', items),
      spare_batteries: kitPresent('spare_batteries', items),
      contact_list_paper: kitPresent('contact_list_paper', items),
      radio_known: !!checks.radioKnown,
      first_aid_kit: kitPresent('first_aid_kit', items),
      prescription_meds: kitPresent('prescription_meds', items),
      hygiene: kitPresent('hygiene', items),
      documents_copies: !!checks.documentsCopied || kitPresent('documents_copies', items),
      cash: !!checks.cashReserve || kitPresent('cash', items),
      meeting_point: points.some(filled),
      out_of_area: contacts.some((x) => x && x.outOfArea && String(x.phone || x.name || '').trim()) || points.some((p) => p && p.kind === 'out-of-area' && filled(p)),
      contacts: contacts.some((x) => x && String(x.phone || '').trim()),
      written_plan: !!checks.writtenPlan,
      practiced: !!checks.practiced,
      know_neighbors: Math.max(0, Math.min(3, num(community.knowNeighbors) || 0)) / 3,
      check_in: !!checks.neighborContact,
      local_groups: !!community.localGroups,
      shared_resources: !!community.sharedResources,
      volunteer_fire: !!community.volunteerFire,
      cooking_heat_source: kitPresent('cooking_heat_source', items) || (Array.isArray(heating.appliances) && heating.appliances.length > 0),
      fuel_reserve: kitPresent('fuel_reserve', items) || (Array.isArray(heating.fuels) && heating.fuels.some((f) => num(f?.amount) > 0)),
      blankets_sleeping_bags: kitPresent('blankets_sleeping_bags', items),
      warm_clothing: kitPresent('warm_clothing', items),
      co_detector: !!heating.coDetector || kitPresent('co_detector', items),
    };
  }

  function presenceRatio(list, pres) {
    return list.reduce((s, [id, w]) => {
      const v = pres[id];
      return s + w * (typeof v === 'number' ? v : v ? 1 : 0);
    }, 0);
  }

  /* ---------- formula and source helpers ---------- */

  function waterNeedFormula(c, n) {
    const w = c.waterLPerPersonDay;
    const params = { perPersonL: n.waterLPerPersonDay, petsL: n.petWaterL };
    if (w.from === 'country') return { key: 'engine.formula.waterNeed', params };
    if (w.from === 'eu') return { key: 'engine.formula.waterNeedEu', params };
    if (c.code === (official().fallbackCountry || 'EU')) return { key: 'engine.formula.waterNeedEuMedian', params: { ...params, n: w.medianOf } };
    return { key: 'engine.formula.waterNeedDerived', params: { ...params, n: w.medianOf } };
  }

  // Findings whose citation titles name weapon types: show authors and year only.
  const CITATION_ONLY = ['self-protection-weak'];

  // Citations from social.json, shaped like official sources ({ title, url }) for "how calculated" lists.
  function researchCitations(ids) {
    let social = {};
    try {
      social = use('data').get('social') || {};
    } catch {
      social = {};
    }
    const out = [];
    for (const f of social.findings || []) {
      if (!ids.includes(f.id)) continue;
      for (const cit of f.citations || []) {
        if (!cit?.url || out.some((x) => x.url === cit.url)) continue;
        const author = String(cit.authors || '').split(/[;,]/)[0].trim();
        const title = CITATION_ONLY.includes(f.id) ? null : cit.title;
        out.push({ id: cit.doi || cit.url, title: [author, cit.year, title].filter(Boolean).join(' · '), url: cit.url });
      }
    }
    return out;
  }

  function locationCitations() {
    if (!has('resilience')) return [];
    try {
      const r = P.use('resilience');
      const raw = r.SOURCES || {};
      const list = Array.isArray(raw) ? raw : Object.entries(raw).map(([id, v]) => ({ id, ...v }));
      return list.filter((x) => x && x.url).map((x) => ({ id: x.id || x.url, title: x.title || x.name || x.url, url: x.url }));
    } catch {
      return [];
    }
  }

  /* ---------- scoring core (no tips) ---------- */

  function spSettings(state) {
    const sp = state?.selfProtection || {};
    const w = num(sp.weight);
    return {
      enabled: !!sp.enabled,
      capable: !!sp.capable,
      members: Math.max(0, Math.floor(num(sp.members) || 0)),
      weight: Math.max(0, Math.min(SP.maxWeight, w == null ? SP.defaultWeight : w)),
    };
  }

  function core(state, ctx) {
    const today = ctx?.today || todayISO();
    const c = country(state);
    const n = needs(state);
    const cov = coverage(state, { ...ctx, today });
    const rec = cov.recommendedDays || 3;
    const { active } = activeItems(state, today);
    const pres = presence(state, active);
    const subs = [];
    const ratioOf = (days) => (days == null ? 0 : Math.min(1, days / rec));

    function add(id, ratio, extra) {
      subs.push({
        id, labelKey: `engine.subs.${id}.label`, weight: WEIGHTS[id] ?? 0, ratio, included: true,
        factors: [], formula: [], sources: [], ...extra,
      });
    }

    const countrySrc = c.days.source;
    add('water', ratioOf(cov.waterDays), {
      days: cov.waterDays,
      factors: [['engine.factors.stored', cov.totals.waterL, 'l'], ['engine.factors.needPerDay', n.waterLPerDay, 'l'], ['engine.factors.days', cov.waterDays, 'days'], ['engine.factors.recommended', rec, 'days']],
      formula: [{ key: 'engine.formula.waterDays' }, waterNeedFormula(c, n), { key: 'engine.formula.coverageRatio' }],
      sources: [c.waterLPerPersonDay.source, countrySrc],
    });
    add('food', ratioOf(cov.foodDays), {
      days: cov.foodDays,
      factors: [['engine.factors.storedKcal', cov.totals.kcal, 'kcal'], ['engine.factors.kcalPerDay', n.kcalPerDay, 'kcal'], ['engine.factors.days', cov.foodDays, 'days'], ['engine.factors.recommended', rec, 'days']],
      formula: [{ key: 'engine.formula.foodDays' }, { key: 'engine.formula.kcalNeed' }, n.pregnancyKcal ? { key: 'engine.formula.pregnancy', params: { kcal: n.pregnancyKcal } } : null, { key: 'engine.formula.coverageRatio' }].filter(Boolean),
      sources: [n.sources[0], n.pregnancyKcal ? PREGNANCY_SOURCE : null, countrySrc],
    });

    let heatRatio;
    const heatFactors = [];
    const heatFormula = [];
    if (cov.heatRecorded) {
      const parts = [cov.heatDays, cov.cookDays].filter((d) => d != null).map(ratioOf);
      const dayRatio = parts.reduce((s, x) => s + x, 0) / parts.length;
      const kit = presenceRatio(PRESENCE.heatSafety, pres);
      heatRatio = 0.7 * dayRatio + 0.3 * kit;
      heatFactors.push(['engine.factors.heatDays', cov.heatDays, 'days'], ['engine.factors.cookDays', cov.cookDays, 'days']);
      PRESENCE.heatSafety.forEach(([id]) => heatFactors.push([`engine.kit.${id}`, !!pres[id], 'bool']));
      heatFormula.push({ key: 'engine.formula.heatRecorded' }, { key: 'engine.formula.presence' });
    } else {
      heatRatio = presenceRatio(PRESENCE.heatKit, pres);
      heatFactors.push(['engine.factors.heatDays', null, 'notRecorded']);
      PRESENCE.heatKit.forEach(([id]) => heatFactors.push([`engine.kit.${id}`, !!pres[id], 'bool']));
      heatFormula.push({ key: 'engine.formula.heatPresence' }, { key: 'engine.formula.presence' });
    }
    add('heat', heatRatio, { days: cov.heatRecorded ? cov.heatDays : null, factors: heatFactors, formula: heatFormula, sources: ['de2', 'intl4'], weights: cov.heatRecorded ? PRESENCE.heatSafety : PRESENCE.heatKit });

    add('power', ratioOf(cov.powerDays), {
      days: cov.powerDays,
      factors: [['engine.factors.storedWh', cov.totals.wh, 'wh'], ['engine.factors.whPerDay', cov.totals.powerWhPerDay, 'wh'], ['engine.factors.days', cov.powerDays, 'days'], ['engine.factors.uncounted', cov.totals.uncountedPower, 'count']],
      formula: [{ key: 'engine.formula.powerDays' }, { key: 'engine.formula.powerNeed', params: { phones: cov.totals.phones, phoneWh: ASSUME.phoneWh, lightWh: ASSUME.lightWh, radioWh: ASSUME.radioWh } }, { key: 'engine.formula.coverageRatio' }],
      sources: [], assumption: true,
    });
    add('light', ratioOf(cov.lightDays), {
      days: cov.lightDays,
      factors: [['engine.factors.lightDevices', cov.totals.lightDevices, 'count'], ['engine.factors.lightWh', cov.totals.lightWh, 'wh'], ['engine.factors.days', cov.lightDays, 'days']],
      formula: [{ key: 'engine.formula.lightDays', params: { lightWh: ASSUME.lightWh, deviceDays: ASSUME.lightDeviceDays } }, { key: 'engine.formula.coverageRatio' }],
      sources: ['us4'], assumption: true,
    });

    for (const id of ['comms', 'medical', 'docs', 'plan', 'community']) {
      const list = PRESENCE[id];
      add(id, presenceRatio(list, pres), {
        factors: list.map(([k, w]) => [`engine.presence.${k}`, pres[k], typeof pres[k] === 'number' ? 'fraction' : 'bool', w]),
        formula: [{ key: 'engine.formula.presence' }, { key: `engine.formula.${id}` }],
        weights: list,
        sources: { comms: ['de2', 'gb3'], medical: ['de1', 'se6'], docs: ['gb3', 'eu1'], plan: ['us1', 'ca2'], community: [] }[id],
        citations: id === 'community' ? researchCitations(['prosocial-emergence', 'social-capital-recovery', 'isolation-mortality']) : [],
        research: id === 'community' ? ['prosocial-emergence', 'social-capital-recovery', 'isolation-mortality'] : null,
      });
    }

    const res = ctx?.resilience;
    const band = res && BAND_RATIO[res.band] != null ? res.band : null;
    add('location', band ? BAND_RATIO[band] : null, {
      included: !!band,
      band,
      factors: [['engine.factors.band', band, 'band'], ['engine.factors.completeness', res && num(res.completeness) != null ? res.completeness : null, 'fraction']],
      formula: [{ key: 'engine.formula.location' }],
      citations: locationCitations(),
    });

    const sp = spSettings(state);
    const adults = adultsLike(state);
    const spRatio = sp.capable ? 0.5 + 0.5 * Math.min(1, sp.members / adults) : 0;
    add('selfProtection', sp.enabled ? spRatio : null, {
      included: sp.enabled,
      weight: 0,
      factors: [['engine.factors.spCapable', sp.capable, 'bool'], ['engine.factors.spMembers', sp.members, 'count']],
      formula: [{ key: 'engine.formula.selfProtection' }, { key: 'engine.formula.spWeight', params: { pct: r1(sp.weight * 100) } }],
      research: ['self-protection-weak'],
      citations: researchCitations(['self-protection-weak']),
    });

    const regular = subs.filter((s) => s.id !== 'selfProtection' && s.included);
    const wSum = regular.reduce((s, x) => s + x.weight, 0);
    const spShare = sp.enabled ? sp.weight : 0;
    for (const s of subs) {
      if (s.id === 'selfProtection') s.share = spShare;
      else s.share = s.included && wSum > 0 ? ((1 - spShare) * s.weight) / wSum : 0;
      s.score = s.ratio == null ? null : Math.round(s.ratio * 100);
      s.status = s.included ? status(s.ratio) : 'unknown';
      s.points = s.included && s.ratio != null ? s.share * s.ratio * 100 : 0;
      s.maxPoints = s.share * 100;
      s.sources = [...sourceList(s.sources || []), ...(s.citations || [])];
    }
    const exact = subs.reduce((sum, s) => sum + s.points, 0);
    subs.sort((a, b) => SUB_ORDER.indexOf(a.id) - SUB_ORDER.indexOf(b.id));
    return {
      exact, total: Math.round(exact), subs, coverage: cov, needs: n, country: c, presence: pres, recommendedDays: rec,
      weightSum: wSum, spShare, excluded: subs.filter((s) => !s.included).map((s) => s.id), today,
    };
  }

  /* ---------- tips ---------- */

  function pushItem(draft, item) {
    if (!draft.inventory) draft.inventory = { items: [] };
    if (!Array.isArray(draft.inventory.items)) draft.inventory.items = [];
    draft.inventory.items.push({ id: `engine-tip-${draft.inventory.items.length}`, quantity: 1, unit: 'pcs', ...item });
  }

  function kitTip(sub, id, nameEn) {
    return {
      id: `kit-${id}`, sub, key: 'engine.tips.addKit', params: { itemKey: `engine.kit.${id}` }, href: HREF.items,
      prefill: { ...KIT_PREFILL[id], nameKey: `engine.kit.${id}` },
      apply: (d) => pushItem(d, { ...KIT_PREFILL[id], name: nameEn }),
    };
  }

  function setCheck(key) {
    return (d) => {
      d.plan = d.plan || {};
      d.plan.checks = { ...(d.plan.checks || {}), [key]: true };
    };
  }

  function setCommunity(key, value) {
    return (d) => {
      d.community = { ...(d.community || {}), [key]: value };
    };
  }

  function candidates(state, base) {
    const out = [];
    const cov = base.coverage;
    const n = base.needs;
    const rec = base.recommendedDays;
    const p = base.presence;
    const byId = Object.fromEntries(base.subs.map((s) => [s.id, s]));

    const waterGap = n.waterLPerDay * rec - cov.totals.waterL;
    if (waterGap > 0.05) {
      const liters = Math.ceil(waterGap);
      out.push({
        id: 'water-gap', sub: 'water', key: 'engine.tips.water', params: { liters, days: rec }, href: `${HREF.items}/water`,
        prefill: { category: 'water', quantity: liters, unit: 'l', nameKey: 'engine.kit.water' },
        apply: (d) => pushItem(d, { category: 'water', name: 'Water', quantity: liters, unit: 'l' }),
      });
    }
    const kcalGap = n.kcalPerDay * rec - cov.totals.kcal;
    if (kcalGap > 1) {
      const kcal = Math.ceil(kcalGap / 100) * 100;
      out.push({
        id: 'food-gap', sub: 'food', key: 'engine.tips.food', params: { kcal, days: r1(kcal / n.kcalPerDay) }, href: `${HREF.items}/food`,
        prefill: { category: 'food', quantity: 1, unit: 'pcs', kcalPerUnit: kcal, nameKey: 'engine.kit.food_nonperishable' },
        apply: (d) => pushItem(d, { category: 'food', name: 'Long-life food', quantity: 1, unit: 'pcs', kcalPerUnit: kcal }),
      });
    }
    const whGap = cov.totals.powerWhPerDay * rec - cov.totals.wh;
    if (whGap > 1) {
      const wh = Math.ceil(whGap / 10) * 10;
      out.push({
        id: 'power-gap', sub: 'power', key: 'engine.tips.power', params: { wh, days: rec }, href: `${HREF.items}/power`,
        prefill: { category: 'power', quantity: 1, unit: 'pcs', whPerUnit: wh, nameKey: 'engine.kit.power_bank' },
        apply: (d) => pushItem(d, { category: 'power', name: 'Power bank', quantity: 1, unit: 'pcs', whPerUnit: wh }),
      });
    }
    if (cov.totals.uncountedPower) {
      out.push({ id: 'power-wh', sub: 'power', key: 'engine.tips.powerWh', params: { count: cov.totals.uncountedPower }, href: HREF.items, data: true });
    }
    const lightGapDays = rec - cov.lightDays;
    if (lightGapDays > 0.05) {
      const count = Math.ceil(lightGapDays / ASSUME.lightDeviceDays);
      out.push({
        id: 'light-gap', sub: 'light', key: 'engine.tips.light', params: { count }, href: HREF.items,
        prefill: { category: 'light', quantity: count, unit: 'pcs', nameKey: 'engine.kit.flashlight' },
        apply: (d) => pushItem(d, { category: 'light', name: 'Flashlight', quantity: count, unit: 'pcs' }),
      });
    }
    if (cov.totals.uncountedWater) {
      out.push({ id: 'water-units', sub: 'water', key: 'engine.tips.waterUnits', params: { count: cov.totals.uncountedWater }, href: HREF.items, data: true });
    }
    if (n.petsUncounted) {
      out.push({ id: 'pet-water', sub: 'water', key: 'engine.tips.petWater', params: { count: n.petsUncounted }, href: HREF.household, data: true });
    }
    if (n.assumedHousehold) {
      out.push({ id: 'household', sub: 'food', key: 'engine.tips.household', params: {}, href: HREF.household, data: true });
    }

    if (byId.heat) {
      if (cov.heatRecorded) {
        const dayGap = [cov.heatDays, cov.cookDays].some((d) => d != null && d < rec);
        if (dayGap) {
          out.push({
            id: 'heat-days', sub: 'heat', key: 'engine.tips.heatDays', params: { days: rec }, href: HREF.heating,
            apply: (d) => { d.__engine = { ...(d.__engine || {}), heat: { heatDays: Math.max(rec, cov.heatDays ?? 0), cookDays: cov.cookDays == null ? null : Math.max(rec, cov.cookDays) } }; },
          });
        }
        for (const [id] of PRESENCE.heatSafety) if (!p[id] && id !== 'co_detector') out.push(kitTip('heat', id, KIT_EN[id]));
      } else {
        for (const [id] of PRESENCE.heatKit) if (!p[id] && id !== 'co_detector') out.push(kitTip('heat', id, KIT_EN[id]));
      }
      if (!p.co_detector) {
        out.push({
          id: 'co-detector', sub: 'heat', key: 'engine.tips.coDetector', params: {}, href: HREF.heating,
          apply: (d) => { d.heating = { ...(d.heating || {}), coDetector: true }; },
        });
      }
    }

    if (!p.radio_battery_or_crank) out.push(kitTip('comms', 'radio_battery_or_crank', KIT_EN.radio_battery_or_crank));
    if (!p.spare_batteries) out.push(kitTip('comms', 'spare_batteries', KIT_EN.spare_batteries));
    if (!p.contact_list_paper) out.push(kitTip('comms', 'contact_list_paper', KIT_EN.contact_list_paper));
    if (!p.radio_known) out.push({ id: 'radio-known', sub: 'comms', key: 'engine.tips.radioKnown', params: {}, href: HREF.family, apply: setCheck('radioKnown') });

    if (!p.first_aid_kit) out.push(kitTip('medical', 'first_aid_kit', KIT_EN.first_aid_kit));
    if (!p.prescription_meds) out.push(kitTip('medical', 'prescription_meds', KIT_EN.prescription_meds));
    if (!p.hygiene) out.push(kitTip('medical', 'hygiene', KIT_EN.hygiene));

    if (!p.documents_copies) out.push({ id: 'documents', sub: 'docs', key: 'engine.tips.documents', params: {}, href: HREF.family, apply: setCheck('documentsCopied') });
    if (!p.cash) out.push({ id: 'cash', sub: 'docs', key: 'engine.tips.cash', params: {}, href: HREF.family, apply: setCheck('cashReserve') });

    if (!p.meeting_point) {
      out.push({ id: 'meeting-point', sub: 'plan', key: 'engine.tips.meetingPoint', params: {}, href: HREF.family, apply: (d) => { d.plan.meetingPoints = [...(d.plan.meetingPoints || []), { id: 'tip', kind: 'near', label: 'x', address: '' }]; } });
    }
    if (!p.out_of_area) {
      out.push({ id: 'out-of-area', sub: 'plan', key: 'engine.tips.outOfArea', params: {}, href: HREF.family, apply: (d) => { d.plan.contacts = [...(d.plan.contacts || []), { id: 'tip', name: 'x', phone: '', relation: '', outOfArea: true }]; } });
    }
    if (!p.contacts) {
      out.push({ id: 'contacts', sub: 'plan', key: 'engine.tips.contacts', params: {}, href: HREF.family, apply: (d) => { d.plan.contacts = [...(d.plan.contacts || []), { id: 'tip2', name: 'x', phone: '0', relation: '', outOfArea: false }]; } });
    }
    if (!p.written_plan) out.push({ id: 'written-plan', sub: 'plan', key: 'engine.tips.writtenPlan', params: {}, href: HREF.family, apply: setCheck('writtenPlan') });
    if (!p.practiced) out.push({ id: 'practiced', sub: 'plan', key: 'engine.tips.practiced', params: {}, href: HREF.family, apply: setCheck('practiced') });

    const known = Math.round(p.know_neighbors * 3);
    if (known < 3) out.push({ id: 'neighbors', sub: 'community', key: 'engine.tips.neighbors', params: {}, href: HREF.family, apply: setCommunity('knowNeighbors', known + 1) });
    if (!p.check_in) out.push({ id: 'check-in', sub: 'community', key: 'engine.tips.checkIn', params: {}, href: HREF.family, apply: setCheck('neighborContact') });
    if (!p.local_groups) out.push({ id: 'local-groups', sub: 'community', key: 'engine.tips.localGroups', params: {}, href: HREF.family, apply: setCommunity('localGroups', true) });
    if (!p.shared_resources) out.push({ id: 'shared', sub: 'community', key: 'engine.tips.shared', params: {}, href: HREF.family, apply: setCommunity('sharedResources', true) });

    if (!byId.location.included) {
      const key = state.location?.saved ? 'engine.tips.locationAnalyze' : 'engine.tips.location';
      out.push({ id: 'location', sub: 'location', key, params: {}, href: HREF.mapIndex, data: true });
    }
    return out;
  }


  function withTips(state, ctx, base) {
    const tips = [];
    for (const cand of candidates(state, base)) {
      let impact = null;
      if (cand.apply) {
        const draft = clone(state);
        draft.plan = draft.plan || {};
        cand.apply(draft);
        impact = r1(core(draft, { ...ctx, today: base.today }).exact - base.exact);
      }
      const { apply, ...tip } = cand;
      tip.impact = impact;
      if (impact != null && impact <= 0) continue;
      tips.push(tip);
    }
    const order = (a, b) => (b.impact ?? -1) - (a.impact ?? -1) || a.id.localeCompare(b.id);
    tips.sort(order);
    for (const s of base.subs) s.tips = tips.filter((t) => t.sub === s.id);
    const ranked = tips.filter((t) => t.impact != null);
    return { tips, ranked };
  }

  function score(state, ctx = {}) {
    const base = core(state, ctx);
    const { tips, ranked } = withTips(state, ctx, base);
    return {
      version: VERSION,
      total: base.total,
      exact: r1(base.exact),
      status: status(base.exact / 100),
      subs: base.subs,
      biggestLever: ranked[0] || null,
      tips,
      recommendedDays: base.recommendedDays,
      country: base.country,
      coverage: base.coverage,
      needs: base.needs,
      weights: { ...WEIGHTS },
      weightSum: base.weightSum,
      spShare: base.spShare,
      excluded: base.excluded,
      date: base.today,
    };
  }

  function recommendations(state, ctx = {}, n = 5) {
    const base = core(state, ctx);
    return withTips(state, ctx, base).ranked.slice(0, Math.max(0, n));
  }

  /* ---------- summary for AI ---------- */

  function summary(state, ctx = {}, redact) {
    const r = { names: true, coords: true, contacts: true, selfProtection: true, ...(state?.ai?.redact || {}), ...(redact || {}) };
    const s = score(state, ctx);
    const n = s.needs;
    const cov = s.coverage;
    const today = s.date;
    const count = (list, key) => list.reduce((o, x) => {
      const k = x[key];
      o[k] = (o[k] || 0) + 1;
      return o;
    }, {});
    const realMembers = members(state);
    const { active, expired } = activeItems(state, today);
    const byCategory = {};
    for (const it of active) {
      const k = it.category || 'other';
      byCategory[k] = byCategory[k] || { items: 0 };
      byCategory[k].items += 1;
    }
    const soon = addDays(today, 30);
    const loc = state?.location?.saved;
    const plan = state?.plan || {};
    const out = {
      engine: 'prepper-engine',
      version: VERSION,
      date: today,
      country: { code: s.country.code, requested: s.country.requested, recommendedDays: s.recommendedDays, daysDerived: s.country.days.derived, waterLPerPersonDay: s.country.waterLPerPersonDay.value, waterDerived: s.country.waterLPerPersonDay.derived },
      household: {
        persons: n.persons,
        assumed: n.assumedHousehold,
        byAgeGroup: count(realMembers.map((m) => ({ g: AGE_GROUPS.includes(m.ageGroup) ? m.ageGroup : 'adult' })), 'g'),
        byActivity: count(realMembers.map((m) => ({ a: ACTIVITIES.includes(m.activity) ? m.activity : 'moderate' })), 'a'),
        pregnantOrNursing: realMembers.filter((m) => pregnancyOf(m) !== 'none').length,
        pregnancy: n.perMember.filter((m) => m.extraKcal > 0).map((m) => ({ stage: m.pregnancy, extraKcalPerDay: m.extraKcal })),
        withSpecialNeeds: realMembers.filter((m) => String(m.needs || '').trim()).length,
        pets: (state?.household?.pets || []).map((p) => ({ kind: p.kind || 'other', count: num(p.count) ?? 1, waterLPerDay: num(p.waterLPerDay) })),
      },
      needs: { kcalPerDay: n.kcalPerDay, pregnancyExtraKcalPerDay: n.pregnancyKcal, pregnancySource: n.pregnancyKcal ? 'Dietary Guidelines for Americans 2020-2025, Table A2-3' : null, waterLPerDay: r1(n.waterLPerDay), petWaterLPerDay: r1(n.petWaterL), petsWithoutWaterFigure: n.petsUncounted },
      inventory: {
        byCategory,
        totals: { waterL: r1(cov.totals.waterL), kcal: Math.round(cov.totals.kcal), wh: Math.round(cov.totals.wh), lightDevices: cov.totals.lightDevices },
        expired: expired.length,
        expiringIn30Days: active.filter((it) => it.expiry && it.expiry <= soon).length,
      },
      coverage: {
        waterDays: cov.waterDays == null ? null : r1(cov.waterDays), foodDays: cov.foodDays == null ? null : r1(cov.foodDays),
        powerDays: cov.powerDays == null ? null : r1(cov.powerDays), lightDays: r1(cov.lightDays),
        heatDays: cov.heatDays == null ? null : r1(cov.heatDays), cookDays: cov.cookDays == null ? null : r1(cov.cookDays),
        recommendedDays: s.recommendedDays,
      },
      score: {
        total: s.total,
        subs: s.subs.filter((x) => x.id !== 'selfProtection').map((x) => ({ id: x.id, included: x.included, ratio: x.ratio == null ? null : Math.round(x.ratio * 100) / 100, status: x.status, sharePct: r1(x.share * 100) })),
        topTips: s.tips.filter((t) => t.impact != null).slice(0, 5).map((t) => ({ id: t.id, sub: t.sub, impact: t.impact, text: tipText(t), params: t.params })),
      },
      plan: {
        meetingPoints: (plan.meetingPoints || []).filter((p) => p && (p.label || p.address)).map((p) => p.kind),
        contacts: (plan.contacts || []).length,
        outOfAreaContact: (plan.contacts || []).some((c) => c && c.outOfArea),
        checks: { ...(plan.checks || {}) },
      },
      community: { ...(state?.community || {}) },
      scenario: state?.resilience?.scenario || 'general',
      resilienceBand: ctx?.resilience?.band || null,
      location: null,
    };
    if (loc && num(loc.lat) != null && num(loc.lon) != null) {
      out.location = r.coords
        ? { lat: r1(loc.lat), lon: r1(loc.lon), precision: '0.1deg' }
        : { lat: loc.lat, lon: loc.lon, label: loc.label || null, countryCode: loc.countryCode || null };
    }
    if (!r.names) {
      out.household.members = realMembers.map((m) => ({ name: m.name || null, ageGroup: m.ageGroup, needs: m.needs || null }));
    }
    if (!r.contacts) {
      out.plan.contactList = (plan.contacts || []).map((c) => ({ name: c.name || null, phone: c.phone || null, relation: c.relation || null, outOfArea: !!c.outOfArea }));
      out.plan.meetingPointList = (plan.meetingPoints || []).map((p) => ({ kind: p.kind, label: p.label || null, address: p.address || null }));
    }
    const sp = spSettings(state);
    if (sp.enabled && (state?.selfProtection?.includeInAI || r.selfProtection === false)) {
      out.selfProtection = { enabled: true, capable: sp.capable, members: sp.members };
    }
    return out;
  }

  /* ---------- history + trend ---------- */

  function context(state) {
    const ctx = { resilience: null };
    const loc = state?.location?.saved;
    if (loc && has('resilience')) {
      try {
        const r = P.use('resilience');
        const res = (typeof r.latest === 'function' ? r.latest() : null)
          || (typeof r.cached === 'function' ? r.cached(loc.lat, loc.lon, state.resilience?.scenario) : null);
        if (res && typeof res.then !== 'function' && res.band) ctx.resilience = res;
      } catch {
        ctx.resilience = null;
      }
    }
    return ctx;
  }

  function nextHistory(state, total, today = todayISO()) {
    const list = Array.isArray(state?.scoreHistory) ? state.scoreHistory.filter((e) => e && typeof e.date === 'string') : [];
    const last = list[list.length - 1];
    let next;
    if (last && last.date === today) {
      if (last.score === total) return null;
      next = [...list.slice(0, -1), { date: today, score: total }];
    } else {
      next = [...list, { date: today, score: total }];
    }
    return next.slice(-HISTORY_MAX);
  }

  function trend(state, today = todayISO()) {
    const list = Array.isArray(state?.scoreHistory) ? state.scoreHistory : [];
    if (!list.length) return null;
    const current = list[list.length - 1];
    const target = addDays(today, -7);
    const past = list.filter((e) => e.date < today);
    if (!past.length) return null;
    const older = past.filter((e) => e.date <= target);
    const ref = older.length ? older[older.length - 1] : past[0];
    const [y1, m1, d1] = ref.date.split('-').map(Number);
    const [y2, m2, d2] = today.split('-').map(Number);
    const days = Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
    return { delta: current.score - ref.score, since: ref.date, days, current: current.score };
  }

  /* ---------- localized text helpers (use i18n when present) ---------- */

  function i18n() {
    return has('i18n') ? use('i18n') : null;
  }

  function fmtParams(params = {}) {
    const out = { ...params };
    const util = has('util') ? use('util') : null;
    const fmt = (v, o) => (util ? util.fmtNumber(v, o) : String(v));
    if (params.liters != null) out.volume = util ? util.fmtVolume(params.liters) : `${params.liters} L`;
    if (params.kcal != null) out.kcal = fmt(params.kcal, { maximumFractionDigits: 0 });
    if (params.wh != null) out.wh = fmt(params.wh, { maximumFractionDigits: 0 });
    if (params.days != null) out.days = fmt(params.days, { maximumFractionDigits: 1 });
    for (const [k, v] of Object.entries(params)) {
      if (k.length > 1 && k.endsWith('L') && typeof v === 'number') out[k.slice(0, -1)] = util ? util.fmtVolume(v) : `${v} L`;
    }
    if (params.itemKey && i18n()) out.item = i18n().t(params.itemKey);
    return out;
  }

  function tipText(tip) {
    const t = i18n();
    if (!tip || !t) return '';
    return t.t(tip.key, fmtParams(tip.params));
  }

  // One status scale everywhere: the core status labels for every ratio-based level.
  function statusLabel(level) {
    const t = i18n();
    return t ? t.t(`common.status.${level || 'unknown'}`) : String(level || 'unknown');
  }

  // Labels for the overall score, using the same bands as status().
  function overallLabel(level) {
    const t = i18n();
    return t ? t.t(`engine.overall.${level || 'unknown'}`) : String(level || 'unknown');
  }

  function subLabel(id) {
    const t = i18n();
    return t ? t.t(`engine.subs.${id}.label`) : id;
  }

  return {
    VERSION, WEIGHTS: { ...WEIGHTS }, SP: { ...SP }, ASSUME: { ...ASSUME }, PRESENCE, KIT, BAND_RATIO, SUB_ORDER, PREGNANCY: { ...PREGNANCY },
    pregnancyOf, statusLabel, overallLabel, waterNeedFormula, isEuMember: (code) => EU_MEMBERS.includes(code),
    needs, coverage, score, recommendations, summary, country, status, trend, nextHistory, context,
    source, sourceList, tipText, subLabel, fmtParams, todayISO,
  };
});

P.define('boot:engine-history', (use) => {
  const DELAY = 1500;
  let timer = null;

  function record() {
    const store = use('store');
    const engine = use('engine');
    const state = store.get();
    const s = engine.score(state, engine.context(state));
    const next = engine.nextHistory(state, s.total);
    if (next) {
      store.update((d) => {
        d.scoreHistory = next;
      });
    }
  }

  return {
    order: 50,
    run() {
      record();
      use('events').on('state:change', (changed) => {
        const relevant = (changed || []).some((k) => k !== 'scoreHistory' && k !== 'updatedAt' && k !== 'ai' && k !== 'news' && k !== 'consent');
        if (!relevant) return;
        clearTimeout(timer);
        timer = setTimeout(record, DELAY);
      });
    },
  };
});
