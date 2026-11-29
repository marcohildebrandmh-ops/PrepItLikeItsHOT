/*
  Deterministic multilingual headline classifier.
  Keyword syntax: plain = match at a word start ("flood" matches "flooding"),
  "*x" = match anywhere (German compounds), "x$" = whole word only,
  "=X" = case-sensitive acronym on the original text (WHO, OMS).
  Multi-word phrases weigh more and are blanked out once matched so that
  "solar storm" does not also count as a weather "storm".
*/
P.define('news.classify', () => {
  const TOPICS = ['alerts', 'weather', 'space', 'security', 'health', 'energy'];
  const ORDER = ['space', 'health', 'weather', 'energy', 'security', 'alerts'];

  const KEYWORDS = {
    space: {
      en: ['solar storm', 'geomagnetic storm', 'geomagnet', 'aurora', 'northern lights', 'cme$', 'coronal mass ejection', 'solar flare',
        'solar eruption', 'sunspot', 'radio blackout', 'space weather', 'kp index', 'k index', 'g1$', 'g2$', 'g3$', 'g4$', 'g5$',
        'solar wind', 'proton flux', 'electron flux', 'x ray flux', 'radio burst', 'radio emission', 'solar radiation storm'],
      de: ['sonnensturm', 'geomagnetischer sturm', 'geomagnet', 'polarlicht', 'nordlicht', 'sonneneruption', 'koronaler massenauswurf',
        'weltraumwetter', 'sonnenwind', 'sonnenflecken', '*sonnensturm'],
      fr: ['tempete solaire', 'tempete geomagnetique', 'geomagnet', 'aurore boreale', 'aurores boreales', 'eruption solaire',
        'ejection de masse coronale', 'meteo spatiale', 'vent solaire', 'tache solaire'],
      es: ['tormenta solar', 'tormenta geomagnetica', 'geomagnet', 'aurora boreal', 'auroras boreales', 'erupcion solar',
        'eyeccion de masa coronal', 'clima espacial', 'viento solar', 'mancha solar', 'fulguracion solar'],
    },
    health: {
      en: ['outbreak', 'pandemic', 'epidemic', 'virus', '=WHO', 'disease', 'cholera', 'ebola', 'measles', 'mpox', 'influenza', 'flu$',
        'bird flu', 'avian', 'covid', 'dengue', 'marburg', 'plague', 'vaccin', 'infection', 'pathogen', 'polio', 'anthrax'],
      de: ['ausbruch', 'pandemie', 'epidemie', '*virus', '=WHO', 'krankheit', 'cholera', 'ebola', 'masern', '*grippe', 'vogelgrippe',
        'corona', 'covid', 'dengue', 'impf', 'infektion', 'erreger', 'seuche', 'mpox', 'polio'],
      fr: ['epidemie', 'pandemie', 'virus', '=OMS', 'maladie', 'cholera', 'ebola', 'rougeole', 'grippe', 'grippe aviaire', 'covid',
        'dengue', 'vaccin', 'infection', 'variole', 'peste', 'flambee'],
      es: ['brote', 'pandemia', 'epidemia', 'virus', '=OMS', 'enfermedad', 'colera', 'ebola', 'sarampion', 'gripe', 'gripe aviar',
        'covid', 'dengue', 'vacuna', 'infeccion', 'viruela', 'peste'],
    },
    weather: {
      en: ['storm', 'hurricane', 'typhoon', 'cyclone', 'tornado', 'flood', 'flash flood', 'heatwave', 'heat wave', 'extreme heat',
        'wildfire', 'bushfire', 'forest fire', 'drought', 'earthquake', 'quake', 'tsunami', 'volcan', 'eruption', 'landslide', 'mudslide',
        'blizzard', 'snowstorm', 'avalanche', 'hail$', 'hailstorm', 'thunderstorm', 'extreme weather', 'heavy rain', 'rainfall', 'gale', 'freezing rain',
        'black ice', 'cold snap', 'frost', 'winter storm'],
      de: ['sturm', 'orkan', '*unwetter', '*gewitter', '*hochwasser', '*uberschwemmung', '*uberflutung', 'sturmflut', 'flut$', 'flutkatastrophe',
        'hitzewelle', '*hitze', '*waldbrand', '*flachenbrand', 'durre', '*erdbeben', '*beben$', 'tsunami', 'vulkan', 'lawine', 'hagel',
        '*glatteis', 'schneesturm', 'starkregen', 'dauerregen', 'tornado', 'hurrikan', 'taifun', 'zyklon', 'erdrutsch', 'murgang',
        'frost', 'kaltewelle', 'schneechaos', 'wetterdienst'],
      fr: ['tempete', 'ouragan', 'cyclone', 'typhon', 'tornade', 'inondation', 'crue', 'canicule', 'vague de chaleur', 'incendie',
        'feux de foret', 'feu de foret', 'secheresse', 'seisme', 'tremblement de terre', 'tsunami', 'volcan', 'eruption',
        'glissement de terrain', 'avalanche', 'grele', 'orage', 'intemperies', 'neige', 'verglas', 'vague de froid', 'pluies diluviennes'],
      es: ['tormenta', 'temporal', 'huracan', 'tifon', 'ciclon', 'tornado', 'inundacion', 'riada', 'dana$', 'ola de calor', 'incendio',
        'incendio forestal', 'sequia', 'terremoto', 'sismo', 'tsunami', 'volcan', 'erupcion', 'deslizamiento', 'avalancha', 'granizo',
        'nevada', 'lluvias torrenciales', 'ola de frio', 'heladas', 'borrasca', 'gota fria'],
    },
    energy: {
      en: ['power grid', 'grid$', 'electricity', 'power outage', 'power cut', 'blackout', 'gas supply', 'gas$', 'natural gas', 'fuel',
        'petrol', 'diesel', 'oil$', 'oil price', 'shortage', 'supply chain', 'energy', 'lng$', 'pipeline', 'power plant', 'nuclear plant',
        'rationing', 'opec', 'heating oil', 'food supply'],
      de: ['stromnetz', '*stromausfall', '*stromversorgung', 'strom$', 'strompreis', 'gas$', 'gasversorgung', '*gasspeicher', 'erdgas', 'heizol', 'treibstoff',
        'kraftstoff', 'benzin', 'diesel', 'ol$', 'olpreis', '*engpass', '*knappheit', 'lieferkette', '*energie', '*kraftwerk', 'atomkraft',
        'pipeline', 'lng$', 'rationier', 'blackout', 'versorgungssicherheit', 'netzbetreiber'],
      fr: ['reseau electrique', 'electricite', 'coupure de courant', 'panne de courant', 'panne d electricite', 'gaz$', 'approvisionnement',
        'carburant', 'essence$', 'gazole', 'petrole', 'penurie', 'chaine d approvisionnement', 'energie', 'energetique', 'centrale nucleaire', 'centrale electrique',
        'gnl$', 'oleoduc', 'gazoduc', 'rationnement', 'delestage', 'blackout'],
      es: ['red electrica', 'electricidad', 'apagon', 'corte de luz', 'gas$', 'suministro', 'combustible', 'gasolina', 'gasoleo', 'diesel',
        'petroleo', 'escasez', 'desabastecimiento', 'cadena de suministro', 'energia', 'energetic', 'central nuclear', 'central electrica',
        'gnl$', 'gasoducto', 'oleoducto', 'racionamiento', 'blackout'],
    },
    security: {
      en: ['attack', 'cyberattack', 'cyber', 'hack', 'ransomware', 'infrastructure', 'outage', 'blackout', 'military', 'troops', 'missile',
        'drone', 'war$', 'warfare', 'sabotage', 'terror', 'explosion', 'shooting', 'bomb', 'invasion', 'nato', 'airstrike', 'air strike',
        'hostage', 'espionage', 'cable cut', 'conflict', 'ceasefire', 'army', 'gunman', 'riot'],
      de: ['angriff', '*angriff', 'cyber', 'hacker', 'ransomware', '*infrastruktur', 'ausfall', 'blackout', 'militar', 'bundeswehr',
        'rakete', '*drohne', 'krieg', '*krieg$', 'sabotage', 'terror', 'anschlag', 'explosion', 'schusse', 'bombe', 'nato', 'spionage',
        'soldaten', 'armee', 'luftangriff', 'geisel', 'waffenruhe', 'unruhen', 'kampfe'],
      fr: ['attaque', 'cyber', 'piratage', 'rancongiciel', 'infrastructure', 'panne$', 'pannes$', 'militaire', 'armee', 'missile', 'drone', 'guerre',
        'sabotage', 'terror', 'attentat', 'explosion', 'fusillade', 'bombe', 'otan', 'espionnage', 'frappe', 'otage', 'cessez le feu',
        'soldats', 'emeutes', 'conflit'],
      es: ['ataque', 'ciber', 'hackeo', 'ransomware', 'infraestructura', 'apagon', 'militar', 'ejercito', 'misil', 'dron', 'guerra',
        'sabotaje', 'terror', 'atentado', 'explosion', 'tiroteo', 'bomba', 'otan', 'espionaje', 'bombardeo', 'rehen', 'alto el fuego',
        'soldados', 'disturbios', 'conflicto'],
    },
    alerts: {
      en: ['warning', 'alert', 'evacuat', 'emergency', 'state of emergency', 'shelter in place', 'red alert', 'tsunami', 'advisory',
        'do not travel', 'boil water'],
      de: ['*warnung', 'warnt', 'alarm', '*alarm$', 'evakuier', 'notstand', 'katastrophenfall', 'notfall', 'entwarnung', '*gefahr$',
        'sperrung', 'schutzraum'],
      fr: ['alerte', 'vigilance', 'evacu', 'etat d urgence', 'urgence', 'avertissement', 'confinement', 'mise a l abri', 'danger'],
      es: ['alerta', 'aviso', 'evacu', 'emergencia', 'estado de alarma', 'confinamiento', 'peligro', 'desalojo'],
    },
  };

  const LEVEL_WORDS = {
    critical: ['red$', 'rot$', 'rote$', 'roten$', 'rouge$', 'rojo$', 'roja$', 'extreme', 'extrem', 'extrema', 'extremo', 'severe', 'unwetter'],
    warning: ['orange$', 'naranja$', 'warning', 'warnung', 'alerte', 'alerta'],
    watch: ['yellow$', 'gelb', 'jaune$', 'amarill', 'watch$', 'advisory', 'vigilance', 'aviso'],
  };

  function normalize(s) {
    return ` ${String(s ?? '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim()} `;
  }

  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function compile(word) {
    if (word.startsWith('=')) {
      const re = new RegExp(`(^|[^A-Za-z])${escRe(word.slice(1))}(?![A-Za-z])`);
      return { raw: true, weight: 2, re };
    }
    const anywhere = word.startsWith('*');
    const whole = word.endsWith('$');
    const core = normalize(word.replace(/^\*/, '').replace(/\$$/, '')).trim();
    const weight = core.split(' ').length;
    const body = escRe(core);
    const src = `${anywhere ? '' : '\\s'}${body}${whole ? '(?=\\s)' : ''}`;
    return { raw: false, weight, re: new RegExp(src, 'g') };
  }

  const compiled = {};
  for (const topic of TOPICS) {
    compiled[topic] = {};
    for (const [lang, words] of Object.entries(KEYWORDS[topic])) compiled[topic][lang] = words.map(compile);
  }
  const levelCompiled = Object.fromEntries(Object.entries(LEVEL_WORDS).map(([k, words]) => [k, words.map(compile)]));
  const LANGS = ['en', 'de', 'fr', 'es'];

  function langsFor(lang) {
    if (!lang || !LANGS.includes(lang)) return LANGS;
    return lang === 'en' ? ['en'] : [lang, 'en'];
  }

  /*
    classify(text, { lang, priors, type }) -> { topics, primary, scores, alert }
    priors: feed default topics; official feeds always keep their first prior,
    media feeds use priors only to break ties between keyword hits.
  */
  function classify(text, { lang, priors = [], type = 'media' } = {}) {
    const raw = ` ${String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')} `;
    let norm = normalize(text);
    const scores = {};
    for (const topic of ORDER) {
      let score = 0;
      for (const l of langsFor(lang)) {
        for (const kw of compiled[topic][l] || []) {
          if (kw.raw) {
            if (kw.re.test(raw)) score += kw.weight;
            continue;
          }
          kw.re.lastIndex = 0;
          if (!kw.re.test(norm)) continue;
          score += kw.weight;
          if (kw.weight >= 2) {
            kw.re.lastIndex = 0;
            norm = norm.replace(kw.re, (m) => ' '.repeat(m.length));
          }
        }
      }
      if (score > 0) scores[topic] = score;
    }
    const hits = Object.keys(scores);
    const set = new Set(hits);
    if (type === 'official' && priors.length) set.add(priors[0]);
    const rank = (tp) => (scores[tp] || 0) + (priors.includes(tp) ? 0.5 : 0) + (type === 'official' && tp === priors[0] ? 0.25 : 0);
    const topics = [...set].sort((a, b) => rank(b) - rank(a) || TOPICS.indexOf(a) - TOPICS.indexOf(b));
    const nonAlert = topics.filter((tp) => tp !== 'alerts');
    return {
      topics,
      primary: topics.includes('alerts') && (type === 'official' || !nonAlert.length) ? 'alerts' : (nonAlert[0] || topics[0] || null),
      scores,
      alert: set.has('alerts'),
    };
  }

  function level(text, fallback = 'warning') {
    const norm = normalize(text);
    for (const lvl of ['critical', 'warning', 'watch']) {
      for (const kw of levelCompiled[lvl]) {
        kw.re.lastIndex = 0;
        if (kw.re.test(norm)) return lvl;
      }
    }
    return fallback;
  }

  return { TOPICS, classify, level, normalize };
});
