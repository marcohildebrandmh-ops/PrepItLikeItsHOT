/*
  First-run flow: disclaimer acceptance (mandatory, cannot be dismissed), then four short
  skippable steps: region, household, location, first supplies.
  API: P.use('onboarding').start({ step }) -> Promise resolved when the flow closes.
  `step` ('region' | 'household' | 'location' | 'supplies') opens just that one step.
*/
P.define('onboarding', (use) => {
  const util = use('util');
  const { h } = util;
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const events = use('events');
  const t = (k, p) => i18n.t(k, p);

  const STEPS = ['region', 'household', 'location', 'supplies'];
  const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
  const NOMINATIM_PRIVACY = 'https://osmfoundation.org/wiki/Privacy_Policy';
  const MIN_GAP_MS = 1100;
  const MAX_COUNT = 20;
  const PRESETS = [
    { id: 'water6', category: 'water', icon: 'droplet', quantity: 6, unit: 'l', litersPerUnit: 1 },
    { id: 'water12', category: 'water', icon: 'droplets', quantity: 12, unit: 'l', litersPerUnit: 1 },
    { id: 'rice', category: 'food', icon: 'wheat', quantity: 2, unit: 'kg', kcalPerUnit: 3600 },
    { id: 'cans', category: 'food', icon: 'soup', quantity: 6, unit: 'pcs', kcalPerUnit: 350 },
  ];
  const CHILD = ['infant', 'child', 'teen'];
  const GROUPS = {
    adults: { age: 'adult', test: (m) => m.ageGroup !== 'senior' && !CHILD.includes(m.ageGroup) },
    children: { age: 'child', test: (m) => CHILD.includes(m.ageGroup) },
    seniors: { age: 'senior', test: (m) => m.ageGroup === 'senior' },
  };

  let session = null;
  let lastQueryAt = 0;

  const official = () => use('data').get('official') || {};
  const net = () => use('net');

  function regionName(code) {
    try {
      return new Intl.DisplayNames([i18n.lang()], { type: 'region' }).of(code) || code;
    } catch {
      return code;
    }
  }

  function dataCountries() {
    return Object.keys(official().countries || {}).filter((c) => /^[A-Z]{2}$/.test(c) && c !== 'EU');
  }

  function guessCountry() {
    const list = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
    const known = dataCountries();
    for (const tag of list) {
      const region = String(tag).split('-')[1]?.toUpperCase();
      if (region && known.includes(region)) return region;
    }
    return null;
  }

  function countryData(code) {
    const off = official();
    const own = code ? off.countries?.[code] : null;
    const c = own || off.countries?.[off.fallbackCountry || 'EU'] || null;
    return { authority: c?.authority || null, emergency: emergencyText(own ? code : null) };
  }

  /* "112", or for split systems such as Japan "police 110, fire and ambulance 119". */
  function emergencyText(code) {
    if (!P.has('emergency')) return t('onboarding.emergency', { number: '112' });
    const em = use('emergency');
    const primary = em.primary(code);
    if (primary.length > 1) {
      const nums = Object.fromEntries(em.list(code).map((x) => [x.kind, x.number]));
      if (nums.police && nums.fire && nums.fire === nums.ambulance && nums.police !== nums.fire) {
        return t('onboarding.emergencySplit', { police: nums.police, fire: nums.fire });
      }
    }
    return t('onboarding.emergency', { number: em.label(code) });
  }

  function counts() {
    const s = store.get();
    const members = s.household.members || [];
    const out = {};
    for (const [g, def] of Object.entries(GROUPS)) out[g] = members.filter(def.test).length;
    out.pets = (s.household.pets || []).reduce((sum, p) => sum + Math.max(0, Number(p.count) || 0), 0);
    if (!members.length && !out.pets) out.adults = 1;
    return out;
  }

  function applyHousehold(s, wanted) {
    const members = s.household.members;
    for (const [g, def] of Object.entries(GROUPS)) {
      let diff = wanted[g] - members.filter(def.test).length;
      while (diff > 0) {
        members.push({ id: util.uid('m-'), name: '', ageGroup: def.age, activity: 'moderate', pregnantOrNursing: false, needs: '' });
        diff -= 1;
      }
      while (diff < 0) {
        const idx = members.map(def.test).lastIndexOf(true);
        if (idx < 0) break;
        members.splice(idx, 1);
        diff += 1;
      }
    }
    const pets = s.household.pets;
    let diff = wanted.pets - pets.reduce((sum, p) => sum + Math.max(0, Number(p.count) || 0), 0);
    if (diff > 0) {
      const other = pets.find((p) => p.kind === 'other');
      if (other) other.count = (Number(other.count) || 0) + diff;
      else pets.push({ id: util.uid('pet-'), kind: 'other', count: diff, sizeKg: null, notes: '' });
    }
    for (let i = pets.length - 1; i >= 0 && diff < 0; i -= 1) {
      const take = Math.min(Number(pets[i].count) || 0, -diff);
      pets[i].count = (Number(pets[i].count) || 0) - take;
      diff += take;
      if (pets[i].count <= 0) pets.splice(i, 1);
    }
  }

  function categoryId(want) {
    if (!P.has('inventory')) return want;
    try {
      const cats = P.use('inventory').categories;
      if (!Array.isArray(cats) || !cats.length) return want;
      const hit = cats.find((c) => c.id === want) || cats.find((c) => String(c.id).includes(want));
      return hit ? hit.id : want;
    } catch {
      return want;
    }
  }

  function presetText(p) {
    const params = {
      volume: util.fmtVolume(p.quantity),
      mass: util.fmtMass(p.quantity),
      count: p.quantity,
      kcal: util.fmtNumber(p.kcalPerUnit ? p.kcalPerUnit * p.quantity : 0),
      each: util.fmtNumber(p.kcalPerUnit || 0),
    };
    return {
      name: t(`onboarding.supplies.presets.${p.id}.name`),
      amount: t(`onboarding.supplies.presets.${p.id}.amount`, params),
      note: t(`onboarding.supplies.presets.${p.id}.note`, params),
    };
  }

  function makeItem(p) {
    const now = new Date().toISOString();
    return {
      id: util.uid('it-'), name: presetText(p).name, category: categoryId(p.category), quantity: p.quantity, unit: p.unit,
      kcalPerUnit: p.kcalPerUnit ?? null, litersPerUnit: p.litersPerUnit ?? null, whPerUnit: null, expiry: null,
      location: '', barcode: null, notes: '', addedAt: now, updatedAt: now,
    };
  }

  function saveLocation(loc) {
    const saved = { lat: util.round(loc.lat, 2), lon: util.round(loc.lon, 2), label: loc.label, countryCode: loc.countryCode || null, setAt: new Date().toISOString() };
    store.update((s) => {
      s.location.saved = saved;
      if (!s.settings.country && saved.countryCode && dataCountries().includes(saved.countryCode)) s.settings.country = saved.countryCode;
    });
    events.emit('location:change', saved);
    return saved;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function searchPlaces(q) {
    const granted = await net().consent.ask('nominatim', {
      provider: 'OpenStreetMap Nominatim',
      dataSent: t('onboarding.location.consentData'),
      privacyUrl: NOMINATIM_PRIVACY,
    });
    if (!granted) return { denied: true };
    const wait = lastQueryAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastQueryAt = Date.now();
    const url = `${NOMINATIM}?format=jsonv2&q=${encodeURIComponent(q)}&limit=5&addressdetails=1&accept-language=${encodeURIComponent(i18n.lang())}`;
    const res = await net().fetchJSON(url, { timeout: 12000, layerId: 'nominatim', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (!res.ok) return { error: res.error };
    const list = Array.isArray(res.data) ? res.data : [];
    return {
      results: list.map((r) => ({
        lat: Number(r.lat), lon: Number(r.lon),
        label: util.stripText(r.display_name || r.name || '', 140),
        countryCode: typeof r.address?.country_code === 'string' ? r.address.country_code.toUpperCase() : null,
      })).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon) && r.label),
    };
  }

  /* ---------- flow ---------- */

  function start({ step, auto = false } = {}) {
    if (session) return session.promise;
    const s = store.get().settings;
    const needsDisclaimer = !s.disclaimerAcceptedAt;
    let steps = STEPS;
    if (step && STEPS.includes(step)) steps = [step];
    else if (auto && s.onboardingDone) steps = [];
    if (!needsDisclaimer && !steps.length) return Promise.resolve();

    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    session = {
      promise, resolve, steps, single: steps.length === 1 && !!step,
      stage: needsDisclaimer ? 'disclaimer' : 0,
      accepted: false,
      draft: {
        country: s.country || guessCountry() || '',
        counts: counts(),
        presets: new Set(),
        query: '',
        results: null,
        picked: null,
        message: null,
        busy: false,
      },
      offLang: null,
      closing: false,
    };
    open();
    return promise;
  }

  function open() {
    const dlg = h('dialog', { class: 'onb', 'aria-labelledby': 'onb-title', 'aria-describedby': 'onb-lede' });
    session.dlg = dlg;
    dlg.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (session && session.stage !== 'disclaimer') dismiss();
    });
    dlg.addEventListener('cancel', (e) => e.preventDefault());
    dlg.addEventListener('close', () => {
      if (!session || session.closing) return;
      if (session.stage === 'disclaimer') dlg.showModal();
      else dismiss();
    });
    session.offLang = events.on('lang:change', () => paint({ keepFocus: true }));
    document.body.appendChild(dlg);
    dlg.showModal();
    paint({ focusHeading: true });
  }

  function finish(message, after) {
    if (!session) return;
    const { dlg, resolve, offLang } = session;
    session.closing = true;
    offLang?.();
    session = null;
    if (dlg.open) dlg.close();
    dlg.remove();
    if (message) ui.toast(message, 'ok');
    resolve();
    if (typeof after === 'function') after();
  }

  function markDone(extra) {
    store.update((s) => {
      s.settings.onboardingDone = true;
      extra?.(s);
    });
  }

  function dismiss() {
    if (!session || session.stage === 'disclaimer') return;
    const single = session.single;
    markDone();
    finish(single ? null : t('onboarding.closed'));
  }

  function go(stage) {
    session.stage = stage;
    session.draft.message = null;
    paint({ focusHeading: true });
  }

  function next() {
    const idx = session.stage;
    if (idx + 1 < session.steps.length) go(idx + 1);
    else complete();
  }

  function complete(after) {
    const picked = PRESETS.filter((p) => session.draft.presets.has(p.id));
    const single = session.single;
    markDone((s) => {
      for (const p of picked) s.inventory.items.push(makeItem(p));
    });
    let msg = t('onboarding.done');
    if (single) msg = null;
    else if (picked.length) msg = t('onboarding.doneWithItems', { count: picked.length });
    finish(msg, after || (single ? null : () => use('router').go('#/home')));
  }

  function acceptDisclaimer() {
    store.update((s) => {
      s.settings.disclaimerAcceptedAt = new Date().toISOString();
    });
    if (session.steps.length) go(0);
    else finish(null);
  }

  /* ---------- rendering ---------- */

  function paint({ focusHeading = false, keepFocus = false } = {}) {
    if (!session) return;
    const { dlg, stage } = session;
    const active = document.activeElement;
    const key = keepFocus && dlg.contains(active) ? active.closest('[data-k]')?.dataset.k : null;
    const isDisc = stage === 'disclaimer';
    const stepId = isDisc ? 'disclaimer' : session.steps[stage];
    const view = isDisc ? disclaimerView() : VIEWS[stepId]();
    const total = session.steps.length;
    const progressText = isDisc ? t('onboarding.disclaimer.kicker') : (total > 1 ? t('onboarding.progress', { n: stage + 1, total }) : t('onboarding.single'));

    const top = h('header', { class: 'onb-top' },
      h('p', { class: 'onb-brand' }, h('span', { class: 'onb-brand-word' }, 'PREPPER'), h('span', { class: 'onb-brand-dot', 'aria-hidden': 'true' })),
      stepId === 'region' ? null : langControl(),
      isDisc ? null : ui.button({ icon: 'x', label: t('onboarding.close'), variant: 'ghost', iconOnly: true, onClick: dismiss, cls: 'onb-close', attrs: { 'data-k': 'close' } }));

    const steps = !isDisc && total > 1
      ? h('ol', { class: 'onb-steps', 'aria-label': t('onboarding.progressLabel') }, session.steps.map((id, i) => h('li', {
        class: ['onb-step', i < stage && 'is-done', i === stage && 'is-current'],
        'aria-current': i === stage ? 'step' : null,
      }, h('span', { class: 'onb-step-num', 'aria-hidden': 'true' }, String(i + 1)), h('span', { class: 'onb-step-label' }, t(`onboarding.steps.${id}`)))))
      : null;

    const heading = h('h2', { class: 'onb-title', id: 'onb-title', tabindex: '-1' }, view.title);
    const body = h('div', { class: 'onb-body' },
      h('p', { class: 'kicker onb-kicker' }, progressText),
      heading,
      view.lede ? h('p', { class: 'onb-lede', id: 'onb-lede' }, view.lede) : null,
      h('div', { class: 'onb-content' }, view.content));

    const announcer = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
    dlg.replaceChildren(h('div', { class: ['onb-frame', isDisc && 'is-disclaimer'] }, top, steps, body, h('footer', { class: 'onb-actions' }, view.actions), announcer));
    if (focusHeading) {
      heading.focus({ preventScroll: true });
      body.scrollTop = 0;
      setTimeout(() => { announcer.textContent = `${progressText}: ${view.title}`; }, 60);
    } else if (key) {
      dlg.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
    }
  }

  function langControl() {
    const id = 'onb-lang';
    return h('div', { class: 'onb-lang' },
      h('label', { class: 'visually-hidden', for: id }, t('onboarding.language')),
      ui.icon('languages', { size: 18, cls: 'onb-lang-icon' }),
      h('select', {
        id, class: 'select onb-lang-select', dataset: { k: 'lang' },
        on: { change: (e) => i18n.setLang(e.currentTarget.value) },
      }, i18n.langs.map((l) => h('option', { value: l, selected: l === i18n.lang(), lang: l }, i18n.tFor(l, `shell.langNames.${l}`)))));
  }

  function authorityLine(code) {
    const cd = countryData(code);
    const where = code ? regionName(code) : t('onboarding.region.euName');
    return h('p', { class: 'onb-authority' },
      ui.icon('landmark', { size: 18, cls: 'onb-authority-icon' }),
      h('span', null,
        h('span', { class: 'onb-authority-label' }, t('onboarding.authority', { country: where })), ' ',
        cd.authority ? ui.externalLink(cd.authority.url, cd.authority.name) : h('span', null, t('onboarding.authorityNone')),
        h('span', { class: 'onb-authority-sos' }, ' · ', cd.emergency)));
  }

  function disclaimerView() {
    const text = i18n.has('settings.about.disclaimer') ? t('settings.about.disclaimer') : t('onboarding.disclaimer.fallback');
    const accept = ui.button({
      icon: 'check', label: t('onboarding.disclaimer.accept'), variant: 'primary', disabled: !session.accepted,
      onClick: acceptDisclaimer, attrs: { 'data-k': 'accept' },
    });
    const box = h('input', {
      type: 'checkbox', class: 'check', id: 'onb-accept', checked: session.accepted, dataset: { k: 'accept-box' },
      on: {
        change: (e) => {
          session.accepted = e.currentTarget.checked;
          accept.disabled = !session.accepted;
        },
      },
    });
    return {
      title: t('onboarding.disclaimer.title'),
      lede: t('onboarding.disclaimer.lede'),
      content: [
        h('div', { class: 'onb-disclaimer', lang: i18n.lang() }, h('p', null, text)),
        authorityLine(session.draft.country || null),
      ],
      actions: [
        h('div', { class: 'onb-accept' }, box, h('label', { for: 'onb-accept' }, t('onboarding.disclaimer.checkbox'))),
        h('span', { class: 'onb-actions-note' }, t('onboarding.disclaimer.required')),
        accept,
      ],
    };
  }

  function stepActions({ nextLabel, nextIcon = 'arrow-right', onNext = next, skipLabel, extra } = {}) {
    const first = session.stage === 0;
    const last = session.stage === session.steps.length - 1;
    return [
      !first ? ui.button({ icon: 'chevron-left', label: t('onboarding.back'), variant: 'ghost', onClick: () => go(session.stage - 1), attrs: { 'data-k': 'back' } }) : null,
      h('span', { class: 'onb-actions-spacer' }),
      extra || null,
      session.single ? null : ui.button({ label: skipLabel || t('onboarding.skip'), variant: 'ghost', onClick: () => {
          if (session.steps[session.stage] === 'region' && session.draft.country && !store.get().settings.country) {
            const keep = session.draft.country;
            store.update((s) => {
              s.settings.country = keep;
            });
          }
          if (!last) return go(session.stage + 1);
          session.draft.presets.clear();
          return complete();
        }, attrs: { 'data-k': 'skip' } }),
      ui.button({
        icon: last ? 'check' : nextIcon, label: nextLabel || (last ? t(session.single ? 'onboarding.doneButton' : 'onboarding.finish') : t('onboarding.next')),
        variant: 'primary', onClick: onNext, attrs: { 'data-k': 'next' },
      }),
    ];
  }

  function regionView() {
    const d = session.draft;
    const codes = dataCountries().sort((a, b) => regionName(a).localeCompare(regionName(b), i18n.locale()));
    const authority = h('div', { class: 'onb-authority-slot' }, authorityLine(d.country || null));
    const langOpts = i18n.langs.map((l) => [l, i18n.tFor(l, `shell.langNames.${l}`)]);
    return {
      title: t('onboarding.region.title'),
      lede: t('onboarding.region.lede'),
      content: [
        h('div', { class: 'onb-fields' },
          ui.field({ type: 'select', id: 'onb-region-lang', label: t('onboarding.language'), value: i18n.lang(), options: langOpts, attrs: { 'data-k': 'region-lang' }, onInput: (v) => i18n.setLang(v) }),
          ui.field({
            type: 'select', id: 'onb-country', label: t('onboarding.region.country'), value: d.country,
            hint: t('onboarding.region.countryHint'), attrs: { 'data-k': 'country' },
            options: [...codes.map((c) => [c, regionName(c)]), ['', t('onboarding.region.other')]],
            onInput: (v) => {
              d.country = v;
              authority.replaceChildren(authorityLine(v || null));
            },
          })),
        authority,
      ],
      actions: stepActions({
        onNext: () => {
          store.update((s) => {
            s.settings.country = d.country || null;
          });
          next();
        },
      }),
    };
  }

  function counter(key, icon) {
    const d = session.draft;
    const labelId = `onb-c-${key}`;
    const out = h('output', { class: 'onb-counter-value num', 'aria-live': 'polite', id: `${labelId}-v` }, String(d.counts[key]));
    const set = (v) => {
      d.counts[key] = Math.max(0, Math.min(MAX_COUNT, v));
      out.textContent = String(d.counts[key]);
      minus.disabled = d.counts[key] <= 0;
      plus.disabled = d.counts[key] >= MAX_COUNT;
    };
    const minus = ui.button({ icon: 'minus', label: t(`onboarding.household.less.${key}`), iconOnly: true, onClick: () => set(d.counts[key] - 1), attrs: { 'data-k': `${key}-minus` } });
    const plus = ui.button({ icon: 'plus', label: t(`onboarding.household.more.${key}`), iconOnly: true, onClick: () => set(d.counts[key] + 1), attrs: { 'data-k': `${key}-plus` } });
    minus.disabled = d.counts[key] <= 0;
    plus.disabled = d.counts[key] >= MAX_COUNT;
    return h('li', { class: 'onb-counter-item' }, h('div', { class: 'onb-counter', role: 'group', 'aria-labelledby': labelId },
      ui.icon(icon, { size: 22, cls: 'onb-counter-icon' }),
      h('span', { class: 'onb-counter-text' },
        h('span', { class: 'onb-counter-label', id: labelId }, t(`onboarding.household.groups.${key}`)),
        h('span', { class: 'onb-counter-hint' }, t(`onboarding.household.hints.${key}`))),
      h('span', { class: 'onb-stepper' }, minus, out, plus)));
  }

  function householdView() {
    return {
      title: t('onboarding.household.title'),
      lede: t('onboarding.household.lede'),
      content: [
        h('ul', { class: 'onb-counters' }, counter('adults', 'user'), counter('children', 'baby'), counter('seniors', 'users'), counter('pets', 'paw-print')),
        h('p', { class: 'hint' }, t('onboarding.household.refine')),
      ],
      actions: stepActions({
        onNext: () => {
          const wanted = { ...session.draft.counts };
          store.update((s) => applyHousehold(s, wanted));
          next();
        },
      }),
    };
  }

  function locationView() {
    const d = session.draft;
    const saved = store.get().location.saved;
    const input = h('input', {
      id: 'onb-place', class: 'input', type: 'search', value: d.query, autocomplete: 'off', enterkeyhint: 'search',
      'aria-describedby': 'onb-place-hint', dataset: { k: 'place' },
      on: { input: (e) => { d.query = e.currentTarget.value; } },
    });
    const searchBtn = ui.button({ icon: 'search', label: d.busy ? t('onboarding.location.searching') : t('onboarding.location.search'), type: 'submit', disabled: d.busy, attrs: { 'data-k': 'search' } });
    const form = h('form', {
      class: 'onb-search', role: 'search',
      on: {
        submit: (e) => {
          e.preventDefault();
          runSearch();
        },
      },
    },
    h('label', { class: 'label', for: 'onb-place' }, t('onboarding.location.label')),
    h('div', { class: 'onb-search-row' }, input, searchBtn),
    h('p', { class: 'hint', id: 'onb-place-hint' }, t('onboarding.location.privacy')));

    const status = h('div', { class: 'onb-results', 'aria-live': 'polite' });
    if (d.message) {
      status.appendChild(h('p', { class: ['onb-msg', `is-${d.message.level}`] }, ui.icon(ui.STATUS_ICON[d.message.level] || 'info', { size: 18 }), h('span', null, d.message.text)));
    }
    if (Array.isArray(d.results) && d.results.length) {
      status.appendChild(h('fieldset', { class: 'onb-result-list' },
        h('legend', { class: 'label' }, t('onboarding.location.pick')),
        d.results.map((r, i) => {
          const id = `onb-r-${i}`;
          return h('div', { class: 'onb-result' },
            h('input', {
              type: 'radio', name: 'onb-result', id, class: 'check', checked: d.picked === i, dataset: { k: id },
              on: { change: () => pick(i) },
            }),
            h('label', { for: id }, r.label));
        })));
    }

    const geo = 'geolocation' in navigator
      ? h('div', { class: 'onb-geo' },
        h('p', { class: 'onb-or' }, h('span', null, t('onboarding.location.or'))),
        ui.button({ icon: 'locate-fixed', label: t('onboarding.location.useDevice'), onClick: useDevice, attrs: { 'data-k': 'geo' } }),
        h('p', { class: 'hint' }, t('onboarding.location.deviceHint')))
      : null;

    return {
      title: t('onboarding.location.title'),
      lede: t('onboarding.location.lede'),
      content: [
        saved && d.message?.level !== 'ok' ? h('p', { class: 'onb-saved' }, ui.icon('map-pin', { size: 18 }), h('span', null, h('span', { class: 'onb-saved-label' }, t('onboarding.location.saved')), ' ', saved.label)) : null,
        form, status, geo,
      ],
      actions: stepActions({}),
    };
  }

  function pick(i) {
    const d = session.draft;
    const r = d.results?.[i];
    if (!r) return;
    d.picked = i;
    saveLocation(r);
    d.message = { level: 'ok', text: t('onboarding.location.savedMsg', { place: r.label }) };
    paint({ keepFocus: true });
  }

  async function runSearch() {
    const d = session?.draft;
    if (!d || d.busy) return;
    const q = d.query.trim();
    if (q.length < 2) {
      d.message = { level: 'watch', text: t('onboarding.location.tooShort') };
      paint({ keepFocus: true });
      return;
    }
    d.busy = true;
    d.message = null;
    paint({ keepFocus: true });
    let out;
    try {
      out = await searchPlaces(q);
    } finally {
      d.busy = false;
    }
    if (!session || session.draft !== d) return;
    d.results = null;
    d.picked = null;
    if (out.denied) d.message = { level: 'watch', text: t('onboarding.location.consentDenied') };
    else if (out.error) d.message = { level: 'warning', text: net().errorText(out.error) };
    else if (!out.results.length) d.message = { level: 'watch', text: t('onboarding.location.noResults') };
    else d.results = out.results;
    paint({ keepFocus: true });
  }

  function useDevice() {
    const d = session.draft;
    d.message = { level: 'info', text: t('onboarding.location.locating') };
    paint({ keepFocus: true });
    navigator.geolocation.getCurrentPosition((pos) => {
      if (!session || session.draft !== d) return;
      /* about 1 km: enough for every feature, and less precise data leaves the device */
      const lat = util.round(pos.coords.latitude, 2);
      const lon = util.round(pos.coords.longitude, 2);
      const label = t('onboarding.location.deviceLabel', { coords: util.fmtCoords(lat, lon, 2) });
      saveLocation({ lat, lon, label, countryCode: store.get().settings.country || null });
      d.results = null;
      d.message = { level: 'ok', text: t('onboarding.location.savedMsg', { place: label }) };
      paint({ keepFocus: true });
    }, (err) => {
      if (!session || session.draft !== d) return;
      const kind = err?.code === 1 ? 'denied' : err?.code === 3 ? 'timeout' : 'unavailable';
      d.message = { level: 'warning', text: t(`onboarding.location.geo.${kind}`) };
      paint({ keepFocus: true });
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  }

  function suppliesView() {
    const d = session.draft;
    const inv = P.has('inventory') ? P.use('inventory') : null;
    const canAdd = inv && typeof inv.openAdd === 'function';
    return {
      title: t('onboarding.supplies.title'),
      lede: t('onboarding.supplies.lede'),
      content: [
        h('ul', { class: 'onb-presets' }, PRESETS.map((p) => {
          const txt = presetText(p);
          const on = d.presets.has(p.id);
          return h('li', null, h('button', {
            type: 'button', class: ['onb-preset', on && 'is-on'], 'aria-pressed': String(on), dataset: { k: `preset-${p.id}` },
            on: {
              click: (e) => {
                if (d.presets.has(p.id)) d.presets.delete(p.id);
                else d.presets.add(p.id);
                const now = d.presets.has(p.id);
                e.currentTarget.setAttribute('aria-pressed', String(now));
                e.currentTarget.classList.toggle('is-on', now);
              },
            },
          },
          ui.icon(p.icon, { size: 22, cls: 'onb-preset-icon' }),
          h('span', { class: 'onb-preset-text' },
            h('span', { class: 'onb-preset-name' }, txt.name, ' ', h('span', { class: 'onb-preset-amount' }, txt.amount)),
            h('span', { class: 'onb-preset-note' }, txt.note)),
          h('span', { class: 'onb-preset-check', 'aria-hidden': 'true' }, ui.icon('check', { size: 16 }))));
        })),
        h('p', { class: 'hint' }, t('onboarding.supplies.hint')),
      ],
      actions: stepActions({
        skipLabel: t('onboarding.supplies.later'),
        onNext: () => complete(),
        extra: canAdd ? ui.button({ icon: 'plus', label: t('onboarding.supplies.other'), variant: 'ghost', onClick: () => complete(() => inv.openAdd()), attrs: { 'data-k': 'other' } }) : null,
      }),
    };
  }

  const VIEWS = { region: regionView, household: householdView, location: locationView, supplies: suppliesView };

  return { start, isOpen: () => !!session, steps: STEPS.slice() };
});

P.define('boot:onboarding', (use) => ({
  order: 20,
  run() {
    const s = use('store').get().settings;
    if (!s.disclaimerAcceptedAt || !s.onboardingDone) use('onboarding').start({ auto: true });
  },
}));
