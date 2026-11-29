P.define('i18n', (use) => {
  const langs = ['en', 'de', 'fr', 'es'];
  const dicts = new Map();
  let current = 'en';

  function dict(lang) {
    if (!dicts.has(lang)) {
      let parsed = {};
      const el = document.getElementById(`i18n-${lang}`);
      if (el) {
        try {
          parsed = JSON.parse(el.textContent);
        } catch (err) {
          console.error(`i18n: bundle ${lang} is not valid JSON`, err);
        }
      }
      dicts.set(lang, parsed);
    }
    return dicts.get(lang);
  }

  function lookup(lang, key) {
    const parts = String(key).split('.');
    let node = dict(lang);
    for (const p of parts) {
      if (node == null || typeof node !== 'object') return undefined;
      node = node[p];
    }
    return typeof node === 'string' ? node : undefined;
  }

  function resolve(lang, key, params) {
    if (params && params.count != null) {
      const cat = new Intl.PluralRules(lang).select(Number(params.count));
      for (const k of [`${key}_${cat}`, `${key}_other`]) {
        const v = lookup(lang, k) ?? lookup('en', k);
        if (v !== undefined) return v;
      }
    }
    return lookup(lang, key) ?? lookup('en', key);
  }

  function interpolate(str, params) {
    if (!params) return str;
    return str.replace(/\{(\w+)\}/g, (m, name) => (params[name] != null ? String(params[name]) : m));
  }

  function tFor(lang, key, params) {
    const str = resolve(langs.includes(lang) ? lang : 'en', key, params);
    return str === undefined ? key : interpolate(str, params);
  }

  function t(key, params) {
    return tFor(current, key, params);
  }

  function has(key) {
    return resolve(current, key) !== undefined;
  }

  function detect() {
    const list = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
    for (const l of list) {
      const base = String(l).toLowerCase().split('-')[0];
      if (langs.includes(base)) return base;
    }
    return 'en';
  }

  function lang() {
    return current;
  }

  // Numbers follow the UI language; the country only refines the region where it commonly uses that language.
  const REGIONS = {
    en: { def: 'GB', ok: ['US', 'GB', 'CA', 'AU', 'IE', 'NZ'] },
    de: { def: 'DE', ok: ['DE', 'AT', 'CH'] },
    fr: { def: 'FR', ok: ['FR', 'CH', 'BE', 'CA'] },
    es: { def: 'ES', ok: ['ES'] },
  };

  function locale() {
    const country = String(use('store').get().settings.country || '').toUpperCase();
    const reg = REGIONS[current] || REGIONS.en;
    const tag = `${current}-${reg.ok.includes(country) ? country : reg.def}`;
    try {
      return Intl.getCanonicalLocales(tag)[0];
    } catch {
      return current;
    }
  }

  function setLang(l, { persist = true } = {}) {
    if (!langs.includes(l)) return;
    const changed = l !== current;
    current = l;
    document.documentElement.lang = l;
    if (persist) {
      use('store').update((s) => {
        s.settings.lang = l;
      });
    }
    if (changed) use('events').emit('lang:change', l);
  }

  return { t, tFor, has, lang, langs, detect, setLang, locale };
});
