/*
  Home data model: reads every optional feature module through P.has() guards so the
  Home view works with any subset of modules present. Each getter returns a small,
  normalised object with a `state` field: 'ok' | 'empty' | 'nolocation' | 'absent' | 'pending' | 'error'.
*/
P.define('home', (use) => {
  const store = use('store');
  const util = use('util');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);

  const SCENARIOS = ['general', 'blackout', 'flood', 'nuclear', 'solar', 'supply', 'winter'];
  const BAND_LEVEL = { low: 'ok', moderate: 'watch', elevated: 'warning', high: 'critical' };
  const LEVELS = ['ok', 'watch', 'warning', 'critical', 'unknown'];
  const resilienceCache = new Map();

  function mod(name) {
    if (!P.has(name)) return null;
    try {
      return P.use(name);
    } catch (err) {
      console.warn(`home: module "${name}" is unavailable`, err);
      return null;
    }
  }

  function call(name, method, ...args) {
    const m = mod(name);
    if (!m || typeof m[method] !== 'function') return { available: false, value: null };
    try {
      return { available: true, value: m[method](...args) };
    } catch (err) {
      console.warn(`home: ${name}.${method}() failed`, err);
      return { available: true, value: null, error: err };
    }
  }

  function categoryIcon(id, fallback) {
    const inv = mod('inventory');
    try {
      return (inv && inv.category(id)?.icon) || fallback;
    } catch {
      return fallback;
    }
  }

  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const level = (l) => (LEVELS.includes(l) ? l : null);

  function tipText(tip) {
    if (!tip) return '';
    if (typeof tip.text === 'string') return tip.text;
    const eng = mod('engine');
    if (tip.key && eng && typeof eng.tipText === 'function') return eng.tipText(tip);
    if (tip.key && i18n.has(tip.key)) return t(tip.key, tip.params);
    if (tip.labelKey && i18n.has(tip.labelKey)) return t(tip.labelKey, tip.params);
    return String(tip.key || '');
  }

  function household(state) {
    const members = state.household?.members || [];
    const pets = state.household?.pets || [];
    const counts = { adults: 0, children: 0, seniors: 0, pets: 0 };
    for (const m of members) {
      if (m.ageGroup === 'senior') counts.seniors += 1;
      else if (['infant', 'child', 'teen'].includes(m.ageGroup)) counts.children += 1;
      else counts.adults += 1;
    }
    for (const p of pets) counts.pets += Math.max(0, num(p.count) ?? 1);
    counts.persons = members.length;
    return counts;
  }

  function official() {
    return use('data').get('official') || {};
  }

  function countryInfo(state) {
    const off = official();
    const code = state.settings.country;
    const fallbackCode = off.fallbackCountry || 'EU';
    const raw = (code && off.countries?.[code]) || off.countries?.[fallbackCode] || null;
    const fallback = off.countries?.[fallbackCode] || null;
    let resolved = null;
    const eng = call('engine', 'country', state);
    if (eng.available && eng.value && typeof eng.value === 'object') resolved = eng.value;
    const pick = (obj) => {
      if (!obj) return null;
      if (typeof obj.days === 'number') return obj.days;
      return num(obj.days?.value) ?? num(obj.days?.min) ?? num(obj.recommendedDays);
    };
    const days = pick(resolved) ?? pick(raw) ?? pick(fallback) ?? 3;
    const authority = resolved?.authority?.url ? resolved.authority : raw?.authority || fallback?.authority || null;
    const lang = i18n.lang();
    const name = code ? regionName(code) : (raw?.name?.[lang] || raw?.name?.en || fallbackCode);
    return { code, hasData: !!(code && off.countries?.[code]), days, authority, name };
  }

  function regionName(code) {
    try {
      return new Intl.DisplayNames([i18n.lang()], { type: 'region' }).of(code) || code;
    } catch {
      return code;
    }
  }

  function scenario(state) {
    const id = state.resilience?.scenario || 'general';
    let label = null;
    let icon = null;
    const list = call('scenarios', 'list');
    if (Array.isArray(list.value)) {
      const hit = list.value.find((s) => s.id === id);
      if (hit?.labelKey && i18n.has(hit.labelKey)) label = t(hit.labelKey);
      icon = hit?.icon || null;
    }
    if (!label) label = t(`home.scenario.${SCENARIOS.includes(id) ? id : 'general'}`);
    return { id, label, icon };
  }

  function resilience(state, onResolved) {
    const loc = state.location?.saved;
    if (!loc || num(loc.lat) == null || num(loc.lon) == null) return { state: 'nolocation' };
    const m = mod('resilience');
    if (!m || typeof m.compute !== 'function') return { state: 'absent' };
    const opts = { scenario: state.resilience?.scenario || 'general', sliders: state.resilience?.sliders || {} };
    const key = JSON.stringify([loc.lat, loc.lon, opts]);
    let out;
    try {
      if (typeof m.latest === 'function' || typeof m.cached === 'function') {
        out = m.latest?.() || m.cached?.(Number(loc.lat), Number(loc.lon), opts.scenario) || null;
        return out && out.band
          ? { state: 'ok', band: out.band, level: BAND_LEVEL[out.band] || 'unknown', completeness: num(out.completeness), raw: out, label: loc.label || '' }
          : { state: 'empty' };
      }
      out = m.compute(Number(loc.lat), Number(loc.lon), opts);
    } catch (err) {
      console.warn('home: resilience.compute() failed', err);
      return { state: 'error' };
    }
    if (out && typeof out.then === 'function') {
      out.then((r) => {
        const prev = resilienceCache.get(key);
        resilienceCache.set(key, r || null);
        if (onResolved && JSON.stringify(prev?.band) !== JSON.stringify(r?.band)) onResolved();
      }).catch((err) => console.warn('home: resilience.compute() rejected', err));
      const cached = resilienceCache.get(key);
      if (!cached) return { state: 'pending' };
      out = cached;
    }
    if (!out || !out.band) return { state: 'empty' };
    return { state: 'ok', band: out.band, level: BAND_LEVEL[out.band] || 'unknown', completeness: num(out.completeness), raw: out, label: loc.label || '' };
  }

  function score(state, ctx) {
    const res = call('engine', 'score', state, ctx);
    if (!res.available) return { state: 'absent' };
    const s = res.value;
    if (!s || num(s.total) == null) return { state: 'error' };
    const total = Math.round(Math.max(0, Math.min(100, Number(s.total))));
    return { state: 'ok', total, level: level(s.status) || scoreLevel(total), lever: s.biggestLever || null, subs: s.subs || [] };
  }

  // One status scale everywhere: the engine's ratio thresholds (fallback mirrors them).
  function statusOf(ratio) {
    const eng = mod('engine');
    if (eng && typeof eng.status === 'function') return eng.status(ratio);
    if (ratio == null || Number.isNaN(Number(ratio))) return 'unknown';
    if (ratio >= 0.9) return 'ok';
    if (ratio >= 0.6) return 'watch';
    if (ratio >= 0.3) return 'warning';
    return 'critical';
  }

  function scoreLevel(total) {
    return statusOf(total == null ? null : total / 100);
  }

  function statusLabel(lvl) {
    return t(`common.status.${level(lvl) || 'unknown'}`);
  }

  function overallLabel(lvl) {
    const eng = mod('engine');
    if (eng && typeof eng.overallLabel === 'function') return eng.overallLabel(lvl);
    return t(`home.score.band.${level(lvl) || 'unknown'}`);
  }

  function trend(state, total) {
    const eng = call('engine', 'trend', state);
    if (eng.available && eng.value != null) {
      const v = eng.value;
      if (typeof v === 'number') return { delta: Math.round(v), since: null };
      if (typeof v === 'object') {
        const delta = num(v.delta ?? v.change ?? v.diff);
        if (delta != null) return { delta: Math.round(delta), since: v.since || v.from || v.date || null };
      }
    }
    const hist = (state.scoreHistory || []).filter((e) => e && e.date && num(e.score) != null)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (total == null || !hist.length) return null;
    const today = util.todayISO();
    const weekAgo = util.todayISO(new Date(Date.now() - 7 * 86400000));
    const older = hist.filter((e) => e.date < today);
    if (!older.length) return null;
    const ref = [...older].reverse().find((e) => e.date <= weekAgo) || older[0];
    return { delta: Math.round(total - Number(ref.score)), since: ref.date };
  }

  function coverage(state) {
    const res = call('engine', 'coverage', state);
    if (!res.available) return { state: 'absent' };
    if (!res.value) return { state: 'error' };
    return { state: 'ok', value: res.value };
  }

  function expiring(state, days = 30) {
    const items = state.inventory?.items || [];
    let list = null;
    const res = call('inventory', 'expiring', state, days);
    if (res.available && Array.isArray(res.value)) list = res.value.map((x) => x.item || x);
    if (!list) list = items.filter((it) => it.expiry && util.daysUntil(it.expiry) != null && util.daysUntil(it.expiry) <= days);
    const rows = list.filter((it) => it && it.expiry)
      .map((it) => ({ item: it, days: util.daysUntil(it.expiry) }))
      .filter((r) => r.days != null)
      .sort((a, b) => a.days - b.days);
    const withExpiry = items.filter((it) => it.expiry).length;
    return { total: items.length, withExpiry, rows, expired: rows.filter((r) => r.days < 0).length };
  }

  function nearest(kind, state) {
    const loc = state.location?.saved;
    if (!loc) return { state: 'nolocation' };
    const res = call('infra', 'nearest', kind);
    if (!res.available) return { state: 'absent' };
    const v = res.value;
    if (!v || num(v.km) == null) return { state: 'empty' };
    return { state: 'ok', name: v.name || '', km: Number(v.km), bearing: num(v.bearingDeg), fetchedAt: v.fetchedAt || null };
  }

  function gNumber(g, kp) {
    if (typeof g === 'number') return g;
    if (typeof g === 'string' && /\d/.test(g)) return Number(g.replace(/\D/g, ''));
    if (kp == null) return null;
    return Math.max(0, Math.min(5, Math.floor(kp) - 4));
  }

  function spaceweather() {
    const res = call('spaceweather', 'status');
    if (!res.available) return { state: 'absent' };
    const v = res.value;
    if (!v || (num(v.kp) == null && v.gScale == null)) return { state: 'empty' };
    const kp = num(v.kp);
    const g = gNumber(v.gScale, kp);
    let lvl = level(v.level);
    if (!lvl) {
      if (g >= 3) lvl = 'critical';
      else if (g >= 1) lvl = 'warning';
      else if (kp != null && kp >= 4) lvl = 'watch';
      else lvl = 'ok';
    }
    const elevated = (g != null && g >= 1) || lvl === 'warning' || lvl === 'critical';
    let word = 'quiet';
    if (g >= 5) word = 'extreme';
    else if (g === 4) word = 'severe';
    else if (g === 3) word = 'strong';
    else if (g === 2) word = 'moderate';
    else if (g === 1) word = 'minor';
    else if (kp != null && kp >= 4) word = 'unsettled';
    return { state: 'ok', kp, g, level: lvl, elevated, word, fetchedAt: v.fetchedAt || null };
  }

  function alerts(state) {
    const res = call('news', 'alerts');
    if (!res.available) return { state: 'absent' };
    if (!state.location?.saved && !state.settings.country) return { state: 'nolocation' };
    const list = Array.isArray(res.value) ? res.value : [];
    const order = ['critical', 'warning', 'watch', 'ok'];
    let top = null;
    for (const a of list) {
      const l = level(a.level) || 'watch';
      if (!top || order.indexOf(l) < order.indexOf(top)) top = l;
    }
    return { state: 'ok', count: list.length, level: list.length ? top : 'ok' };
  }

  const DIALABLE = /^\+?[\d\s*#]{2,}$/;

  // Emergency numbers for the chosen country: { label: '110 / 119', dial: '110' }.
  // 112 is used only when no country is chosen or the country is not in the dataset.
  function emergency(cc) {
    if (P.has('emergency')) {
      try {
        const e = P.use('emergency');
        const label = e.label(cc || null);
        const first = (e.primary(cc || null) || [])[0];
        if (label) return { label: String(label), dial: String(first?.number || label.split('/')[0]).trim() };
      } catch (err) {
        console.warn('home: emergency service failed', err);
      }
    }
    const nums = cc ? official().countries?.[cc]?.emergencyNumbers : null;
    if (!nums) return { label: '112', dial: '112' };
    const ok = (v) => typeof v === 'string' && DIALABLE.test(v.trim());
    let list = ok(nums.general) ? [nums.general] : [...new Set(['police', 'fire', 'ambulance'].map((k) => nums[k]).filter(ok))];
    if (!list.length) list = ['112'];
    return { label: list.join(' / '), dial: list[0].trim() };
  }

  function fallbackNext(state) {
    const items = state.inventory?.items || [];
    const out = [];
    if (!state.household?.members?.length) out.push({ key: 'home.next.household', href: '#/plan/household', icon: 'users' });
    if (!state.location?.saved) out.push({ key: 'home.next.location', action: 'location', icon: 'map-pin' });
    if (!items.some((i) => i.category === 'water' || num(i.litersPerUnit))) out.push({ key: 'home.next.water', href: '#/inventory/items', icon: 'droplet' });
    if (!items.some((i) => i.category === 'food' || num(i.kcalPerUnit))) out.push({ key: 'home.next.food', href: '#/inventory/items', icon: categoryIcon('food', 'utensils') });
    if (!state.plan?.contacts?.length) out.push({ key: 'home.next.contacts', href: '#/plan/family', icon: 'phone' });
    if (!state.plan?.checks?.writtenPlan) out.push({ key: 'home.next.printCard', href: '#/guides/printables', icon: 'printer' });
    return out.slice(0, 3);
  }

  function recommendations(state, ctx, n = 3) {
    const res = call('engine', 'recommendations', state, ctx, n);
    if (res.available && Array.isArray(res.value)) return { state: 'ok', engine: true, tips: res.value.slice(0, n) };
    return { state: res.available ? 'error' : 'absent', engine: false, tips: fallbackNext(state) };
  }

  function installState() {
    const res = call('pwa', 'installState');
    return res.available ? res.value : null;
  }

  function download(obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = util.h('a', { href: url, download: `prepper-backup-${util.todayISO()}.json`, class: 'visually-hidden' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function backup() {
    const ui = use('ui');
    const pwa = mod('pwa');
    if (pwa && typeof pwa.backupNow === 'function') {
      try {
        await pwa.backupNow();
        return;
      } catch (err) {
        console.warn('home: pwa.backupNow() failed, using a plain download', err);
      }
    }
    download(store.exportData());
    ui.toast(t('home.quick.backupDone'), 'ok');
  }

  function openAdd(prefill) {
    const inv = mod('inventory');
    if (inv && typeof inv.openAdd === 'function') {
      try {
        inv.openAdd(prefill);
        return;
      } catch (err) {
        console.warn('home: inventory.openAdd() failed', err);
      }
    }
    use('router').go('#/inventory/items');
  }

  function openScan() {
    const inv = mod('inventory');
    if (inv && typeof inv.openScan === 'function') {
      try {
        inv.openScan();
        return;
      } catch (err) {
        console.warn('home: inventory.openScan() failed', err);
      }
    }
    use('router').go('#/inventory/scan');
  }

  function setLocation() {
    if (P.has('onboarding')) P.use('onboarding').start({ step: 'location' });
    else use('router').go('#/map/index');
  }

  return {
    mod, call, tipText, household, countryInfo, regionName, scenario, resilience, score, scoreLevel, statusOf, statusLabel, overallLabel, trend,
    coverage, expiring, nearest, spaceweather, alerts, emergency, recommendations, installState,
    backup, openAdd, openScan, setLocation, download, categoryIcon,
  };
});
