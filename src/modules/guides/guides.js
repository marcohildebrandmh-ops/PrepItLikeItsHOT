P.define('scenarios', (use) => {
  const PHASES = ['prepare', 'min10', 'h24', 'h72', 'w2'];
  const TO_RESILIENCE = {
    blackout: 'blackout', local_outage: 'blackout', flood: 'flood', radiological: 'nuclear',
    nuclear_detonation: 'nuclear', solar_storm: 'solar', supply: 'supply', winter_outage: 'winter',
  };
  const FROM_RESILIENCE = { blackout: 'blackout', flood: 'flood', nuclear: 'nuclear_detonation', solar: 'solar_storm', supply: 'supply', winter: 'winter_outage' };
  let cache = null;

  function raw() {
    if (!cache) {
      const data = use('data').get('scenarios');
      cache = Array.isArray(data?.scenarios) ? data.scenarios : [];
    }
    return cache;
  }

  function sources(ids) {
    const index = use('guides:lib').sourceIndex();
    return (ids || []).map((id) => index.get(id)).filter(Boolean);
  }

  function list() {
    return raw().map((s) => ({
      id: s.id, icon: s.icon, hazardGroup: s.hazardGroup,
      labelKey: `scenarios.${s.id}.title`, summaryKey: `scenarios.${s.id}.summary`,
    }));
  }

  function get(id) {
    const s = raw().find((x) => x.id === id);
    if (!s) return null;
    const phases = { prepare: s.prepare || [], ...s.phases };
    const steps = [];
    for (const phase of PHASES) {
      for (const stepId of phases[phase] || []) {
        steps.push({
          id: stepId, phase,
          titleKey: `scenarios.${s.id}.steps.${stepId}.title`,
          detailKey: `scenarios.${s.id}.steps.${stepId}.detail`,
          sources: sources(s.steps?.[stepId]?.sources),
        });
      }
    }
    return {
      id: s.id, icon: s.icon, hazardGroup: s.hazardGroup,
      labelKey: `scenarios.${s.id}.title`, summaryKey: `scenarios.${s.id}.summary`,
      noteKey: s.note ? `scenarios.${s.id}.note` : null,
      noteSources: sources(s.note?.sources),
      summarySources: sources(s.sources),
      phases, steps, related: s.related || [], kit: s.kit || [],
      resilience: TO_RESILIENCE[s.id] || null,
    };
  }

  function progress(id, state = use('store').get()) {
    const s = get(id);
    if (!s) return null;
    const checks = state.plan?.scenarioChecks?.[id] || {};
    const byPhase = {};
    let done = 0;
    for (const phase of PHASES) {
      const ids = s.phases[phase] || [];
      const d = ids.filter((x) => checks[x]).length;
      byPhase[phase] = { done: d, total: ids.length };
      done += d;
    }
    return { done, total: s.steps.length, byPhase };
  }

  return {
    PHASES,
    list,
    get,
    progress,
    resilienceId: (id) => TO_RESILIENCE[id] || null,
    fromResilience: (rid) => FROM_RESILIENCE[rid] || null,
  };
});

P.define('guides:lib', (use) => {
  const t = (k, p) => use('i18n').t(k, p);
  let index = null;

  const official = () => use('data').get('official') || { countries: {}, kitIds: [] };

  function sourceIndex() {
    if (index) return index;
    index = new Map();
    for (const [cc, c] of Object.entries(official().countries || {})) {
      for (const [id, s] of Object.entries(c.sources || {})) {
        index.set(id, { id, country: cc, authority: c.authority?.name || null, ...s });
      }
    }
    return index;
  }

  // Warning channel names from official.json: generic ones are translated, proper names stay as they are.
  const CHANNEL_KEYS = {
    Sirens: 'sirens', Radio: 'radio', TV: 'tv', 'Cell Broadcast': 'cellBroadcast', 'Outdoor sirens': 'outdoorSirens',
    'Public warning signal (sirens)': 'warningSignal', 'Flood warnings': 'floodWarnings', 'Met Office warnings': 'metOffice',
    'National public warning systems (EU-Alert cell broadcast)': 'euAlert', 'VMA (Important Public Announcement)': 'vma',
    'Nødvarsel (cell broadcast)': 'nodvarsel', 'Sirens (tyfoner)': 'tyfoner', 'NRK P1 (DAB radio)': 'nrk', 'Radio (SRG ICARO)': 'icaro',
    'Alert Ready (TV, radio, wireless)': 'alertReady', 'Emergency Alert (phone text/voice)': 'auEmergencyAlert',
    'Earthquake Early Warning': 'eew', 'Municipal disaster radio': 'municipalRadio', 'Wireless Emergency Alerts (WEA)': 'wea',
    'Emergency Alert System (EAS)': 'eas', '112 Suomi app': 'suomi112', 'Alertswiss app': 'alertswiss', 'Hazards Near Me app': 'hazardsNearMe',
    'Emergency Alerts': 'ukEmergencyAlerts', 'Australian Warning System': 'auWarningSystem',
  };

  function channelLabel(name) {
    const key = CHANNEL_KEYS[name];
    return key && use('i18n').has(`guides.channels.${key}`) ? t(`guides.channels.${key}`) : name;
  }

  const channelList = (list) => (list || []).map(channelLabel).join(', ');

  function countryName(cc) {
    const c = official().countries?.[cc];
    const lang = use('i18n').lang();
    if (cc === 'INTL') return t('guides.sources.intl');
    if (cc === 'EU') return c?.name?.[lang] || t('guides.common.eu');
    if (c?.name?.[lang]) return c.name[lang];
    try {
      return new Intl.DisplayNames([lang], { type: 'region' }).of(cc) || cc;
    } catch {
      return cc;
    }
  }

  // Country whose official kit applies: the user's country if we have its list, else the fallback (EU).
  function kitCountry(state = use('store').get()) {
    const o = official();
    const cc = state.settings?.country;
    if (cc && o.countries?.[cc]?.kit?.length) return { code: cc, fallback: false };
    return { code: o.fallbackCountry || 'EU', fallback: true };
  }

  function checks(state, id) {
    return state.plan?.scenarioChecks?.[id] || {};
  }

  function setCheck(id, key, value) {
    use('store').update((s) => {
      s.plan.scenarioChecks = s.plan.scenarioChecks || {};
      const bucket = { ...(s.plan.scenarioChecks[id] || {}) };
      if (value) bucket[key] = true;
      else delete bucket[key];
      if (Object.keys(bucket).length) s.plan.scenarioChecks[id] = bucket;
      else delete s.plan.scenarioChecks[id];
    });
  }

  function clearChecks(id) {
    use('store').update((s) => {
      if (s.plan.scenarioChecks) delete s.plan.scenarioChecks[id];
    });
  }

  const norm = (s) => ` ${String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')}`;

  // Keywords match at a word start; short ones (3 letters or fewer) only as whole words.
  function hasWord(text, list) {
    return (list || []).some((k) => {
      const w = norm(k).trim();
      return text.includes(w.length <= 3 ? ` ${w} ` : ` ${w}`);
    });
  }

  // Inventory category ids are fixed by the inventory module. `cat` alone is enough when `catOnly`;
  // otherwise an item matches when its name or notes contain a keyword at a word start.
  const KIT_MATCH = {
    water: { cats: ['water'], catOnly: true, add: 'water' },
    food_nonperishable: { cats: ['food'], catOnly: true, add: 'food' },
    can_opener: { kw: ['can opener', 'tin opener', 'dosenoffner', 'ouvre boite', 'abrelatas'], add: 'tools' },
    cooking_heat_source: { kw: ['stove', 'cooker', 'burner', 'kocher', 'gaskocher', 'campingkocher', 'rechaud', 'hornillo', 'camping gas', 'gaskartusche', 'fondue'], add: 'heating' },
    fuel_reserve: { cats: ['fuel'], catOnly: true, add: 'fuel' },
    radio_battery_or_crank: { kw: ['radio', 'kurbelradio', 'weltempfanger'], add: 'comms' },
    flashlight: { cats: ['light'], exclude: ['candle', 'tea light', 'tealight', 'kerze', 'bougie', 'vela', 'teelicht'], kw: ['flashlight', 'torch', 'taschenlampe', 'stirnlampe', 'headlamp', 'lampe', 'linterna', 'frontale', 'lantern', 'laterne'], add: 'light' },
    spare_batteries: { cats: ['batteries'], catOnly: true, add: 'batteries' },
    power_bank: { kw: ['power bank', 'powerbank', 'batterie externe', 'bateria externa', 'solar charger', 'solarladegerat', 'akkupack'], add: 'power' },
    candles_matches: { kw: ['candle', 'tea light', 'tealight', 'kerze', 'teelicht', 'bougie', 'vela', 'match', 'streichholz', 'streichholzer', 'allumette', 'cerilla', 'lighter', 'feuerzeug', 'briquet', 'mechero'], add: 'light' },
    first_aid_kit: { kw: ['first aid', 'erste hilfe', 'verbandkasten', 'verbandskasten', 'trousse de secours', 'premiers secours', 'botiquin', 'primeros auxilios'], add: 'medical' },
    prescription_meds: { kw: ['medic', 'medikament', 'arznei', 'tablette', 'pill', 'prescription', 'rezept', 'ordonnance', 'medicament', 'medicamento', 'receta', 'insulin', 'insuline', 'insulina'], add: 'medical' },
    hygiene: { cats: ['hygiene'], catOnly: true, add: 'hygiene' },
    toilet_paper: { kw: ['toilet paper', 'toilet roll', 'toilettenpapier', 'klopapier', 'papier toilette', 'papel higienico'], add: 'hygiene' },
    waste_bags: { kw: ['bin bag', 'trash bag', 'garbage bag', 'waste bag', 'rubbish bag', 'mullbeutel', 'mullsack', 'mulltute', 'sac poubelle', 'bolsa de basura'], add: 'hygiene' },
    cash: { cats: ['cash'], catOnly: true, add: 'cash' },
    documents_copies: { cats: ['docs'], catOnly: true, add: 'docs' },
    contact_list_paper: { kw: ['contact list', 'phone list', 'kontaktliste', 'telefonliste', 'adressbuch', 'address book', 'liste de contacts', 'repertoire', 'agenda', 'lista de contactos'], add: 'docs' },
    blankets_sleeping_bags: { kw: ['blanket', 'decke', 'wolldecke', 'rettungsdecke', 'couverture', 'manta', 'sleeping bag', 'schlafsack', 'sac de couchage', 'saco de dormir'], add: 'tools' },
    warm_clothing: { kw: ['jacket', 'coat', 'jacke', 'mantel', 'wool', 'wolle', 'laine', 'lana', 'glove', 'handschuh', 'gant', 'guante', 'mutze', 'bonnet', 'gorro', 'thermal', 'thermo', 'fleece', 'warm clothing', 'warme kleidung'], add: 'tools' },
    fire_extinguisher: { kw: ['extinguisher', 'feuerloscher', 'extincteur', 'extintor'], heating: 'extinguisher', add: 'tools' },
    smoke_alarm: { kw: ['smoke alarm', 'smoke detector', 'rauchmelder', 'detecteur de fumee', 'detector de humo'], heating: 'smokeDetector', add: 'tools' },
    co_detector: { kw: ['co alarm', 'co detector', 'co melder', 'co warnmelder', 'kohlenmonoxid', 'carbon monoxide', 'monoxyde', 'monoxido'], heating: 'coDetector', add: 'tools' },
    dust_masks: { kw: ['mask', 'maske', 'masque', 'mascarilla', 'ffp2', 'ffp3', 'n95'], add: 'medical' },
    whistle: { kw: ['whistle', 'pfeife', 'trillerpfeife', 'sifflet', 'silbato'], add: 'tools' },
    tools_multitool: { kw: ['multitool', 'multi tool', 'knife', 'taschenmesser', 'messer', 'couteau', 'navaja', 'pliers', 'zange', 'werkzeug', 'outil', 'herramienta'], add: 'tools' },
    local_map_paper: { kw: ['map', 'landkarte', 'stadtplan', 'strassenkarte', 'wanderkarte', 'carte routiere', 'plan de ville', 'mapa', 'atlas'], add: 'docs' },
    pet_supplies: { cats: ['pets_baby'], kw: ['pet', 'dog', 'cat', 'hund', 'katze', 'tier', 'futter', 'chien', 'chat', 'animal', 'croquette', 'perro', 'gato', 'mascota', 'pienso'], add: 'pets_baby' },
    baby_supplies: { cats: ['pets_baby'], kw: ['baby', 'infant', 'nappy', 'nappies', 'diaper', 'formula', 'windel', 'sauglingsnahrung', 'babynahrung', 'bebe', 'couche', 'lait infantile', 'panal', 'leche de formula'], add: 'pets_baby' },
    phone_charger: { kw: ['charger', 'charging cable', 'ladegerat', 'ladekabel', 'chargeur', 'cargador'], add: 'power' },
    water_purification: { cats: ['water_treatment'], catOnly: true, add: 'water_treatment' },
    key_spare: { kw: ['spare key', 'key', 'ersatzschlussel', 'schlussel', 'double de cle', 'cle', 'clef', 'llave'], add: 'tools' },
    iodine_tablets: { kw: ['iodine', 'iodide', 'jod', 'iode', 'yodo', 'yoduro', 'kaliumiodid', 'jodtablette'], add: 'medical' },
    duct_tape_plastic_sheeting: { kw: ['duct tape', 'gaffer', 'tape', 'klebeband', 'folie', 'plastic sheet', 'tarp', 'abdeckplane', 'plane', 'ruban adhesif', 'adhesif', 'bache', 'cinta', 'plastico', 'lona'], add: 'tools' },
    spare_glasses: { kw: ['glasses', 'spectacles', 'brille', 'lunettes', 'gafas', 'contact lens', 'kontaktlinse', 'lentilles', 'lentillas'], add: 'medical' },
  };

  function kitMatches(state, kitId) {
    const rule = KIT_MATCH[kitId];
    const items = Array.isArray(state.inventory?.items) ? state.inventory.items : [];
    if (!rule) return { items: [], flag: false };
    const found = items.filter((it) => {
      if (Number(it.quantity) === 0) return false;
      const text = `${norm(`${it.name || ''} ${it.notes || ''}`)} `;
      if (hasWord(text, rule.exclude)) return false;
      const inCat = (rule.cats || []).includes(it.category);
      if (inCat && (rule.catOnly || rule.exclude)) return true;
      return hasWord(text, rule.kw);
    });
    const flag = rule.heating ? !!state.heating?.[rule.heating] : false;
    return { items: found, flag };
  }

  function kitStatus(state, kitId) {
    const m = kitMatches(state, kitId);
    const manual = !!checks(state, 'kit')[kitId];
    const inInventory = m.items.length > 0 || m.flag;
    return { ...m, manual, inInventory, ready: manual || inInventory };
  }

  const kitCategory = (kitId) => KIT_MATCH[kitId]?.add || 'tools';

  function phaseLabel(phase) {
    return t(`guides.phases.${phase}`);
  }

  function groupLabel(group) {
    return t(`guides.groups.${group}`);
  }

  function sourceItem(src, { h, ui, fmtDate }) {
    const meta = [src.country === 'INTL' ? null : countryName(src.country), t('guides.sources.retrieved', { date: fmtDate(src.retrieved) })].filter(Boolean).join(' · ');
    return h('li', { class: 'g-src' },
      ui.externalLink(src.url, src.title, { cls: 'g-src-link' }),
      h('span', { class: 'g-src-meta' }, meta));
  }

  function emergencyRows(state) {
    const cc = state.settings?.country;
    const nums = cc ? official().countries?.[cc]?.emergencyNumbers : null;
    if (!nums) return { country: cc || null, rows: [], known: false };
    const byNumber = new Map();
    for (const [kind, val] of Object.entries(nums)) {
      if (kind === 'source' || val == null || val === '') continue;
      for (const n of [].concat(val)) {
        const num = String(n);
        if (!/\d/.test(num)) continue;
        if (!byNumber.has(num)) byNumber.set(num, []);
        byNumber.get(num).push(kind);
      }
    }
    const label = (kind) => {
      if (use('i18n').has(`guides.numbers.${kind}`)) return t(`guides.numbers.${kind}`);
      if (use('i18n').has(`shell.emergency.kinds.${kind}`)) return t(`shell.emergency.kinds.${kind}`);
      return kind;
    };
    const rows = [...byNumber.entries()].map(([number, kinds]) => ({ number, label: kinds.map(label).join(', ') }));
    return { country: cc, rows, known: true, sources: [].concat(nums.source || []) };
  }

  return {
    official, sourceIndex, countryName, channelLabel, channelList, kitCountry, checks, setCheck, clearChecks,
    kitMatches, kitStatus, kitCategory, phaseLabel, groupLabel, sourceItem, emergencyRows,
  };
});

P.define('section:guides', (use) => {
  const tab = (name) => (el, param) => use(`guides:${name}`).render(el, param);
  return {
    id: 'guides',
    order: 50,
    titleKey: 'guides.title',
    ledeKey: 'guides.lede',
    tabs: [
      { id: 'scenarios', labelKey: 'guides.tabs.scenarios', icon: 'route', render: tab('scenarios') },
      { id: 'knowledge', labelKey: 'guides.tabs.knowledge', icon: 'graduation-cap', render: tab('knowledge') },
      { id: 'checklists', labelKey: 'guides.tabs.checklists', icon: 'list-checks', render: tab('checklists') },
      { id: 'sources', labelKey: 'guides.tabs.sources', icon: 'library', render: tab('sources') },
      { id: 'printables', labelKey: 'guides.tabs.printables', icon: 'printer', render: tab('printables') },
    ],
  };
});

P.define('boot:guides', (use) => ({
  order: 60,
  run() {
    const search = use('search');
    const scenarios = use('scenarios');
    const router = use('router');
    const t = (k, p) => use('i18n').t(k, p);
    search.provider({
      id: 'guides-scenarios',
      order: 40,
      search(q) {
        if (!q.trim()) return [];
        return scenarios.list().filter((s) => search.matches(q, t(s.labelKey), t(s.summaryKey), t(`guides.groups.${s.hazardGroup}`)))
          .map((s) => ({ title: t(s.labelKey), sub: t('guides.search.scenario'), icon: s.icon, go: router.href('guides', 'scenarios', s.id), score: search.rank(q, t(s.labelKey)) + 1 }));
      },
    });
    search.provider({
      id: 'guides-steps',
      order: 41,
      search(q) {
        if (q.trim().length < 3) return [];
        const out = [];
        for (const s of scenarios.list()) {
          const full = scenarios.get(s.id);
          for (const st of full.steps) {
            const title = t(st.titleKey);
            if (search.matches(q, title, t(st.detailKey))) {
              out.push({ title, sub: `${t(s.labelKey)} · ${t(`guides.phases.${st.phase}`)}`, icon: 'list-checks', go: router.href('guides', 'scenarios', s.id), score: search.rank(q, title) });
            }
          }
        }
        return out.slice(0, 12);
      },
    });
  },
}));
