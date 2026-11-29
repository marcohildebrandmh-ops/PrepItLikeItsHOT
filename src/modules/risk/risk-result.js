P.define('risk-result', (use) => {
  const util = use('util');
  const { h, fmtNumber, fmtAge } = util;
  const ui = use('ui');
  const t = (k, p) => use('i18n').t(k, p);
  const c = () => use('risk-common');
  const res = () => use('resilience');

  function overall(result) {
    const cm = c();
    const scenario = t(`risk.scenario.${result.scenario}`);
    return h('div', { class: 'risk-overall', dataset: { band: result.band || 'unknown', score: result.score ?? '' } },
      h('p', { class: 'kicker' }, t('risk.overall.kicker', { scenario })),
      h('div', { class: 'risk-overall-head' },
        h('p', { class: 'risk-overall-band' }, result.band ? t('risk.overall.headline', { band: cm.bandLabel(result.band) }) : t('risk.overall.noBand')),
        cm.bandChip(result.band)),
      h('p', { class: 'risk-overall-index' },
        t('risk.overall.index', { value: cm.fmtIndex(result.score) }),
        result.uncertainty ? h('span', { class: 'risk-overall-plaus' }, ' ', t('risk.overall.plausible', { lo: cm.fmtIndex(result.uncertainty[0]), hi: cm.fmtIndex(result.uncertainty[1]) })) : null),
      cm.rangeBar(result.score, result.uncertainty, { label: t('risk.overall.title') }),
      cm.coverage(result.completeness),
      h('p', { class: 'meta-line' },
        result.fetchedAt ? t('risk.overall.analysed', { age: fmtAge(result.fetchedAt) }) : t('risk.overall.notAnalysed')),
      cm.errorNotes(result.errors));
  }

  function factorsTable(sub) {
    const cm = c();
    return h('div', { class: 'risk-table-wrap' },
      h('table', { class: 'risk-table risk-factors' },
        h('caption', { class: 'visually-hidden' }, t('risk.factor.caption', { sub: t(`risk.subs.${sub.id}.title`) })),
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, t('risk.factor.name')),
          h('th', { scope: 'col' }, t('risk.factor.value')),
          h('th', { scope: 'col' }, t('risk.factor.effect')))),
        h('tbody', null, sub.factors.map((f) => h('tr', { class: f.effect === 'missing' ? 'is-missing' : null },
          h('th', { scope: 'row' }, h('span', { class: 'risk-factor-name' }, t(`risk.factors.${f.key}`)),
            h('span', { class: 'risk-factor-src' }, res().SOURCES[f.source]?.name || '')),
          h('td', { class: 'num' }, cm.factorValue(f)),
          h('td', null, f.weight === 0 ? h('span', { class: 'risk-effect risk-effect-neutral' }, ui.icon('minus', { size: 16 }), h('span', null, t('risk.effect.none'))) : cm.effectEl(f.effect)))))));
  }

  function tips(sub) {
    if (!sub.tips?.length) return null;
    return h('div', { class: 'risk-tips' },
      h('p', { class: 'how-label' }, t('risk.tips.title')),
      h('ul', null, sub.tips.map((tp) => h('li', null,
        ui.icon('arrow-right', { size: 16 }),
        tp.href ? h('a', { href: tp.href, class: 'link' }, t(`risk.tips.${tp.key}`)) : h('span', null, t(`risk.tips.${tp.key}`))))));
  }

  function method(sub) {
    const cm = c();
    const r = res();
    const fmtW = (w) => fmtNumber(w, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const formula = [];
    if (sub.id === 'social') {
      formula.push(t('risk.method.socialFormula', {
        c: fmtW(r.SOCIAL_WEIGHTS.cohesion), i: fmtW(r.SOCIAL_WEIGHTS.isolation), k: fmtW(r.SOCIAL_WEIGHTS.coordination), s: fmtW(r.SOCIAL_WEIGHTS.securityMax),
      }));
      formula.push(t('risk.method.socialCap', { below: fmtW(r.SOCIAL_CAP.below), cap: fmtW(r.SOCIAL_CAP.cap) }));
      formula.push(t('risk.method.socialParts'));
      for (const f of sub.factors) formula.push(`${t(`risk.factors.${f.key}`)}: ${t(`risk.factorsHelp.${f.key}`)}`);
    } else {
      formula.push(t('risk.method.subFormula'));
      for (const f of sub.factors) {
        formula.push(`${t(`risk.factors.${f.key}`)} (${t('risk.method.weight', { w: fmtW(f.weight) })}): ${cm.curveText(f.curve)}. ${t(`risk.factorsHelp.${f.key}`)}`);
      }
    }
    formula.push(t('risk.method.uncertaintyFormula'));
    formula.push(t('risk.method.bandsFormula'));
    const inputs = sub.factors.map((f) => [t(`risk.factors.${f.key}`), f.score == null ? cm.factorValue(f) : `${cm.factorValue(f)} → ${cm.fmtIndex(f.score)}`]);
    const sources = sub.sources.filter((s) => s.url).map((s) => ({ title: s.name, url: s.url }));
    if (sub.id === 'social') {
      for (const s of socialCitations()) sources.push(s);
    }
    return c().howBlock({ id: `risk-how-${sub.id}`, formula, inputs, sources });
  }

  function socialCitations() {
    const social = use('data').get('social');
    const wanted = ['prosocial-emergence', 'social-capital-recovery', 'isolation-mortality', 'urban-rural-mixed', 'self-protection-weak'];
    const out = [];
    for (const f of social?.findings || []) {
      if (!wanted.includes(f.id)) continue;
      const cit = f.citations?.[0];
      if (cit?.url) out.push({ title: `${cit.authors} (${cit.year}). ${cit.title}`, url: cit.url });
    }
    return out;
  }

  function subBody(sub) {
    const cm = c();
    return h('div', { class: 'risk-sub-body' },
      h('p', { class: 'risk-sub-lede' }, t(`risk.subs.${sub.id}.lede`)),
      cm.rangeBar(sub.score, sub.uncertainty, { label: t(`risk.subs.${sub.id}.title`) }),
      cm.coverage(sub.completeness),
      sub.id === 'strategic' ? cm.note(t('risk.strategic.caveat')) : null,
      sub.id === 'social' && sub.capped ? cm.note(t('risk.social.cappedNote')) : null,
      sub.id === 'food' ? cm.note(t('risk.food.caveat')) : null,
      factorsTable(sub),
      sub.source ? h('p', { class: 'source-line' }, h('span', { class: 'source-label' }, t('common.source')), ' ', sub.source) : null,
      tips(sub),
      method(sub));
  }

  function subList(result, { idPrefix = 'risk-sub' } = {}) {
    const cm = c();
    return h('div', { class: 'risk-subs' }, result.subs.map((sub) => ui.accordion({
      id: `${idPrefix}-${sub.id}`,
      title: t(`risk.subs.${sub.id}.title`),
      icon: cm.SUB_ICONS[sub.id],
      badge: cm.bandChip(sub.band),
      cls: 'risk-sub',
      body: () => subBody(sub),
    })));
  }

  function printSummary(result, loc) {
    const cm = c();
    return h('div', { class: 'risk-print-only' },
      h('p', null, h('strong', null, t('risk.print.title')), ' ', loc ? `${loc.label || ''} (${util.fmtCoords(loc.lat, loc.lon)})` : ''),
      h('p', null, t('risk.notPrediction')),
      h('table', { class: 'risk-table' },
        h('thead', null, h('tr', null, h('th', null, t('risk.method.subScore')), h('th', null, t('risk.print.band')), h('th', null, t('risk.coverage.label')), h('th', null, t('risk.print.factors')))),
        h('tbody', null, result.subs.map((s) => h('tr', null,
          h('th', { scope: 'row' }, t(`risk.subs.${s.id}.title`)),
          h('td', null, cm.bandLabel(s.band)),
          h('td', null, fmtNumber(s.completeness, { style: 'percent', maximumFractionDigits: 0 })),
          h('td', null, s.factors.map((f) => `${t(`risk.factors.${f.key}`)}: ${cm.factorValue(f)}`).join('; ')))))));
  }

  function bandsLegend() {
    const cm = c();
    return h('dl', { class: 'facts risk-bands' }, res().BANDS.map((b) => h('div', null,
      h('dt', null, cm.bandChip(b)), h('dd', null, t(`risk.bandMeaning.${b}`)))));
  }

  return { overall, subList, printSummary, bandsLegend, socialCitations };
});
