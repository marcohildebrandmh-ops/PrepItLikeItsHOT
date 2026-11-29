P.define('section:plan', (use) => {
  const { h, clear, fmtNumber, fmtVolume, fmtMass, fmtDate, debounce, uid } = use('util');
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const events = use('events');
  const engine = use('engine');
  const t = (k, p) => i18n.t(k, p);

  const AGE_GROUPS = ['infant', 'child', 'teen', 'adult', 'senior'];
  const ACTIVITIES = ['low', 'moderate', 'high'];
  const PET_KINDS = ['dog', 'cat', 'small', 'bird', 'livestock', 'other'];
  const PREGNANCY = ['none', 'pregnant_t2', 'pregnant_t3', 'nursing_0_6', 'nursing_7_12'];
  const LB_PER_KG = 2.20462;
  const PET_ICON = { dog: 'dog', cat: 'cat', bird: 'bird', small: 'paw-print', livestock: 'paw-print', other: 'paw-print' };
  const SUB_ICON = {
    water: 'droplet', food: categoryIcon('food', 'utensils'), heat: categoryIcon('heating', 'heater'), power: categoryIcon('power', 'battery-charging'), light: 'flashlight', comms: 'radio',
    medical: 'briefcase-medical', docs: 'file-text', plan: 'clipboard-list', community: 'handshake', location: 'map-pin', selfProtection: 'shield',
  };
  const MEETING_KINDS = ['near', 'outside', 'out-of-area'];
  const CHECKS = ['writtenPlan', 'practiced', 'documentsCopied', 'cashReserve', 'radioKnown', 'neighborContact'];
  const SCENARIOS = ['general', 'blackout', 'flood', 'nuclear', 'solar', 'supply', 'winter'];
  const SCENARIO_FOCUS = {
    general: ['water', 'food', 'plan'],
    blackout: ['light', 'power', 'comms', 'docs', 'heat'],
    flood: ['plan', 'docs', 'water', 'medical'],
    nuclear: ['water', 'food', 'comms', 'medical'],
    solar: ['power', 'comms', 'light', 'docs'],
    supply: ['food', 'water', 'medical', 'community'],
    winter: ['heat', 'power', 'food', 'community'],
  };

  /* ---------- shared helpers ---------- */

  function categoryIcon(id, fallback) {
    if (!P.has('inventory')) return fallback;
    try {
      return P.use('inventory').category(id)?.icon || fallback;
    } catch {
      return fallback;
    }
  }

  const imperial = () => state().settings?.units === 'imperial';
  // A static "how this is calculated" block inside an accordion: never nest accordions.
  const howStatic = (opts) => (ui.howBlock || ui.howCalculated)(opts);
  const fmtFormula = (f) => t(f.key, engine.fmtParams(f.params || {}));

  const state = () => store.get();
  const ctxOf = (s) => engine.context(s);
  const saved = () => ui.toast(t('plan.common.saved'), 'ok', { timeout: 1600 });

  function floor1(d) {
    return Math.floor(d * 10 + 1e-9) / 10;
  }

  function fmtDays(d) {
    if (d == null || Number.isNaN(d)) return '–';
    return fmtNumber(floor1(d), { maximumFractionDigits: 1 });
  }

  function daysText(d) {
    if (d == null) return t('plan.common.notRecorded');
    const v = floor1(d);
    return t('plan.common.days', { count: v, n: fmtNumber(v, { maximumFractionDigits: 1 }) });
  }

  const kcalText = (k) => t('plan.common.kcal', { n: fmtNumber(Math.round(k)) });
  const whText = (w) => t('plan.common.wh', { n: fmtNumber(Math.round(w)) });
  const pct = (r) => (r == null ? '–' : `${fmtNumber(Math.round(r * 100))} %`);

  function countryName(c) {
    const code = c.requested || c.code;
    const lang = i18n.lang();
    if (c.matched && c.name && c.name[lang]) return c.name[lang];
    if (code === 'EU') return c.name?.[lang] || 'EU';
    try {
      return new Intl.DisplayNames([lang], { type: 'region' }).of(code) || code;
    } catch {
      return code;
    }
  }

  function srcLink(id) {
    const s = engine.source(id);
    return s ? ui.externalLink(s.url, s.title) : null;
  }

  function onState(keys, fn) {
    const wrapped = debounce(fn, 60);
    const off = events.on('state:change', (changed) => {
      if ((changed || []).some((k) => keys.includes(k))) wrapped();
    });
    return () => {
      wrapped.cancel();
      off();
    };
  }

  function statusFor(ratio) {
    return engine.status(ratio);
  }

  function statusText(level) {
    return engine.statusLabel(level);
  }

  function row({ icon, title, meta = [], tags = [], actions = [], cls }) {
    return h('li', { class: ['pl-row', cls] },
      icon ? h('span', { class: 'pl-row-icon' }, ui.icon(icon, { size: 20 })) : null,
      h('div', { class: 'pl-row-main' },
        h('p', { class: 'pl-row-title' }, title),
        meta.length ? h('p', { class: 'pl-row-meta' }, meta.filter(Boolean).join(' · ')) : null,
        tags.length ? h('p', { class: 'pl-row-tags' }, tags) : null),
      actions.length ? h('div', { class: 'pl-row-actions' }, actions) : null);
  }

  function countryNote(c) {
    const name = countryName(c);
    const d = c.days;
    const lines = [];
    if (c.unknownCountry) lines.push(t('engine.country.unknownCountry', { country: name }));
    else if (c.fallback) lines.push(t('engine.country.fallback'));
    const daysValue = t('plan.common.days', { count: d.value, n: fmtNumber(d.value) });
    if (d.from === 'country') lines.push(t('engine.country.recommends', { authority: c.authority?.name || name, days: d.value }));
    else if (d.from === 'eu' && !engine.isEuMember(c.code)) lines.push(t('engine.country.derivedDefault', { country: name, value: daysValue }));
    else if (d.from === 'eu') lines.push(t('engine.country.derivedEu', { country: name, value: daysValue }));
    else lines.push(t('engine.country.derivedMedian', { country: name, value: t('plan.common.days', { count: d.value, n: fmtNumber(d.value) }), n: d.medianOf }));
    const w = c.waterLPerPersonDay;
    if (w.from === 'eu') lines.push(t('plan.household.waterDerivedEu', { country: name, value: fmtVolume(w.value) }));
    else if (w.from === 'median' && c.code === 'EU') lines.push(t('plan.household.waterDerivedEuOnly', { value: fmtVolume(w.value), n: w.medianOf }));
    else if (w.from === 'median') lines.push(t('plan.household.waterDerivedMedian', { country: name, value: fmtVolume(w.value), n: w.medianOf }));
    if (d.range.min != null) lines.push(t('engine.country.range', { min: d.range.min, max: d.range.max, n: d.range.countries }));
    return lines;
  }

  /* ---------- household tab ---------- */

  function memberTitle(m, i) {
    const name = String(m.name || '').trim();
    return name || t('plan.household.memberN', { n: i + 1, group: t(`plan.ageGroups.${m.ageGroup || 'adult'}`) });
  }

  function memberModal(existing) {
    const draft = { ageGroup: 'adult', activity: 'moderate', name: '', needs: '', ...(existing || {}) };
    draft.pregnancy = engine.pregnancyOf({ ...draft, ageGroup: 'adult' });
    const preg = ui.field({
      type: 'select', id: 'pl-m-preg', label: t('plan.household.pregnancy'), value: draft.pregnancy, hint: t('plan.household.pregnancyHint'),
      options: PREGNANCY.map((k) => [k, t(`plan.household.pregnancyStages.${k}`)]), onInput: (v) => { draft.pregnancy = v; },
    });
    const showPreg = () => { preg.hidden = !['teen', 'adult'].includes(draft.ageGroup); };
    showPreg();
    const body = h('div', { class: 'pl-form' },
      ui.field({ id: 'pl-m-name', label: t('plan.household.name'), value: draft.name, hint: t('plan.household.nameHint'), autocomplete: 'off', onInput: (v) => { draft.name = v; } }),
      ui.field({ type: 'select', id: 'pl-m-age', label: t('plan.household.ageGroup'), value: draft.ageGroup, options: AGE_GROUPS.map((g) => [g, t(`plan.ageGroups.${g}`)]), onInput: (v) => { draft.ageGroup = v; showPreg(); } }),
      ui.field({ type: 'select', id: 'pl-m-act', label: t('plan.household.activity'), value: draft.activity, hint: t('plan.household.activityHint'), options: ACTIVITIES.map((a) => [a, t(`plan.activities.${a}`)]), onInput: (v) => { draft.activity = v; } }),
      preg,
      ui.field({ type: 'textarea', id: 'pl-m-needs', label: t('plan.household.needs'), value: draft.needs, hint: t('plan.household.needsHint'), attrs: { rows: 3 }, onInput: (v) => { draft.needs = v; } }));
    ui.modal({
      title: existing ? t('plan.household.editMember') : t('plan.household.addMember'),
      body,
      actions: [
        { label: t('common.actions.cancel'), variant: 'ghost' },
        {
          label: t('common.actions.save'), variant: 'primary', icon: 'check',
          onClick: () => {
            const m = {
              id: draft.id || uid('m-'), name: String(draft.name || '').trim(), ageGroup: draft.ageGroup, activity: draft.activity,
              pregnancy: ['teen', 'adult'].includes(draft.ageGroup) && PREGNANCY.includes(draft.pregnancy) ? draft.pregnancy : 'none', needs: String(draft.needs || '').trim(),
            };
            m.pregnantOrNursing = m.pregnancy !== 'none';
            store.update((s) => {
              const list = s.household.members;
              const i = list.findIndex((x) => x.id === m.id);
              if (i >= 0) list[i] = { ...list[i], ...m };
              else list.push(m);
            });
            saved();
          },
        },
      ],
    });
  }

  function petModal(existing) {
    const draft = { kind: 'dog', count: 1, sizeKg: null, waterLPerDay: null, notes: '', ...(existing || {}) };
    const imp = imperial();
    const GAL_PER_L = 0.264172;
    const toShown = (v, f) => (v == null || v === '' ? null : Math.round(Number(v) * f * 100) / 100);
    draft.sizeShown = toShown(draft.sizeKg, imp ? LB_PER_KG : 1);
    draft.waterShown = toShown(draft.waterLPerDay, imp ? GAL_PER_L : 1);
    const body = h('div', { class: 'pl-form' },
      ui.field({ type: 'select', id: 'pl-p-kind', label: t('plan.household.petKind'), value: draft.kind, options: PET_KINDS.map((k) => [k, t(`plan.petKinds.${k}`)]), onInput: (v) => { draft.kind = v; } }),
      ui.field({ type: 'number', id: 'pl-p-count', label: t('plan.household.petCount'), value: draft.count, min: 1, max: 999, step: 1, onInput: (v) => { draft.count = v; } }),
      ui.field({ type: 'number', id: 'pl-p-size', label: t(imp ? 'plan.household.petSizeLb' : 'plan.household.petSize'), value: draft.sizeShown, min: 0, step: 0.1, onInput: (v) => { draft.sizeShown = v; } }),
      ui.field({ type: 'number', id: 'pl-p-water', label: t(imp ? 'plan.household.petWaterGal' : 'plan.household.petWater'), value: draft.waterShown, min: 0, step: imp ? 0.01 : 0.1, hint: t('plan.household.petWaterHint'), onInput: (v) => { draft.waterShown = v; } }));
    ui.modal({
      title: existing ? t('plan.household.editPet') : t('plan.household.addPet'),
      body,
      actions: [
        { label: t('common.actions.cancel'), variant: 'ghost' },
        {
          label: t('common.actions.save'), variant: 'primary', icon: 'check',
          onClick: () => {
            const n = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Math.max(0, Number(v)));
            const back = (v, f) => (n(v) == null ? null : Math.round((n(v) / f) * 1000) / 1000);
            const p = {
              id: draft.id || uid('p-'), kind: draft.kind, count: Math.max(1, Math.round(n(draft.count) || 1)),
              sizeKg: back(draft.sizeShown, imp ? LB_PER_KG : 1), waterLPerDay: back(draft.waterShown, imp ? GAL_PER_L : 1), notes: draft.notes || '',
            };
            store.update((s) => {
              const list = s.household.pets;
              const i = list.findIndex((x) => x.id === p.id);
              if (i >= 0) list[i] = { ...list[i], ...p };
              else list.push(p);
            });
            saved();
          },
        },
      ],
    });
  }

  async function removeEntry(kind, item, title) {
    const ok = await ui.confirm({
      title: t('plan.common.removeTitle'), text: t('plan.common.removeText', { name: title }),
      confirmLabel: t('common.actions.delete'), danger: true, icon: 'trash-2',
    });
    if (!ok) return;
    store.update((s) => {
      s.household[kind] = s.household[kind].filter((x) => x.id !== item.id);
    });
  }

  function headline(s, cov, c) {
    const rec = cov.recommendedDays;
    const fig = (id, icon, days, href, notRecordedKey) => {
      const recorded = days != null;
      return ui.kpi({
        icon, label: t(`plan.household.fig.${id}`),
        value: recorded ? fmtDays(days) : '–',
        unit: recorded ? t('plan.common.daysUnit', { count: floor1(days) }) : null,
        sub: recorded ? t('plan.household.ofRecommended', { rec: t('plan.common.days', { count: rec, n: fmtNumber(rec) }) }) : t(notRecordedKey),
        status: recorded ? statusFor(Math.min(1, days / rec)) : 'unknown',
        href,
      });
    };
    const heatHas = cov.heatRecorded;
    const figures = h('div', { class: 'kpi-list pl-figures' },
      fig('food', categoryIcon('food', 'utensils'), cov.foodDays, '#/inventory/items', 'plan.household.notRecorded'),
      fig('water', 'droplet', cov.waterDays, '#/inventory/items', 'plan.household.notRecorded'),
      fig('heat', categoryIcon('heating', 'heater'), heatHas ? cov.heatDays : null, '#/inventory/heating', 'plan.household.heatNotRecorded'));
    const sentence = t(heatHas ? 'plan.household.headline' : 'plan.household.headlineNoHeat', {
      food: daysText(cov.foodDays), water: daysText(cov.waterDays), heat: heatHas ? daysText(cov.heatDays) : '',
    });
    const notes = countryNote(c);
    const srcIds = [c.days.source, c.days.ownSource, c.waterLPerPersonDay.source, c.waterLPerPersonDay.ownSource].filter(Boolean);
    const uniq = [...new Set(srcIds)];
    const n = engine.needs(s);
    return ui.section({ kicker: t('plan.household.kicker', { country: countryName(c) }), title: t('plan.household.coverTitle'), lede: sentence },
      figures,
      h('div', { class: 'pl-notes' }, notes.map((x) => h('p', { class: 'meta-line' }, x))),
      uniq.length ? h('p', { class: 'source-line' }, h('span', { class: 'source-label' }, t('common.source')), ' ',
        uniq.map((id, i) => [i ? ' · ' : null, srcLink(id)])) : null,
      ui.howCalculated({
        id: 'pl-how-cover',
        formula: [t('engine.formula.waterDays'), fmtFormula(engine.waterNeedFormula(c, n)), t('engine.formula.foodDays'), t('plan.household.heatFormula')],
        inputs: [
          [t('engine.factors.stored'), fmtVolume(cov.totals.waterL)],
          [t('engine.factors.needPerDay'), fmtVolume(n.waterLPerDay)],
          [t('engine.factors.storedKcal'), kcalText(cov.totals.kcal)],
          [t('engine.factors.kcalPerDay'), kcalText(n.kcalPerDay)],
          [t('engine.factors.recommended'), daysText(rec)],
        ],
        sources: engine.sourceList(uniq.concat(n.sources)),
      }));
  }

  function renderHousehold(panel) {
    function build() {
      clear(panel);
      const s = state();
      const cov = engine.coverage(s);
      const c = engine.country(s);
      const n = engine.needs(s);
      const members = s.household.members || [];
      const pets = s.household.pets || [];

      const memberRows = members.map((m, i) => {
        const pm = n.perMember[i];
        const title = memberTitle(m, i);
        const tags = [];
        if (pm.pregnancy && pm.pregnancy !== 'none') tags.push(h('span', { class: 'pl-tag' }, t(`plan.household.pregnancyStages.${pm.pregnancy}`)));
        if (String(m.needs || '').trim()) tags.push(h('span', { class: 'pl-tag' }, t('plan.household.needsTag')));
        return row({
          icon: m.ageGroup === 'infant' || m.ageGroup === 'child' ? 'baby' : 'user',
          title,
          meta: [t(`plan.ageGroups.${pm.ageGroup}`), t(`plan.activities.${pm.activity}`), kcalText(pm.kcal), t('plan.household.perDay', { v: fmtVolume(pm.waterL) })],
          tags,
          actions: [
            ui.button({ icon: 'pencil', label: t('plan.household.editNamed', { name: title }), iconOnly: true, variant: 'ghost', onClick: () => memberModal(m) }),
            ui.button({ icon: 'trash-2', label: t('plan.household.removeNamed', { name: title }), iconOnly: true, variant: 'ghost', onClick: () => removeEntry('members', m, title) }),
          ],
        });
      });

      const petRows = pets.map((p, i) => {
        const pp = n.perPet[i];
        const title = t('plan.household.petTitle', { kind: t(`plan.petKinds.${p.kind || 'other'}`), count: pp.count });
        return row({
          icon: PET_ICON[p.kind] || 'paw-print',
          title,
          meta: [p.sizeKg ? t('plan.household.petSizeMeta', { size: fmtMass(p.sizeKg) }) : null,
            pp.waterL != null ? t('plan.household.perDay', { v: fmtVolume(pp.waterL) }) : null],
          tags: pp.waterL == null ? [ui.status('unknown', t('plan.household.petNotCounted'))] : [],
          actions: [
            ui.button({ icon: 'pencil', label: t('plan.household.editNamed', { name: title }), iconOnly: true, variant: 'ghost', onClick: () => petModal(p) }),
            ui.button({ icon: 'trash-2', label: t('plan.household.removeNamed', { name: title }), iconOnly: true, variant: 'ghost', onClick: () => removeEntry('pets', p, title) }),
          ],
        });
      });

      const needsLine = h('p', { class: 'pl-needs' },
        h('span', { class: 'num' }, kcalText(n.kcalPerDay)), h('span', { class: 'pl-needs-sep' }, t('plan.household.and')),
        h('span', { class: 'num' }, fmtVolume(n.waterLPerDay)), ' ', t('plan.household.perDayShort'));

      const peopleBlock = ui.section({ title: t('plan.household.peopleTitle'), lede: t('plan.household.peopleLede') },
        needsLine,
        n.assumedHousehold ? h('p', { class: 'meta-line' }, t('engine.assumptions.noMembers')) : null,
        members.length ? h('ul', { class: 'pl-rows', 'aria-label': t('plan.household.peopleTitle') }, memberRows)
          : ui.empty({ icon: 'users', title: t('plan.household.emptyTitle'), text: t('plan.household.emptyText') }),
        h('div', { class: 'actions-row' },
          ui.button({ icon: 'plus', label: t('plan.household.addMember'), variant: 'primary', attrs: { id: 'pl-add-member' }, onClick: () => memberModal(null) }),
          ui.button({ icon: 'paw-print', label: t('plan.household.addPet'), attrs: { id: 'pl-add-pet' }, onClick: () => petModal(null) })),
        pets.length ? h('h3', { class: 'pl-subhead' }, t('plan.household.petsTitle')) : null,
        pets.length ? h('ul', { class: 'pl-rows', 'aria-label': t('plan.household.petsTitle') }, petRows) : null,
        ui.howCalculated({
          id: 'pl-how-needs',
          formula: [t('engine.formula.kcalNeed'), n.pregnancyKcal ? t('engine.formula.pregnancy', { kcal: fmtNumber(n.pregnancyKcal) }) : null, fmtFormula(engine.waterNeedFormula(c, n))].filter(Boolean),
          inputs: n.perMember.map((pm, i) => [members[i] ? memberTitle(members[i], i) : t('plan.household.assumedAdult'),
            `${t(`plan.ageGroups.${pm.ageGroup}`)}, ${t(`plan.activities.${pm.activity}`)}: ${pm.extraKcal ? t('plan.household.kcalWithExtra', { base: kcalText(pm.baseKcal), extra: fmtNumber(pm.extraKcal) }) : kcalText(pm.kcal)} · ${fmtVolume(pm.waterL)}`]),
          sources: engine.sourceList(n.sources.concat(n.pregnancyKcal ? ['intl1'] : [])),
        }));

      const assumptions = cov.assumptions.filter((a) => a.key || a.text);
      const assumptionBlock = ui.accordion({
        id: 'pl-assumptions', title: t('plan.household.assumptionsTitle'), icon: 'info', badge: String(assumptions.length),
        body: () => h('ul', { class: 'pl-list' }, assumptions.map((a) => h('li', null,
          a.label === 'assumption' ? h('span', { class: 'pl-tag pl-tag-assume' }, t('engine.assumptionLabel')) : null,
          a.key ? t(a.key, a.params) : a.text,
          a.source ? [' ', srcLink(a.source)] : null))),
      });

      panel.append(headline(s, cov, c), peopleBlock, h('div', { class: 'block pl-acc-block' }, assumptionBlock));
    }
    build();
    return onState(['household', 'inventory', 'settings', 'heating'], build);
  }

  /* ---------- score tab ---------- */

  function factorValue([key, value, unit]) {
    if (unit === 'notRecorded' || (value == null && unit !== 'bool')) return t('plan.common.notRecorded');
    switch (unit) {
      case 'l': return fmtVolume(value);
      case 'kcal': return kcalText(value);
      case 'wh': return whText(value);
      case 'days': return daysText(value);
      case 'count': return fmtNumber(value);
      case 'fraction': return key === 'engine.presence.know_neighbors' ? t(`plan.family.neighbors.${Math.round(value * 3)}`) : pct(value);
      case 'band': return t(`engine.bands.${value}`);
      case 'bool': return value ? t('common.yes') : t('common.no');
      default: return String(value);
    }
  }

  function tipList(tips, { compact = false } = {}) {
    const inv = P.has('inventory') ? P.use('inventory') : null;
    return h('ul', { class: ['pl-tips', compact && 'pl-tips-compact'] }, tips.map((tip) => {
      const text = engine.tipText(tip);
      const actions = [];
      if (tip.prefill && inv && typeof inv.openAdd === 'function') {
        const { nameKey, ...rest } = tip.prefill;
        actions.push(ui.button({ icon: 'plus', label: t('plan.score.addNow'), size: 'sm', onClick: () => inv.openAdd({ ...rest, name: nameKey ? t(nameKey) : '' }) }));
      }
      if (tip.href) actions.push(ui.button({ icon: 'arrow-right', label: t('plan.score.goNamed', { tip: text }), iconOnly: true, size: 'sm', variant: 'ghost', href: tip.href }));
      return h('li', { class: 'pl-tip', dataset: { tip: tip.id } },
        h('span', { class: ['pl-impact', tip.impact == null && 'pl-impact-data'] },
          tip.impact == null ? t('plan.score.accuracy') : t('plan.score.points', { n: fmtNumber(Math.max(1, Math.round(tip.impact))) })),
        h('span', { class: 'pl-tip-text' }, text),
        actions.length ? h('span', { class: 'pl-tip-actions' }, actions) : null);
    }));
  }

  // Claims that name weapon types are not shown; only the strength label and citations are.
  const CITATION_ONLY = ['self-protection-weak'];

  function research(ids) {
    const social = use('data').get('social') || {};
    const lang = i18n.lang();
    const list = (social.findings || []).filter((f) => ids.includes(f.id));
    if (!list.length) return null;
    return h('div', { class: 'pl-research' },
      h('p', { class: 'how-label' }, t('plan.score.research')),
      h('ul', { class: 'pl-list' }, list.map((f) => h('li', null,
        CITATION_ONLY.includes(f.id) ? h('span', null, t('plan.score.spCaveat')) : h('span', null, f.claim?.[lang] || f.claim?.en || ''), ' ',
        h('span', { class: 'pl-tag' }, t(`plan.score.strength.${f.strength}`)), ' ',
        (f.citations || []).slice(0, 2).map((cit, i) => [i ? ' · ' : null, ui.externalLink(cit.url, `${String(cit.authors || '').split(/[;,]/)[0]} ${cit.year}`)])))));
  }

  const nodes = (list) => list.flat(Infinity).filter((x) => x != null && x !== false);

  function subBody(sub) {
    const inputs = [
      [t('plan.score.weight'), t('plan.score.weightValue', { w: sub.weight, share: fmtNumber(sub.share * 100, { maximumFractionDigits: 1 }) })],
      [t('plan.score.ratio'), sub.ratio == null ? '–' : fmtNumber(sub.ratio, { maximumFractionDigits: 2 })],
      [t('plan.score.pointsLabel'), t('plan.score.pointsOf', { p: fmtNumber(sub.points, { maximumFractionDigits: 1 }), max: fmtNumber(sub.maxPoints, { maximumFractionDigits: 1 }) })],
      ...sub.factors.filter((f) => f[3] != null).map((f) => [t(f[0]), `${factorValue(f)} (${pct(f[3])})`]),
    ];
    const formula = [...sub.formula.map(fmtFormula), t('engine.formula.share'), t('plan.score.pointsFormula')];
    const sources = sub.sources && sub.sources.length ? sub.sources : [{ title: t('engine.noSource'), url: null }];
    return nodes([
      h('p', { class: 'pl-sub-desc' }, t(`engine.subs.${sub.id}.desc`)),
      sub.included ? h('div', { class: 'pl-sub-meter' },
        ui.status(sub.status, statusText(sub.status)),
        h('span', { class: 'pl-bar', role: 'img', 'aria-label': t('plan.score.ratioAria', { pct: pct(sub.ratio) }) }, h('span', { class: `pl-bar-fill pl-fill-${sub.status}`, style: { width: `${Math.round((sub.ratio || 0) * 100)}%` } })),
        h('span', { class: 'num pl-sub-pct' }, pct(sub.ratio))) : h('p', { class: 'meta-line' }, t(`plan.score.excluded.${sub.id}`)),
      h('dl', { class: 'facts pl-facts' }, sub.factors.map((f) => h('div', null, h('dt', null, t(f[0])), h('dd', null, factorValue(f))))),
      sub.tips && sub.tips.length ? [h('p', { class: 'how-label pl-tips-label' }, t('plan.score.improve')), tipList(sub.tips)] : null,
      sub.assumption ? h('p', { class: 'meta-line' }, h('span', { class: 'pl-tag pl-tag-assume' }, t('engine.assumptionLabel')), ' ', t('plan.score.assumptionNote')) : null,
      sub.research ? research(sub.research) : null,
      howStatic({ id: `pl-how-${sub.id}`, formula, inputs, sources }),
    ]);
  }

  function howScoreWorks(sc) {
    const rows = sc.subs.filter((s) => s.id !== 'selfProtection' || s.included).map((s) => h('tr', { class: s.included ? null : 'pl-excluded' },
      h('th', { scope: 'row' }, t(`engine.subs.${s.id}.label`)),
      h('td', { class: 'num' }, s.id === 'selfProtection' ? '–' : fmtNumber(s.weight)),
      h('td', { class: 'num' }, s.included ? `${fmtNumber(s.share * 100, { maximumFractionDigits: 1 })} %` : t('plan.score.notCounted')),
      h('td', { class: 'num' }, s.included ? fmtNumber(s.points, { maximumFractionDigits: 1 }) : '–')));
    const social = use('data').get('social') || {};
    const rough = (social.caveats || []).find((c) => c.id === 'score-is-rough');
    return ui.accordion({
      id: 'pl-how-score', title: t('plan.score.howTitle'), icon: 'scale',
      body: () => nodes([
        h('p', null, t('plan.score.howIntro')),
        h('ol', { class: 'how-formula' }, h('li', null, t('engine.formula.coverageRatio')), h('li', null, t('engine.formula.presence')), h('li', null, t('engine.formula.share')), h('li', null, t('engine.formula.total'))),
        h('p', null, t('plan.score.howRenorm', { sum: fmtNumber(sc.weightSum) })),
        h('p', null, t('plan.score.howStatus')),
        h('div', { class: 'pl-table-wrap' }, h('table', { class: 'pl-weights' },
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('plan.score.colArea')), h('th', { scope: 'col' }, t('plan.score.colWeight')), h('th', { scope: 'col' }, t('plan.score.colShare')), h('th', { scope: 'col' }, t('plan.score.colPoints')))),
          h('tbody', null, rows),
          h('tfoot', null, h('tr', null, h('th', { scope: 'row' }, t('plan.score.colTotal')), h('td'), h('td', { class: 'num' }, '100 %'), h('td', { class: 'num' }, fmtNumber(sc.exact, { maximumFractionDigits: 1 })))))),
        h('p', { class: 'meta-line' }, t('plan.score.howNoProb')),
        rough ? h('p', { class: 'meta-line' }, rough[i18n.lang()] || rough.en) : null,
      ]),
    });
  }

  function trendLine(s) {
    const tr = engine.trend(s);
    if (!tr) return h('p', { class: 'meta-line pl-trend' }, t('plan.score.trendNone'));
    const sign = tr.delta > 0 ? '+' : tr.delta < 0 ? '−' : '±';
    const ic = tr.delta > 0 ? 'trending-up' : tr.delta < 0 ? 'trending-down' : 'minus';
    return h('p', { class: ['meta-line', 'pl-trend', tr.delta > 0 && 'pl-up', tr.delta < 0 && 'pl-down'] }, ui.icon(ic, { size: 16 }), ' ',
      t('plan.score.trend', { delta: `${sign}${fmtNumber(Math.abs(tr.delta))}`, date: fmtDate(tr.since), count: tr.days }));
  }

  function renderScore(panel, param) {
    const results = h('div', { class: 'pl-results' });
    const spWrap = h('div', { class: 'pl-sp-wrap' });
    let firstParam = param;

    function build() {
      clear(results);
      const s = state();
      const sc = engine.score(s, ctxOf(s));
      const ringEl = h('div', { class: 'pl-ring' });
      const lever = sc.biggestLever;
      const head = h('div', { class: 'pl-scorehead' },
        ringEl,
        h('div', { class: 'pl-scorehead-text' },
          h('p', { class: 'kicker' }, t('engine.badge')),
          h('h2', { class: 'block-title' }, t('plan.score.title')),
          h('p', { class: 'pl-score-status' }, ui.status(sc.status, engine.overallLabel(sc.status))),
          trendLine(s),
          lever ? h('p', { class: 'pl-lever' }, h('span', { class: 'pl-impact' }, t('plan.score.points', { n: fmtNumber(Math.max(1, Math.round(lever.impact))) })), ' ',
            h('a', { href: lever.href, class: 'link' }, engine.tipText(lever))) : h('p', { class: 'pl-lever' }, t('plan.score.noLever'))));
      ui.ring(ringEl, sc.total, { label: t('plan.score.ringLabel'), size: 168, stroke: 12, status: sc.status });

      const ranked = sc.tips.filter((x) => x.impact != null).slice(0, 5);
      const next = ui.section({ title: t('plan.score.nextTitle'), lede: t('plan.score.nextLede') },
        ranked.length ? tipList(ranked) : h('p', { class: 'meta-line' }, t('plan.score.noLever')));

      const shown = sc.subs.filter((x) => x.id !== 'selfProtection' || x.included);
      const accs = shown.map((sub) => ui.accordion({
        id: `pl-sub-${sub.id}`, title: t(`engine.subs.${sub.id}.label`), icon: SUB_ICON[sub.id],
        badge: sub.included ? `${pct(sub.ratio)} · ${statusText(sub.status)}` : t('plan.score.notCounted'),
        cls: `pl-sub pl-sub-${sub.status}`,
        body: () => subBody(sub),
      }));
      accs.forEach((a, i) => { a.dataset.sub = shown[i].id; });
      const subsBlock = ui.section({ title: t('plan.score.subsTitle'), lede: t('plan.score.subsLede', { rec: daysText(sc.recommendedDays) }) },
        h('div', { class: 'pl-accs' }, accs), howScoreWorks(sc));
      results.append(head, next, subsBlock);

      if (firstParam) {
        const target = accs.find((a) => a.dataset.sub === firstParam);
        firstParam = null;
        if (target) {
          target.toggle(true);
          requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: ui.motionOK() ? 'smooth' : 'auto' }));
        }
      }
    }

    function buildSP() {
      clear(spWrap);
      const sp = state().selfProtection || {};
      const persons = Math.max(1, (state().household.members || []).length);
      const social = use('data').get('social') || {};
      const lang = i18n.lang();
      const cav = (social.caveats || []).find((c) => c.id === 'no-weapons');
      const set = (key, value) => store.update((s) => { s.selfProtection[key] = value; });
      const weightOut = h('output', { class: 'num pl-sp-weight', for: 'pl-sp-weight', id: 'pl-sp-weight-out' }, `${fmtNumber((sp.weight ?? 0.03) * 100, { maximumFractionDigits: 1 })} %`);
      const controls = sp.enabled ? h('div', { class: 'form-rows' },
        spRow('pl-sp-capable', t('plan.score.sp.capable'), t('plan.score.sp.capableHint'),
          h('input', { id: 'pl-sp-capable', type: 'checkbox', class: 'switch', role: 'switch', checked: !!sp.capable, 'aria-describedby': 'pl-sp-capable-hint', on: { change: (e) => set('capable', e.currentTarget.checked) } })),
        spRow('pl-sp-members', t('plan.score.sp.members'), t('plan.score.sp.membersHint'),
          h('input', { id: 'pl-sp-members', type: 'number', class: 'input', min: 0, max: persons, step: 1, value: sp.members || 0, 'aria-describedby': 'pl-sp-members-hint', on: { change: (e) => set('members', Math.max(0, Math.min(persons, Math.round(Number(e.currentTarget.value) || 0)))) } })),
        spRow('pl-sp-weight', t('plan.score.sp.weight'), t('plan.score.sp.weightHint'),
          h('div', { class: 'pl-range' },
            h('input', {
              id: 'pl-sp-weight', type: 'range', class: 'range', min: 0, max: 5, step: 0.5, value: (sp.weight ?? 0.03) * 100, 'aria-describedby': 'pl-sp-weight-hint',
              on: {
                input: (e) => { weightOut.textContent = `${fmtNumber(Number(e.currentTarget.value), { maximumFractionDigits: 1 })} %`; },
                change: (e) => set('weight', Math.round(Number(e.currentTarget.value) * 10) / 1000),
              },
            }), weightOut)),
        spRow('pl-sp-ai', t('plan.score.sp.includeAI'), t('plan.score.sp.includeAIHint'),
          h('input', { id: 'pl-sp-ai', type: 'checkbox', class: 'switch', role: 'switch', checked: !!sp.includeInAI, 'aria-describedby': 'pl-sp-ai-hint', on: { change: (e) => set('includeInAI', e.currentTarget.checked) } })),
        spRow('pl-sp-export', t('plan.score.sp.includeExport'), t('plan.score.sp.includeExportHint'),
          h('input', { id: 'pl-sp-export', type: 'checkbox', class: 'switch', role: 'switch', checked: !!sp.includeInExport, 'aria-describedby': 'pl-sp-export-hint', on: { change: (e) => set('includeInExport', e.currentTarget.checked) } }))) : null;
      spWrap.append(ui.section({ kicker: t('plan.score.sp.kicker'), title: t('plan.score.sp.title'), lede: t('plan.score.sp.lede'), cls: 'pl-sp' },
        h('div', { class: 'form-rows' },
          spRow('pl-sp-enabled', t('plan.score.sp.enable'), t('plan.score.sp.enableHint'),
            h('input', {
              id: 'pl-sp-enabled', type: 'checkbox', class: 'switch', role: 'switch', checked: !!sp.enabled, 'aria-describedby': 'pl-sp-enabled-hint',
              on: { change: (e) => { set('enabled', e.currentTarget.checked); buildSP(); document.getElementById('pl-sp-enabled')?.focus(); } },
            }))),
        controls,
        h('div', { class: 'pl-sp-notes' },
          h('p', null, ui.icon('scale', { size: 16 }), ' ', t('plan.score.sp.legal')),
          cav ? h('p', null, ui.icon('info', { size: 16 }), ' ', cav[lang] || cav.en) : null),
        research(['self-protection-weak'])));
    }

    function spRow(id, label, hint, control) {
      return h('div', { class: 'form-row' },
        h('div', { class: 'form-row-text' }, h('label', { class: 'label', for: id }, label), hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null),
        h('div', { class: 'form-row-control' }, control));
    }

    panel.append(results, spWrap);
    build();
    buildSP();
    return onState(['household', 'inventory', 'settings', 'heating', 'plan', 'community', 'selfProtection', 'location', 'resilience', 'scoreHistory'], build);
  }

  /* ---------- family tab ---------- */

  function renderFamily(panel) {
    const s0 = state();
    const pendingMP = {};
    function flushMP() {
      const edits = Object.entries(pendingMP);
      if (!edits.length) return;
      store.update((s) => {
        for (const [kind, fields] of edits) {
          const list = s.plan.meetingPoints;
          let p = list.find((x) => x.kind === kind);
          if (!p) {
            p = { id: uid('mp-'), kind, label: '', address: '' };
            list.push(p);
          }
          Object.assign(p, fields);
        }
      });
      for (const k of Object.keys(pendingMP)) delete pendingMP[k];
    }
    const persist = debounce(flushMP, 350);

    const mini = {};
    function miniStatus(id) {
      const el = h('span', { class: 'pl-mini', dataset: { sub: id } });
      mini[id] = el;
      return el;
    }
    function refreshMini() {
      const s = state();
      const sc = engine.score(s, ctxOf(s));
      for (const [id, el] of Object.entries(mini)) {
        const sub = sc.subs.find((x) => x.id === id);
        if (!sub) continue;
        clear(el).append(ui.status(sub.status, `${t(`engine.subs.${id}.label`)}: ${pct(sub.ratio)}`));
      }
    }

    function meetingRow(kind) {
      const existing = (s0.plan.meetingPoints || []).find((p) => p.kind === kind) || {};
      const update = (field, value) => {
        pendingMP[kind] = { ...(pendingMP[kind] || {}), [field]: value };
        persist();
      };
      const idBase = `pl-mp-${kind}`;
      return h('div', { class: 'form-row pl-mp-row' },
        h('div', { class: 'form-row-text' }, h('p', { class: 'label' }, t(`plan.family.mp.${kind}`)), h('p', { class: 'hint' }, t(`plan.family.mp.${kind}Hint`))),
        h('div', { class: 'pl-mp-fields' },
          ui.field({ id: `${idBase}-label`, label: t('plan.family.mp.label'), value: existing.label || '', autocomplete: 'off', onInput: (v) => update('label', v) }),
          ui.field({ id: `${idBase}-address`, label: t('plan.family.mp.address'), value: existing.address || '', autocomplete: 'off', onInput: (v) => update('address', v) })));
    }

    const contactList = h('div', { class: 'pl-contacts' });
    function buildContacts() {
      clear(contactList);
      const contacts = state().plan.contacts || [];
      if (!contacts.length) {
        contactList.append(h('p', { class: 'meta-line' }, t('plan.family.contactsEmpty')));
        return;
      }
      contactList.append(h('ul', { class: 'pl-rows', 'aria-label': t('plan.family.contactsTitle') }, contacts.map((c) => {
        const title = String(c.name || '').trim() || t('plan.family.contactUnnamed');
        const phone = String(c.phone || '').trim();
        const tel = phone.replace(/[^\d+]/g, '');
        return row({
          icon: c.outOfArea ? 'route' : 'phone',
          title,
          meta: [c.relation || null],
          tags: [
            phone ? h('a', { class: 'pl-tel num', href: `tel:${tel}` }, ui.icon('phone', { size: 14 }), ' ', phone) : h('span', { class: 'pl-tag' }, t('plan.family.noPhone')),
            c.outOfArea ? h('span', { class: 'pl-tag' }, t('plan.family.outOfAreaTag')) : null,
          ],
          actions: [
            ui.button({ icon: 'pencil', label: t('plan.household.editNamed', { name: title }), iconOnly: true, variant: 'ghost', onClick: () => contactModal(c) }),
            ui.button({
              icon: 'trash-2', label: t('plan.household.removeNamed', { name: title }), iconOnly: true, variant: 'ghost',
              onClick: async () => {
                const ok = await ui.confirm({ title: t('plan.common.removeTitle'), text: t('plan.common.removeText', { name: title }), confirmLabel: t('common.actions.delete'), danger: true, icon: 'trash-2' });
                if (!ok) return;
                store.update((s) => { s.plan.contacts = s.plan.contacts.filter((x) => x.id !== c.id); });
                buildContacts();
              },
            }),
          ],
        });
      })));
    }

    function contactModal(existing) {
      const draft = { name: '', phone: '', relation: '', outOfArea: false, ...(existing || {}) };
      ui.modal({
        title: existing ? t('plan.family.editContact') : t('plan.family.addContact'),
        body: h('div', { class: 'pl-form' },
          ui.field({ id: 'pl-c-name', label: t('plan.family.cName'), value: draft.name, autocomplete: 'off', onInput: (v) => { draft.name = v; } }),
          ui.field({ id: 'pl-c-phone', type: 'tel', label: t('plan.family.cPhone'), value: draft.phone, autocomplete: 'off', onInput: (v) => { draft.phone = v; } }),
          ui.field({ id: 'pl-c-relation', label: t('plan.family.cRelation'), value: draft.relation, hint: t('plan.family.cRelationHint'), autocomplete: 'off', onInput: (v) => { draft.relation = v; } }),
          ui.field({ id: 'pl-c-ooa', type: 'toggle', label: t('plan.family.cOutOfArea'), value: draft.outOfArea, hint: t('plan.family.cOutOfAreaHint'), onInput: (v) => { draft.outOfArea = v; } })),
        actions: [
          { label: t('common.actions.cancel'), variant: 'ghost' },
          {
            label: t('common.actions.save'), variant: 'primary', icon: 'check',
            onClick: () => {
              const c = { id: draft.id || uid('c-'), name: String(draft.name || '').trim(), phone: String(draft.phone || '').trim(), relation: String(draft.relation || '').trim(), outOfArea: !!draft.outOfArea };
              store.update((s) => {
                const i = s.plan.contacts.findIndex((x) => x.id === c.id);
                if (i >= 0) s.plan.contacts[i] = c;
                else s.plan.contacts.push(c);
              });
              buildContacts();
              saved();
            },
          },
        ],
      });
    }

    function toggleRow(id, label, hint, checked, onChange) {
      return h('div', { class: 'form-row' },
        h('div', { class: 'form-row-text' }, h('label', { class: 'label', for: id }, label), hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null),
        h('div', { class: 'form-row-control' }, h('input', {
          id, type: 'checkbox', class: 'switch', role: 'switch', checked: !!checked, 'aria-describedby': hint ? `${id}-hint` : null,
          on: { change: (e) => onChange(e.currentTarget.checked) },
        })));
    }

    const checks = s0.plan.checks || {};
    const community = s0.community || {};
    const social = use('data').get('social') || {};
    const lang = i18n.lang();
    const caveats = ['most-people-help', 'specific-crimes', 'evacuate-over-property'].map((id) => (social.caveats || []).find((c) => c.id === id)).filter(Boolean);

    const neighborsSelect = h('select', {
      id: 'pl-cm-neighbors', class: 'select', 'aria-describedby': 'pl-cm-neighbors-hint',
      on: { change: (e) => store.update((s) => { s.community.knowNeighbors = Number(e.currentTarget.value); }) },
    }, [0, 1, 2, 3].map((v) => h('option', { value: String(v), selected: Number(community.knowNeighbors || 0) === v }, t(`plan.family.neighbors.${v}`))));

    panel.append(
      ui.section({ title: t('plan.family.mpTitle'), lede: t('plan.family.mpLede') },
        miniStatus('plan'),
        h('div', { class: 'form-rows' }, MEETING_KINDS.map(meetingRow))),
      ui.section({ title: t('plan.family.contactsTitle'), lede: t('plan.family.contactsLede') },
        contactList,
        h('div', { class: 'actions-row' }, ui.button({ icon: 'plus', label: t('plan.family.addContact'), variant: 'primary', attrs: { id: 'pl-add-contact' }, onClick: () => contactModal(null) }))),
      ui.section({ title: t('plan.family.checksTitle'), lede: t('plan.family.checksLede') },
        h('div', { class: 'form-rows' }, CHECKS.map((k) => toggleRow(`pl-check-${k}`, t(`plan.family.checks.${k}`), t(`plan.family.checks.${k}Hint`), checks[k],
          (v) => store.update((s) => { s.plan.checks[k] = v; }))))),
      ui.section({ title: t('plan.family.communityTitle'), lede: t('plan.family.communityLede') },
        miniStatus('community'),
        h('div', { class: 'form-rows' },
          h('div', { class: 'form-row' },
            h('div', { class: 'form-row-text' }, h('label', { class: 'label', for: 'pl-cm-neighbors' }, t('plan.family.knowNeighbors')), h('p', { class: 'hint', id: 'pl-cm-neighbors-hint' }, t('plan.family.knowNeighborsHint'))),
            h('div', { class: 'form-row-control' }, neighborsSelect)),
          ['localGroups', 'volunteerFire', 'sharedResources'].map((k) => toggleRow(`pl-cm-${k}`, t(`plan.family.community.${k}`), t(`plan.family.community.${k}Hint`), community[k],
            (v) => store.update((s) => { s.community[k] = v; })))),
        caveats.length ? h('ul', { class: 'pl-caveats' }, caveats.map((c) => h('li', null, ui.icon('info', { size: 16 }), h('span', null, c[lang] || c.en)))) : null,
        research(['prosocial-emergence', 'isolation-mortality'])),
      ui.section({ title: t('plan.family.cardTitle'), lede: t('plan.family.cardLede') },
        h('div', { class: 'actions-row' }, ui.button({ icon: 'printer', label: t('plan.family.cardButton'), href: '#/guides/printables' }))));

    buildContacts();
    refreshMini();
    const off = onState(['plan', 'community', 'inventory', 'household', 'settings'], refreshMini);
    const offHide = events.on('store:beforehide', () => {
      persist.cancel();
      flushMP();
    });
    return () => {
      off();
      offHide();
      persist.cancel();
      flushMP();
    };
  }

  /* ---------- analysis tab ---------- */

  function listJoin(items) {
    if (items.length <= 1) return items.join('');
    return `${items.slice(0, -1).join(', ')} ${t('engine.analysis.and')} ${items[items.length - 1]}`;
  }

  function engineAnalysis(el) {
    clear(el);
    const s = state();
    const sc = engine.score(s, ctxOf(s));
    const included = sc.subs.filter((x) => x.included);
    const strengths = included.filter((x) => x.status === 'ok');
    const gaps = included.filter((x) => x.status !== 'ok').sort((a, b) => (b.maxPoints - b.points) - (a.maxPoints - a.points)).slice(0, 3);
    const label = (x) => t(`engine.subs.${x.id}.label`);
    const ranked = sc.tips.filter((x) => x.impact != null).slice(0, 8);
    const dataTips = sc.tips.filter((x) => x.impact == null);
    const weeks = [];
    for (let i = 0; i < ranked.length; i += 2) weeks.push(ranked.slice(i, i + 2));
    const scenario = SCENARIOS.includes(s.resilience?.scenario) ? s.resilience.scenario : 'general';
    const focus = SCENARIO_FOCUS[scenario].map((id) => sc.subs.find((x) => x.id === id)).filter((x) => x && x.included);
    const cov = sc.coverage;

    const scenarioSelect = h('select', {
      id: 'pl-an-scenario', class: 'select',
      on: { change: (e) => store.update((d) => { d.resilience.scenario = e.currentTarget.value; }) },
    }, SCENARIOS.map((id) => h('option', { value: id, selected: id === scenario }, t(`engine.scenarios.${id}`))));

    el.append(
      h('p', { class: 'kicker pl-engine-badge' }, ui.icon('gauge', { size: 16 }), ' ', t('engine.badge')),
      h('h2', { class: 'block-title' }, t('engine.analysis.title')),
      h('p', { class: 'block-lede' }, t('engine.analysis.lede')),
      h('div', { class: 'pl-an-section' },
        h('p', null, t('engine.analysis.overview', { score: sc.total, good: strengths.length, total: included.length }), ' ',
          gaps.length ? t('engine.analysis.overviewGaps', { gaps: listJoin(gaps.map(label)) }) : t('engine.analysis.overviewNoGaps')),
        h('p', null, t('engine.analysis.coverage', { water: daysText(cov.waterDays), food: daysText(cov.foodDays), rec: daysText(sc.recommendedDays) }))),
      h('div', { class: 'pl-an-section' },
        h('h3', { class: 'pl-subhead' }, t('engine.analysis.strengthsTitle')),
        strengths.length ? h('ul', { class: 'pl-list' }, strengths.map((x) => h('li', null, ui.status('ok', label(x)), ' ', h('span', { class: 'num' }, pct(x.ratio)))))
          : h('p', { class: 'meta-line' }, t('engine.analysis.strengthsEmpty'))),
      h('div', { class: 'pl-an-section' },
        h('h3', { class: 'pl-subhead' }, t('engine.analysis.gapsTitle')),
        gaps.length ? h('ul', { class: 'pl-list pl-gaps' }, gaps.map((x) => h('li', null,
          h('span', { class: 'pl-gap-head' }, ui.status(x.status, label(x)), h('span', { class: 'num' }, pct(x.ratio))),
          x.tips && x.tips[0] ? h('span', { class: 'pl-gap-tip' }, engine.tipText(x.tips[0])) : null)))
          : h('p', { class: 'meta-line' }, t('engine.analysis.gapsEmpty'))),
      h('div', { class: 'pl-an-section' },
        h('h3', { class: 'pl-subhead' }, t('engine.analysis.planTitle')),
        h('p', { class: 'meta-line' }, t('engine.analysis.planLede')),
        weeks.length ? h('ol', { class: 'pl-weeks' }, weeks.map((wk, i) => h('li', null,
          h('p', { class: 'pl-week' }, t('engine.analysis.week', { n: i + 1 })),
          tipList(wk, { compact: true }))))
          : h('p', { class: 'meta-line' }, t('engine.analysis.planEmpty')),
        dataTips.length ? [h('p', { class: 'how-label pl-tips-label' }, t('engine.analysis.accuracyTitle')), tipList(dataTips, { compact: true })] : null),
      h('div', { class: 'pl-an-section' },
        h('h3', { class: 'pl-subhead' }, t('engine.analysis.scenarioTitle')),
        h('div', { class: 'field pl-an-scenario' }, h('label', { class: 'label', for: 'pl-an-scenario' }, t('engine.analysis.scenarioPick')), scenarioSelect),
        h('p', null, t(`engine.analysis.notes.${scenario}`)),
        focus.length ? h('p', { class: 'meta-line' }, t('engine.analysis.scenarioFocus')) : null,
        focus.length ? h('ul', { class: 'pl-list pl-focus' }, focus.map((x) => h('li', null, ui.status(x.status, `${label(x)}: ${pct(x.ratio)}`)))) : null,
        scenario !== 'general' ? h('p', null, h('a', { class: 'link', href: `#/guides/scenarios/${scenario}` }, t('engine.analysis.scenarioGuide'), ' ', ui.icon('arrow-right', { size: 14 }))) : null),
      h('p', { class: 'meta-line pl-footnote' }, t('engine.analysis.footnote', { date: fmtDate(sc.date) })));
  }

  function renderAnalysis(panel) {
    const left = h('article', { class: 'pl-engine', 'aria-label': t('engine.analysis.title') });
    const right = h('aside', { class: 'pl-ai', 'aria-label': t('plan.analysis.aiTitle') });
    panel.append(h('div', { class: 'pl-analysis' }, left, right));
    engineAnalysis(left);
    let aiCleanup = null;
    let aiOk = false;
    if (P.has('ai')) {
      try {
        aiCleanup = P.use('ai').panel(right, { kind: 'plan' });
        aiOk = true;
      } catch (err) {
        console.error('plan: AI panel failed', err);
        clear(right);
      }
    }
    if (!aiOk) {
      right.append(
        h('p', { class: 'kicker' }, ui.icon('bot', { size: 16 }), ' ', t('plan.analysis.aiKicker')),
        ui.empty({
          icon: 'bot', title: t('plan.analysis.aiTitle'), text: t('plan.analysis.aiText'),
          action: ui.button({ icon: 'settings', label: t('plan.analysis.aiButton'), href: '#/settings/ai' }),
        }));
    }
    const off = onState(['household', 'inventory', 'settings', 'heating', 'plan', 'community', 'selfProtection', 'location', 'resilience'], () => engineAnalysis(left));
    return () => {
      off();
      if (typeof aiCleanup === 'function') aiCleanup();
    };
  }

  /* ---------- search ---------- */

  function registerSearch() {
    if (!P.has('search')) return;
    const search = use('search');
    search.provider({
      id: 'plan',
      order: 30,
      search(q) {
        if (!String(q || '').trim()) return [];
        const out = [];
        const planTitle = t('shell.nav.plan');
        const s = state();
        (s.household.members || []).forEach((m, i) => {
          const title = memberTitle(m, i);
          if (search.matches(q, title, t(`plan.ageGroups.${m.ageGroup || 'adult'}`), m.needs || '')) {
            out.push({ title, sub: `${planTitle} · ${t('plan.tabs.household')}`, icon: m.ageGroup === 'infant' || m.ageGroup === 'child' ? 'baby' : 'user', go: '#/plan/household', score: search.rank(q, title) });
          }
        });
        (s.household.pets || []).forEach((p) => {
          const title = t(`plan.petKinds.${p.kind || 'other'}`);
          if (search.matches(q, title)) out.push({ title, sub: `${planTitle} · ${t('plan.tabs.household')}`, icon: PET_ICON[p.kind] || 'paw-print', go: '#/plan/household', score: search.rank(q, title) });
        });
        for (const id of engine.SUB_ORDER) {
          if (id === 'selfProtection' && !s.selfProtection?.enabled) continue;
          const title = t(`engine.subs.${id}.label`);
          if (search.matches(q, title, t('plan.score.title'))) out.push({ title, sub: `${planTitle} · ${t('plan.tabs.score')}`, icon: SUB_ICON[id], go: `#/plan/score/${id}`, score: search.rank(q, title) });
        }
        const extras = [
          ['plan.score.howTitle', 'scale', '#/plan/score'], ['plan.score.sp.title', 'shield', '#/plan/score'],
          ['plan.family.mpTitle', 'map-pin', '#/plan/family'], ['plan.family.contactsTitle', 'phone', '#/plan/family'],
          ['plan.family.checksTitle', 'list-checks', '#/plan/family'], ['plan.family.communityTitle', 'handshake', '#/plan/family'],
          ['engine.analysis.title', 'gauge', '#/plan/analysis'], ['engine.analysis.planTitle', 'calendar', '#/plan/analysis'],
        ];
        for (const [key, icon, go] of extras) {
          const title = t(key);
          if (search.matches(q, title)) out.push({ title, sub: planTitle, icon, go, score: search.rank(q, title) });
        }
        return out;
      },
    });
  }

  registerSearch();

  return {
    id: 'plan',
    order: 20,
    titleKey: 'plan.title',
    ledeKey: 'plan.lede',
    tabs: [
      { id: 'household', labelKey: 'plan.tabs.household', icon: 'users', render: renderHousehold },
      { id: 'score', labelKey: 'plan.tabs.score', icon: 'gauge', render: renderScore },
      { id: 'family', labelKey: 'plan.tabs.family', icon: 'hand-heart', render: renderFamily },
      { id: 'analysis', labelKey: 'plan.tabs.analysis', icon: 'chart-column', render: renderAnalysis },
    ],
  };
});
