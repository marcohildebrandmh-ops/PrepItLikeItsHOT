P.define('risk-common', (use) => {
  const util = use('util');
  const { h, fmtNumber, fmtDistance, todayISO } = util;
  const ui = use('ui');
  const t = (k, p) => use('i18n').t(k, p);
  const res = () => use('resilience');

  const SUB_ICONS = {
    hazards: 'waves', supply: 'shopping-cart', water: 'droplets', food: 'wheat', heat: 'flame',
    infra: 'hospital', evac: 'route', strategic: 'radar', social: 'users',
  };
  const SCENARIO_ICONS = {
    general: 'compass', blackout: 'power', flood: 'cloud-rain', nuclear: 'radiation', solar: 'sun',
    supply: 'package', winter: 'snowflake',
  };
  const EFFECT = {
    helps: { icon: 'circle-check', cls: 'ok' },
    neutral: { icon: 'minus', cls: 'neutral' },
    hurts: { icon: 'triangle-alert', cls: 'warning' },
    missing: { icon: 'circle-help', cls: 'unknown' },
  };

  const bandStatus = (band) => (band ? res().BAND_STATUS[band] : 'unknown');
  const bandLabel = (band) => t(`risk.band.${band || 'unknown'}`);
  const bandChip = (band) => ui.status(bandStatus(band), bandLabel(band));

  function fmtIndex(v) {
    return v == null ? '–' : fmtNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function factorValue(f) {
    if (f.value == null) return f.weight === 0 ? t('risk.factor.notSet') : t('risk.factor.missing');
    switch (f.unit) {
      case 'km': return f.beyond ? t('risk.factor.noneWithin', { distance: fmtDistance(f.value) }) : fmtDistance(f.value);
      case 'm': return fmtNumber(f.value, { style: 'unit', unit: 'meter', maximumFractionDigits: 0 });
      case 'm3s': return t('risk.factor.m3s', { value: fmtNumber(f.value, { maximumFractionDigits: f.value < 10 ? 1 : 0 }) });
      case 'ratio': return t('risk.factor.ratio', { value: fmtNumber(f.value, { maximumFractionDigits: 1 }) });
      case 'days': return t('risk.factor.days', { count: util.round(f.value, 1) });
      case 'landShare': return t('risk.factor.landShare', { value: fmtNumber(f.value, { style: 'percent', maximumFractionDigits: 0 }) });
      case 'index': return t('risk.factor.index', { value: fmtIndex(f.value) });
      case 'count': return fmtNumber(f.value);
      default: return String(f.value);
    }
  }

  function effectEl(effect) {
    const e = EFFECT[effect] || EFFECT.missing;
    return h('span', { class: ['risk-effect', `risk-effect-${e.cls}`] }, ui.icon(e.icon, { size: 16 }), h('span', null, t(`risk.effect.${effect}`)));
  }

  // Horizontal 0..1 scale with the four band zones, the plausible range and the point estimate.
  function rangeBar(score, unc, { label } = {}) {
    const cuts = res().BAND_CUTS;
    const zones = [
      ['high', 0, cuts.elevated], ['elevated', cuts.elevated, cuts.moderate],
      ['moderate', cuts.moderate, cuts.low], ['low', cuts.low, 1],
    ];
    const pct = (v) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`;
    const known = score != null && unc;
    const text = known
      ? t('risk.range.text', { band: bandLabel(res().bandOf(score)), lo: bandLabel(res().bandOf(unc[0])), hi: bandLabel(res().bandOf(unc[1])) })
      : t('risk.range.unknown');
    const bar = h('div', { class: 'risk-range', role: 'img', 'aria-label': `${label ? label + ': ' : ''}${text}` },
      h('div', { class: 'risk-range-track' }, zones.map(([band, a, b]) => h('span', {
        class: ['risk-range-zone', `risk-zone-${band}`], style: { left: pct(a), width: pct(b - a) },
      })),
      known ? h('span', { class: 'risk-range-span', style: { left: pct(unc[0]), width: pct(unc[1] - unc[0]) } }) : null,
      known ? h('span', { class: 'risk-range-dot', style: { left: pct(score) } }) : null),
      h('div', { class: 'risk-range-scale', 'aria-hidden': 'true' },
        h('span', null, t('risk.range.lessResilient')), h('span', null, t('risk.range.moreResilient'))));
    return h('div', { class: 'risk-range-wrap' }, bar, h('p', { class: 'risk-range-text' }, text));
  }

  function coverage(c) {
    const v = Math.max(0, Math.min(1, Number(c) || 0));
    const pctText = fmtNumber(v, { style: 'percent', maximumFractionDigits: 0 });
    return h('div', { class: 'risk-coverage' },
      h('span', { class: 'risk-coverage-label' }, t('risk.coverage.label')),
      h('span', { class: 'risk-meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(v * 100)), 'aria-label': t('risk.coverage.aria', { value: pctText }) },
        h('span', { class: 'risk-meter-fill', style: { width: `${(v * 100).toFixed(1)}%` } })),
      h('span', { class: 'risk-coverage-value num' }, pctText),
      h('span', { class: 'risk-coverage-note' }, t(v >= 0.8 ? 'risk.coverage.good' : v >= 0.5 ? 'risk.coverage.partial' : 'risk.coverage.low')));
  }

  function note(text, { icon = 'info', strong = false, cls } = {}) {
    return h('div', { class: ['risk-note', strong && 'risk-note-strong', cls], role: strong ? 'note' : null },
      ui.icon(icon, { size: 18 }), h('p', null, text));
  }

  function scenarioPicker(current, onChange, { idPrefix = 'risk-sc' } = {}) {
    const hint = h('p', { class: 'hint risk-scenario-hint', id: `${idPrefix}-hint`, 'aria-live': 'polite' }, t(`risk.scenarioHint.${current}`));
    const chips = res().SCENARIOS.map((id) => {
      const inputId = `${idPrefix}-${id}`;
      return h('span', { class: 'risk-chip' },
        h('input', {
          type: 'radio', name: idPrefix, id: inputId, value: id, checked: id === current, class: 'risk-chip-input',
          on: {
            change: (e) => {
              if (!e.currentTarget.checked) return;
              hint.textContent = t(`risk.scenarioHint.${id}`);
              onChange(id);
            },
          },
        }),
        h('label', { for: inputId, class: 'risk-chip-label' }, ui.icon(SCENARIO_ICONS[id], { size: 16 }), h('span', null, t(`risk.scenario.${id}`))));
    });
    return h('fieldset', { class: 'risk-scenarios', 'aria-describedby': `${idPrefix}-hint` },
      h('legend', { class: 'label' }, t('risk.scenario.legend')),
      h('div', { class: 'risk-chips' }, chips), hint);
  }

  function setScenario(id) {
    use('store').update((s) => {
      s.resilience.scenario = id;
    });
  }

  function weightTable() {
    const r = res();
    return h('div', { class: 'risk-table-wrap', tabindex: '0', role: 'region', 'aria-label': t('risk.method.weightsTitle') },
      h('table', { class: 'risk-table risk-weights' },
        h('caption', { class: 'visually-hidden' }, t('risk.method.weightsTitle')),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('risk.method.subScore')),
          r.SCENARIOS.map((sc) => h('th', { scope: 'col' }, t(`risk.scenario.${sc}`))))),
        h('tbody', null, r.SUBS.map((id) => h('tr', null, h('th', { scope: 'row' }, t(`risk.subs.${id}.title`)),
          r.SCENARIOS.map((sc) => h('td', { class: 'num' }, fmtNumber(r.WEIGHTS[sc][id], { minimumFractionDigits: 2 }))))))));
  }

  function curveText(name) {
    const pts = res().CURVES[name] || [];
    return pts.map(([x, y]) => `${fmtNumber(x)} → ${fmtIndex(y)}`).join(' · ');
  }

  // Same markup as ui.howCalculated, but never passes empty sections (null) to the accordion body.
  function how({ id, title, formula = [], inputs = [], sources = [] } = {}) {
    return ui.accordion({
      id, title: title || t('common.howCalculated'), icon: 'scale', cls: 'how', level: 4,
      body: () => h('div', { class: 'risk-how' },
        formula.length ? h('div', { class: 'how-block' }, h('p', { class: 'how-label' }, t('common.how.formula')), h('ol', { class: 'how-formula' }, formula.map((f) => h('li', null, f)))) : null,
        inputs.length ? h('div', { class: 'how-block' }, h('p', { class: 'how-label' }, t('common.how.inputs')),
          h('table', { class: 'how-inputs' }, h('tbody', null, inputs.map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', null, v)))))) : null,
        sources.length ? h('div', { class: 'how-block' }, h('p', { class: 'how-label' }, t('common.how.sources')),
          h('ul', { class: 'how-sources' }, sources.map((src) => h('li', null, ui.externalLink(src.url, src.title))))) : null),
    });
  }

  function download(prefix, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: `prepper-${prefix}-${todayISO()}.json`, class: 'visually-hidden' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function exportEnvelope(kind, data) {
    return {
      app: 'prepper', kind, exportedAt: new Date().toISOString(),
      notice: t('risk.notPrediction'),
      method: { bands: res().BAND_CUTS, scenarioWeights: res().WEIGHTS, curves: res().CURVES, social: { weights: res().SOCIAL_WEIGHTS, cap: res().SOCIAL_CAP } },
      data,
    };
  }

  function fmtCoord(v) {
    return fmtNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function locationLine(loc) {
    if (!loc) return null;
    return h('span', { class: 'risk-loc' },
      ui.icon('map-pin', { size: 16 }),
      h('span', { class: 'risk-loc-label' }, loc.label || t('risk.location.unnamed')),
      h('span', { class: 'risk-loc-coords mono' }, `${fmtCoord(loc.lat)}, ${fmtCoord(loc.lon)}`));
  }

  function errorNotes(errors = []) {
    if (!errors.length) return null;
    const declined = [...new Set(errors.filter((e) => e.kind === 'consent').map((e) => t(`risk.provider.${e.provider}`)))];
    const failed = [...new Set(errors.filter((e) => e.kind !== 'consent').map((e) => t(`risk.provider.${e.provider}`)))];
    return h('div', { class: 'risk-errors' },
      declined.length ? note(t('risk.errors.declined', { list: declined.join(', ') }), { icon: 'shield-half' }) : null,
      failed.length ? note(t('risk.errors.failed', { list: failed.join(', ') }), { icon: 'cloud-off' }) : null);
  }

  return {
    SUB_ICONS, SCENARIO_ICONS, bandStatus, bandLabel, bandChip, fmtIndex, factorValue, effectEl, rangeBar,
    coverage, note, how, scenarioPicker, setScenario, weightTable, curveText, download, exportEnvelope, locationLine,
    fmtCoord, errorNotes,
  };
});
