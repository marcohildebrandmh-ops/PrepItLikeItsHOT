P.define('risk-view:index', (use) => {
  const util = use('util');
  const { h, clear, debounce, fmtNumber } = util;
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const c = () => use('risk-common');
  const rr = () => use('risk-result');
  const res = () => use('resilience');

  function render(panel) {
    const cm = c();
    let current = null;
    let busy = false;
    const results = h('div', { class: 'risk-results', id: 'risk-results', 'aria-live': 'polite' });
    const status = h('p', { class: 'meta-line risk-status', role: 'status' });
    const loc = () => store.get().location?.saved || null;
    const scenario = () => store.get().resilience?.scenario || 'general';

    async function recompute({ network = false } = {}) {
      const l = loc();
      if (!l) return;
      if (!network && !res().cachedRaw(l.lat, l.lon)) {
        current = null;
        showResults();
        return;
      }
      current = await res().compute(l.lat, l.lon, { scenario: scenario(), network });
      showResults();
    }

    function showResults() {
      clear(results);
      const l = loc();
      if (!l) return;
      if (!current) {
        results.append(ui.empty({ icon: 'radar', title: t('risk.index.notYetTitle'), text: t('risk.index.notYetText') }));
        return;
      }
      results.append(
        rr().overall(current),
        h('h3', { class: 'block-title-sm risk-subs-title' }, t('risk.index.subsTitle')),
        h('p', { class: 'hint' }, t('risk.index.subsHint')),
        rr().subList(current),
        rr().printSummary(current, l));
    }

    async function analyze(btn) {
      if (busy || !loc()) return;
      busy = true;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      status.textContent = t('risk.index.working');
      try {
        await recompute({ network: true });
        status.textContent = current?.fetchedAt ? t('risk.index.done') : '';
      } catch {
        status.textContent = t('risk.index.failed');
      } finally {
        busy = false;
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    }

    const analyzeBtn = ui.button({
      icon: 'radar', label: t('risk.index.analyze'), variant: 'primary', attrs: { id: 'risk-analyze' },
      onClick: (e) => analyze(e.currentTarget),
    });

    const l = loc();
    const locBlock = l
      ? h('div', { class: 'risk-locrow' },
        cm.locationLine(l),
        h('a', { href: '#/map/map', class: 'link tap-link risk-loc-change' }, t('risk.location.change')))
      : ui.empty({
        icon: 'map-pin', title: t('risk.location.noneTitle'), text: t('risk.location.noneText'),
        action: ui.button({ icon: 'map', label: t('risk.location.setOnMap'), variant: 'primary', href: '#/map/map' }),
      });
    if (!l) analyzeBtn.disabled = true;

    const intro = ui.section({ kicker: t('risk.index.kicker'), title: t('risk.index.title'), lede: t('risk.index.lede') },
      cm.note(t('risk.notPrediction'), { icon: 'info', strong: true }),
      locBlock,
      cm.scenarioPicker(scenario(), (id) => {
        cm.setScenario(id);
        recompute();
      }, { idPrefix: 'risk-index-sc' }),
      h('div', { class: 'actions-row risk-noprint' },
        analyzeBtn,
        ui.button({
          icon: 'download', label: t('risk.actions.export'), attrs: { id: 'risk-export' },
          onClick: () => cm.download('resilience', cm.exportEnvelope('resilience', { location: loc(), result: current })),
        }),
        ui.button({ icon: 'printer', label: t('risk.actions.print'), variant: 'ghost', onClick: () => window.print() })),
      h('p', { class: 'hint risk-noprint' }, t('risk.index.consentHint')),
      status,
      results);

    panel.append(intro, socialBlock(() => recompute()), methodBlock());
    recompute();
    return null;
  }

  function slider({ id, label, hint, value, min = 0, max = 1, step = 0.05, nullable = false, fmt, onChange }) {
    const out = h('output', { class: 'risk-slider-value num', for: id });
    const input = h('input', {
      type: 'range', id, class: 'range', min, max, step, value: value ?? (min + max) / 2,
      'aria-describedby': `${id}-hint`,
      on: {
        input: (e) => { update(Number(e.currentTarget.value)); onChange(Number(e.currentTarget.value)); },
        // A tap on the current position fires no input event; it still counts as setting the value.
        pointerup: (e) => {
          if (!e.currentTarget.classList.contains('is-unset')) return;
          update(Number(e.currentTarget.value));
          onChange(Number(e.currentTarget.value));
        },
      },
    });
    function update(v) {
      out.textContent = v == null ? t('risk.social.notSet') : fmt(v);
      input.classList.toggle('is-unset', v == null);
      input.setAttribute('aria-valuetext', out.textContent);
    }
    update(value);
    const clearBtn = nullable ? ui.button({
      label: t('risk.social.clear'), variant: 'ghost', size: 'sm',
      onClick: () => { update(null); onChange(null); },
    }) : null;
    return h('div', { class: 'form-row risk-slider' },
      h('div', { class: 'form-row-text' }, h('label', { class: 'label', for: id }, label), h('p', { class: 'hint', id: `${id}-hint` }, hint)),
      h('div', { class: 'form-row-control risk-slider-control' }, input, h('div', { class: 'risk-slider-meta' }, out, clearBtn)));
  }

  function socialBlock(onChanged) {
    const hh = h;
    const st = store.get();
    const sl = st.resilience?.sliders || {};
    const com = st.community || {};
    const sp = st.selfProtection || {};
    const changed = debounce(onChanged, 200);
    const setSlider = (key, v) => {
      store.update((s) => {
        s.resilience.sliders[key] = v;
      });
      changed();
    };
    const setCommunity = (key, v) => {
      store.update((s) => {
        s.community[key] = v;
      });
      changed();
    };
    const idx = (v) => fmtNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const scale = (lo, hi) => (v) => `${idx(v)} · ${v < 0.34 ? lo : v > 0.66 ? hi : t('risk.social.middle')}`;

    const knowSelect = hh('select', {
      id: 'risk-know', class: 'select', 'aria-describedby': 'risk-know-hint',
      on: { change: (e) => setCommunity('knowNeighbors', Number(e.currentTarget.value)) },
    }, [0, 1, 2, 3].map((n) => hh('option', { value: String(n), selected: n === (com.knowNeighbors ?? 0) }, t(`risk.social.know${n}`))));

    const check = (key, id) => hh('div', { class: 'form-row' },
      hh('div', { class: 'form-row-text' }, hh('label', { class: 'label', for: id }, t(`risk.social.${key}`)), hh('p', { class: 'hint', id: `${id}-hint` }, t(`risk.social.${key}Hint`))),
      hh('div', { class: 'form-row-control' }, hh('input', {
        type: 'checkbox', id, class: 'switch', role: 'switch', checked: !!com[key], 'aria-describedby': `${id}-hint`,
        on: { change: (e) => setCommunity(key, e.currentTarget.checked) },
      })));

    const rows = hh('div', { class: 'form-rows' },
      slider({ id: 'risk-sl-cohesion', label: t('risk.social.cohesion'), hint: t('risk.social.cohesionHint'), value: sl.cohesion ?? 0.5, fmt: scale(t('risk.social.weak'), t('risk.social.strong')), onChange: (v) => setSlider('cohesion', v) }),
      slider({ id: 'risk-sl-helpers', label: t('risk.social.helpers'), hint: t('risk.social.helpersHint'), value: sl.helpers ?? 0, min: 0, max: 10, step: 1, fmt: (v) => t('risk.social.helpersValue', { count: v }), onChange: (v) => setSlider('helpers', v) }),
      hh('div', { class: 'form-row' },
        hh('div', { class: 'form-row-text' }, hh('label', { class: 'label', for: 'risk-know' }, t('risk.social.knowNeighbors')), hh('p', { class: 'hint', id: 'risk-know-hint' }, t('risk.social.knowNeighborsHint'))),
        hh('div', { class: 'form-row-control' }, knowSelect)),
      check('localGroups', 'risk-sw-groups'),
      check('volunteerFire', 'risk-sw-fire'),
      check('sharedResources', 'risk-sw-shared'),
      slider({ id: 'risk-sl-remote', label: t('risk.social.remoteness'), hint: t('risk.social.remotenessHint'), value: sl.remoteness, nullable: true, fmt: scale(t('risk.social.closeBy'), t('risk.social.remote')), onChange: (v) => setSlider('remoteness', v) }),
      slider({ id: 'risk-sl-urban', label: t('risk.social.urbanRural'), hint: t('risk.social.urbanRuralHint'), value: sl.urbanRural, nullable: true, fmt: scale(t('risk.social.urban'), t('risk.social.rural')), onChange: (v) => setSlider('urbanRural', v) }),
      slider({ id: 'risk-sl-heat', label: t('risk.social.heatIndependence'), hint: t('risk.social.heatIndependenceHint'), value: sl.heatIndependence, nullable: true, fmt: scale(t('risk.social.dependent'), t('risk.social.independent')), onChange: (v) => setSlider('heatIndependence', v) }),
      sp.enabled ? slider({
        id: 'risk-sl-sp', label: t('risk.social.spWeight'), hint: t('risk.social.spWeightHint'), value: Math.min(0.1, sp.weight ?? 0.03), min: 0, max: 0.1, step: 0.01,
        fmt: (v) => fmtNumber(v, { minimumFractionDigits: 2 }),
        onChange: (v) => {
          store.update((s) => {
            s.selfProtection.weight = v;
          });
          changed();
        },
      }) : null);

    const social = use('data').get('social');
    const lang = i18n.lang();
    const caveats = (social?.caveats || []).map((cv) => cv[lang] || cv.en).filter(Boolean);
    const summary = social?.summary ? (social.summary[lang] || social.summary.en) : null;

    return ui.section({ kicker: t('risk.social.kicker'), title: t('risk.social.title'), lede: t('risk.social.lede'), cls: 'risk-social risk-noprint' },
      rows,
      ui.accordion({
        id: 'risk-research', title: t('risk.social.researchTitle'), icon: 'book-open', level: 3,
        body: () => hh('div', null,
          summary ? hh('p', { class: 'risk-sub-lede' }, summary) : null,
          hh('ul', { class: 'risk-caveats' }, caveats.map((cv) => hh('li', null, ui.icon('info', { size: 16 }), hh('span', null, cv)))),
          hh('p', { class: 'hint' }, t('risk.social.weightsNote'))),
      }));
  }

  function methodBlock() {
    const cm = c();
    const r = res();
    const fmt = (v) => fmtNumber(v, { minimumFractionDigits: 2 });
    return ui.section({ kicker: t('risk.method.kicker'), title: t('risk.method.title'), lede: t('risk.method.lede'), cls: 'risk-method' },
      rr().bandsLegend(),
      h('h3', { class: 'block-title-sm risk-method-h' }, t('risk.method.weightsTitle')),
      h('p', { class: 'hint' }, t('risk.method.weightsHint')),
      cm.weightTable(),
      cm.how({
        id: 'risk-how-overall',
        title: t('risk.method.overallTitle'),
        formula: [
          t('risk.method.overallFormula'),
          t('risk.method.bandsFormulaValues', { low: fmt(r.BAND_CUTS.low), moderate: fmt(r.BAND_CUTS.moderate), elevated: fmt(r.BAND_CUTS.elevated) }),
          t('risk.method.completenessFormula', { min: fmt(r.MIN_COMPLETENESS) }),
          t('risk.method.uncertaintyFormula'),
          t('risk.method.missingRule'),
          t('risk.method.noOutcomes'),
          t('risk.method.privacy'),
        ],
        sources: Object.values(r.SOURCES).filter((s) => s.url).map((s) => ({ title: s.name, url: s.url })),
      }));
  }

  return { render };
});
