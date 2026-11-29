P.define('risk-view:compare', (use) => {
  const { h, clear, uid } = use('util');
  const ui = use('ui');
  const store = use('store');
  const t = (k, p) => use('i18n').t(k, p);
  const c = () => use('risk-common');
  const res = () => use('resilience');

  const RANK = { low: 0, moderate: 1, elevated: 2, high: 3 };

  function diff(a, b) {
    if (!a?.band || !b?.band) return { kind: 'na', icon: 'circle-help' };
    const d = RANK[b.band] - RANK[a.band];
    const overlap = a.uncertainty && b.uncertainty && a.uncertainty[0] <= b.uncertainty[1] && b.uncertainty[0] <= a.uncertainty[1];
    if (d === 0) return { kind: 'same', icon: 'minus', overlap };
    return { kind: d < 0 ? 'lower' : 'higher', icon: d < 0 ? 'trending-down' : 'trending-up', overlap, steps: Math.abs(d) };
  }

  function diffCell(a, b, nameB) {
    const d = diff(a, b);
    return h('span', { class: ['risk-diff', `risk-diff-${d.kind}`] },
      ui.icon(d.icon, { size: 16 }),
      h('span', null, t(`risk.compare.diff.${d.kind}`, { b: nameB }), d.overlap && d.kind !== 'same' ? h('span', { class: 'risk-diff-note' }, ` ${t('risk.compare.withinUncertainty')}`) : null));
  }

  function compareForm(onSaved) {
    const id = uid('cmp-');
    const cur = store.get().location?.compare;
    let label = cur?.label || '';
    let lat = cur?.lat ?? '';
    let lon = cur?.lon ?? '';
    const err = h('p', { class: 'hint risk-form-error', role: 'alert' });
    const form = h('div', { class: 'risk-cmp-form' },
      ui.field({ id: `${id}-label`, label: t('risk.compare.formLabel'), value: label, onInput: (v) => { label = v; } }),
      h('div', { class: 'risk-cmp-coords' },
        ui.field({ id: `${id}-lat`, type: 'number', label: t('risk.compare.formLat'), value: lat, step: 'any', min: -90, max: 90, onInput: (v) => { lat = v; } }),
        ui.field({ id: `${id}-lon`, type: 'number', label: t('risk.compare.formLon'), value: lon, step: 'any', min: -180, max: 180, onInput: (v) => { lon = v; } })),
      err,
      h('div', { class: 'actions-row' }, ui.button({
        icon: 'save', label: t('risk.compare.formSave'), variant: 'secondary', attrs: { id: 'risk-cmp-save' },
        onClick: () => {
          const la = Number(lat);
          const lo = Number(lon);
          if (lat === '' || lon === '' || lat == null || lon == null || !Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
            err.textContent = t('risk.compare.formInvalid');
            return;
          }
          err.textContent = '';
          store.update((s) => {
            s.location.compare = { lat: la, lon: lo, label: String(label || '').trim().slice(0, 80) || t('risk.compare.defaultLabel') };
          });
          onSaved();
        },
      })),
      h('p', { class: 'hint' }, t('risk.compare.mapHint'), ' ', h('a', { href: '#/map/map/compare', class: 'link' }, t('risk.compare.mapLink'))));
    return form;
  }

  function render(panel) {
    const cm = c();
    const state = () => store.get();
    const scenario = () => state().resilience?.scenario || 'general';
    let ra = null;
    let rb = null;
    let editing = false;
    let busy = false;
    const setup = h('div', { class: 'risk-cmp-setup' });
    const table = h('div', { class: 'risk-cmp-results', 'aria-live': 'polite' });
    const status = h('p', { class: 'meta-line', role: 'status' });

    function locCol(which) {
      const loc = state().location?.[which];
      const title = t(`risk.compare.${which === 'saved' ? 'colA' : 'colB'}`);
      let body;
      if (which === 'saved') {
        body = loc ? cm.locationLine(loc) : h('p', null, t('risk.location.noneText'), ' ', h('a', { href: '#/map/map', class: 'link' }, t('risk.location.setOnMap')));
      } else if (!loc || editing) {
        body = compareForm(() => {
          editing = false;
          rb = null;
          draw();
        });
      } else {
        body = h('div', null, cm.locationLine(loc),
          h('div', { class: 'actions-row' },
            ui.button({ icon: 'pencil', label: t('risk.compare.change'), variant: 'ghost', size: 'sm', onClick: () => { editing = true; draw(); } }),
            ui.button({
              icon: 'x', label: t('risk.compare.remove'), variant: 'ghost', size: 'sm',
              onClick: () => {
                store.update((s) => {
                  s.location.compare = null;
                });
                rb = null;
                draw();
              },
            })));
      }
      return h('div', { class: 'risk-cmp-loc' }, h('p', { class: 'kicker' }, title), body);
    }

    async function load({ network }) {
      const s = state();
      const a = s.location?.saved;
      const b = s.location?.compare;
      const one = async (loc) => {
        if (!loc) return null;
        if (!network && !res().cachedRaw(loc.lat, loc.lon)) return null;
        return res().compute(loc.lat, loc.lon, { scenario: scenario(), network });
      };
      ra = await one(a);
      rb = await one(b);
      drawTable();
    }

    function drawTable() {
      clear(table);
      const s = state();
      const a = s.location?.saved;
      const b = s.location?.compare;
      if (!a || !b) {
        table.append(ui.empty({ icon: 'arrow-left-right', title: t('risk.compare.needBothTitle'), text: t('risk.compare.needBothText') }));
        return;
      }
      if (!ra && !rb) {
        table.append(ui.empty({ icon: 'radar', title: t('risk.index.notYetTitle'), text: t('risk.compare.notYetText') }));
        return;
      }
      const nameA = a.label || t('risk.compare.colA');
      const nameB = b.label || t('risk.compare.colB');
      const head = h('div', { class: 'risk-cmp-row risk-cmp-head', role: 'row' },
        h('span', { class: 'risk-cmp-label', role: 'columnheader' }, t('risk.method.subScore')),
        h('span', { class: 'risk-cmp-cell risk-cmp-a', role: 'columnheader' }, h('span', { class: 'risk-cmp-name' }, nameA)),
        h('span', { class: 'risk-cmp-cell risk-cmp-b', role: 'columnheader' }, h('span', { class: 'risk-cmp-name' }, nameB)),
        h('span', { class: 'risk-cmp-diff', role: 'columnheader' }, t('risk.compare.difference')));
      const row = (label, sa, sb, cls) => {
        const d = diff(sa, sb);
        return h('div', { class: ['risk-cmp-row', cls, d.kind !== 'same' && d.kind !== 'na' && 'is-diff'], role: 'row', dataset: { diff: d.kind } },
          h('span', { class: 'risk-cmp-label', role: 'rowheader' }, label),
          h('span', { class: 'risk-cmp-cell risk-cmp-a', role: 'cell' }, h('span', { class: 'risk-cmp-mobile-name' }, nameA), cm.bandChip(sa?.band)),
          h('span', { class: 'risk-cmp-cell risk-cmp-b', role: 'cell' }, h('span', { class: 'risk-cmp-mobile-name' }, nameB), cm.bandChip(sb?.band)),
          h('span', { class: 'risk-cmp-diff', role: 'cell' }, diffCell(sa, sb, nameB)));
      };
      const rows = [row(h('strong', null, t('risk.compare.overall')), ra, rb, 'risk-cmp-total')];
      for (const id of res().SUBS) {
        const sa = ra?.subs.find((x) => x.id === id);
        const sb = rb?.subs.find((x) => x.id === id);
        rows.push(row(h('span', { class: 'risk-cmp-sublabel' }, ui.icon(cm.SUB_ICONS[id], { size: 16 }), h('span', null, t(`risk.subs.${id}.title`))), sa, sb));
      }
      const nDiff = rows.filter((r) => r.classList.contains('is-diff')).length;
      table.append(...[
        h('p', { class: 'meta-line' }, t('risk.compare.summary', { count: nDiff, scenario: t(`risk.scenario.${scenario()}`) })),
        h('div', { class: 'risk-cmp', role: 'table', 'aria-label': t('risk.compare.tableLabel') }, head, rows),
        h('div', { class: 'risk-cmp-coverage' },
          h('div', null, h('p', { class: 'kicker' }, nameA), ra ? cm.coverage(ra.completeness) : h('p', { class: 'hint' }, t('risk.compare.notAnalysed'))),
          h('div', null, h('p', { class: 'kicker' }, nameB), rb ? cm.coverage(rb.completeness) : h('p', { class: 'hint' }, t('risk.compare.notAnalysed')))),
        cm.errorNotes([...(ra?.errors || []), ...(rb?.errors || [])]),
        h('p', { class: 'hint' }, t('risk.compare.howToRead')),
      ].filter(Boolean));
    }

    function draw() {
      clear(setup).append(h('div', { class: 'risk-cmp-locs' }, locCol('saved'), locCol('compare')));
      drawTable();
    }

    const analyzeBtn = ui.button({
      icon: 'radar', label: t('risk.compare.analyze'), variant: 'primary', attrs: { id: 'risk-cmp-analyze' },
      onClick: async (e) => {
        const s = state();
        if (busy || !s.location?.saved || !s.location?.compare) {
          status.textContent = t('risk.compare.needBothText');
          return;
        }
        const btn = e.currentTarget;
        busy = true;
        btn.disabled = true;
        status.textContent = t('risk.index.working');
        try {
          await load({ network: true });
          status.textContent = t('risk.index.done');
        } catch {
          status.textContent = t('risk.index.failed');
        } finally {
          busy = false;
          btn.disabled = false;
        }
      },
    });

    panel.append(ui.section({ kicker: t('risk.compare.kicker'), title: t('risk.compare.title'), lede: t('risk.compare.lede') },
      cm.note(t('risk.notPrediction'), { strong: true }),
      setup,
      cm.scenarioPicker(scenario(), (id) => {
        cm.setScenario(id);
        load({ network: false });
      }, { idPrefix: 'risk-cmp-sc' }),
      h('div', { class: 'actions-row risk-noprint' },
        analyzeBtn,
        ui.button({
          icon: 'download', label: t('risk.actions.export'), attrs: { id: 'risk-cmp-export' },
          onClick: () => cm.download('compare', cm.exportEnvelope('compare', {
            scenario: scenario(),
            a: { location: state().location?.saved, result: ra },
            b: { location: state().location?.compare, result: rb },
          })),
        }),
        ui.button({ icon: 'printer', label: t('risk.actions.print'), variant: 'ghost', onClick: () => window.print() })),
      h('p', { class: 'hint risk-noprint' }, t('risk.index.consentHint')),
      status,
      table));
    draw();
    load({ network: false });
    return null;
  }

  return { render, diff };
});
