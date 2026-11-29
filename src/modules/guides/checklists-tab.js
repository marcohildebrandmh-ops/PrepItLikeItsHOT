P.define('guides:checklists', (use) => {
  const { h, clear, fmtNumber, fmtDate } = use('util');
  const ui = use('ui');
  const store = use('store');
  const router = use('router');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const lib = () => use('guides:lib');
  let viewCountry = null;

  const fmtRange = (min, max, fmt) => (min != null && max != null && min !== max ? `${fmt(min)}–${fmt(max)}` : fmt(min ?? max));
  const days = (n) => fmtNumber(n, { maximumFractionDigits: 0 });
  const litres = (n) => fmtNumber(n, { maximumFractionDigits: 1 });

  function countriesWithData() {
    const all = lib().official().countries || {};
    return Object.keys(all).filter((cc) => cc !== 'INTL' && all[cc]?.kit?.length);
  }

  function sourceById(id) {
    return id ? lib().sourceIndex().get(id) || null : null;
  }

  function srcLine(id) {
    const src = sourceById(id);
    if (!src) return null;
    return h('p', { class: 'source-line g-source-line' },
      h('span', { class: 'source-label' }, t('common.source')), ' ',
      ui.externalLink(src.url, src.title), ' ',
      h('span', { class: 'source-age' }, `· ${t('guides.sources.retrieved', { date: fmtDate(src.retrieved) })}`));
  }

  function kitRow(state, kitId, onChange) {
    const st = lib().kitStatus(state, kitId);
    const id = `g-kit-${kitId}`;
    let status;
    if (st.inInventory) {
      const names = st.items.slice(0, 3).map((it) => it.name).filter(Boolean);
      const extra = st.items.length > 3 ? ` +${st.items.length - 3}` : '';
      status = h('span', { class: 'g-kit-status' }, ui.status('ok', t('guides.checklists.have')),
        names.length ? h('span', { class: 'g-kit-match' }, names.join(', ') + extra) : h('span', { class: 'g-kit-match' }, t('guides.checklists.fromHeating')));
    } else if (st.manual) {
      status = h('span', { class: 'g-kit-status' }, ui.status('ok', t('guides.checklists.ticked')));
    } else {
      status = h('span', { class: 'g-kit-status' }, ui.status('watch', t('guides.checklists.missing')));
    }
    const canAdd = !st.inInventory && P.has('inventory') && typeof use('inventory').openAdd === 'function';
    return h('li', { class: 'g-kit-row', dataset: { kit: kitId, ready: String(st.ready) } },
      h('label', { class: 'g-kit-label', for: id },
        h('input', {
          type: 'checkbox', class: 'check', id, checked: st.manual || st.inInventory, disabled: st.inInventory,
          'aria-describedby': `${id}-status`,
          on: { change: (e) => onChange(kitId, e.currentTarget.checked) },
        }),
        h('span', null, t(`guides.kit.${kitId}`))),
      h('span', { id: `${id}-status`, class: 'g-kit-state' }, status),
      canAdd ? ui.button({
        icon: 'plus', variant: 'ghost', size: 'sm', iconOnly: true, label: t('guides.checklists.addToInventory', { item: t(`guides.kit.${kitId}`) }),
        onClick: () => use('inventory').openAdd({ name: t(`guides.kit.${kitId}`), category: lib().kitCategory(kitId) }),
      }) : h('span', { class: 'g-kit-spacer', 'aria-hidden': 'true' }));
  }

  function kitBlock(container) {
    const state = store.get();
    const own = lib().kitCountry(state);
    const list = countriesWithData();
    const cc = viewCountry && list.includes(viewCountry) ? viewCountry : own.code;
    const c = lib().official().countries[cc];
    const kit = c.kit || [];
    const ready = kit.filter((k) => lib().kitStatus(state, k).ready).length;
    const items = Array.isArray(state.inventory?.items) ? state.inventory.items : [];
    const kitSrc = Object.entries(c.sources || {}).find(([, s]) => /check|kit|list|vorrat|bevorrat|supplies|sjekk|72/i.test(s.title))?.[0] || Object.keys(c.sources || {})[0];

    const select = h('select', {
      id: 'g-kit-country', class: 'select',
      on: {
        change: (e) => {
          viewCountry = e.currentTarget.value;
          rerender(container);
        },
      },
    }, list.map((code) => h('option', { value: code, selected: code === cc }, lib().countryName(code)))
      .sort((a, b) => a.textContent.localeCompare(b.textContent, i18n.locale())));

    const onChange = (kitId, value) => {
      lib().setCheck('kit', kitId, value);
      rerender(container);
      container.querySelector(`#g-kit-${kitId}`)?.focus();
    };

    return ui.section({
      kicker: t('guides.checklists.kicker'),
      title: t('guides.checklists.title'),
      lede: own.fallback && cc === own.code
        ? t('guides.checklists.ledeFallback', { authority: c.authority?.name || lib().countryName(cc) })
        : t('guides.checklists.lede', { authority: c.authority?.name || lib().countryName(cc), country: lib().countryName(cc) }),
    },
    h('div', { class: 'g-kit-tools' },
      h('div', { class: 'field g-kit-country' }, h('label', { class: 'label', for: 'g-kit-country' }, t('guides.checklists.countryLabel')), select),
      h('div', { class: 'g-kit-progress' },
        h('span', { class: 'g-kit-count num' }, t('guides.checklists.ready', { done: ready, total: kit.length })),
        h('span', { class: 'g-bar', 'aria-hidden': 'true' }, h('span', { class: 'g-bar-fill', style: { width: `${kit.length ? Math.round((ready / kit.length) * 100) : 0}%` } })))),
    items.length ? null : h('p', { class: 'hint g-kit-empty' }, t('guides.checklists.inventoryEmpty'), ' ',
      h('a', { class: 'link', href: router.href('inventory') }, t('guides.checklists.openInventory'))),
    h('ul', { class: 'g-kit' }, kit.map((k) => kitRow(state, k, onChange))),
    h('p', { class: 'hint' }, t('guides.checklists.matchHint')),
    srcLine(kitSrc));
  }

  function daysBlock() {
    const state = store.get();
    const own = lib().kitCountry(state);
    const c = lib().official().countries[own.code];
    const d = c.days || {};
    const w = c.waterLPerPersonDay || {};
    const dayValue = d.value != null ? t('guides.checklists.daysValue', { count: d.value }) : t('guides.checklists.daysUnstated');
    const dayRange = d.min != null && d.max != null && d.min !== d.max ? t('guides.checklists.daysRange', { min: days(d.min), max: days(d.max) }) : null;
    const water = w.value != null ? t('guides.checklists.waterValue', { value: fmtRange(w.min, w.max, litres) }) : t('guides.checklists.waterUnstated');
    return ui.section({
      title: t('guides.checklists.daysTitle'),
      lede: own.fallback ? t('guides.checklists.daysLedeFallback', { country: lib().countryName(own.code) }) : t('guides.checklists.daysLede', { country: lib().countryName(own.code) }),
    },
    h('div', { class: 'kpi-list g-days' },
      ui.kpi({ icon: 'calendar', label: t('guides.checklists.daysLabel'), value: dayValue, sub: dayRange }),
      ui.kpi({ icon: 'droplet', label: t('guides.checklists.waterLabel'), value: water, sub: /derived/i.test(w.note || '') ? t('guides.checklists.derived') : null })),
    srcLine(d.source),
    w.source && w.source !== d.source ? srcLine(w.source) : null);
  }

  function compareBlock() {
    const state = store.get();
    const own = lib().kitCountry(state).code;
    const all = lib().official().countries;
    const codes = countriesWithData();
    const rows = codes.map((cc) => ({ cc, d: all[cc].days || {}, w: all[cc].waterLPerPersonDay || {} }))
      .sort((a, b) => (a.cc === own ? -1 : b.cc === own ? 1 : lib().countryName(a.cc).localeCompare(lib().countryName(b.cc), i18n.locale())));
    const dVals = rows.flatMap((r) => [r.d.min, r.d.max, r.d.value]).filter((x) => x != null);
    const wVals = rows.flatMap((r) => [r.w.min, r.w.max, r.w.value]).filter((x) => x != null);
    const summary = t('guides.checklists.compareSummary', {
      dmin: days(Math.min(...dVals)), dmax: days(Math.max(...dVals)), wmin: litres(Math.min(...wVals)), wmax: litres(Math.max(...wVals)),
    });
    const cell = (src) => {
      const s = sourceById(src);
      return s ? ui.externalLink(s.url, s.id.toUpperCase(), { cls: 'g-src-short' }) : '–';
    };
    return ui.section({ title: t('guides.checklists.compareTitle'), lede: summary },
      h('div', { class: 'g-table-wrap' }, h('table', { class: 'g-table' },
        h('caption', { class: 'visually-hidden' }, t('guides.checklists.compareTitle')),
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, t('guides.checklists.colCountry')),
          h('th', { scope: 'col', class: 'g-num' }, t('guides.checklists.colDays')),
          h('th', { scope: 'col', class: 'g-num' }, t('guides.checklists.colWater')),
          h('th', { scope: 'col' }, t('guides.checklists.colSources')))),
        h('tbody', null, rows.map((r) => h('tr', { class: r.cc === own ? 'is-own' : null },
          h('th', { scope: 'row' }, lib().countryName(r.cc), r.cc === own ? h('span', { class: 'g-own-badge' }, t('guides.checklists.yours')) : null),
          h('td', { class: 'g-num' }, r.d.value != null ? fmtRange(r.d.min, r.d.max, days) : t('guides.checklists.notStated')),
          h('td', { class: 'g-num' }, r.w.value != null ? fmtRange(r.w.min, r.w.max, litres) + (/derived/i.test(r.w.note || '') ? '*' : '') : t('guides.checklists.notStated')),
          h('td', { class: 'g-src-cell' }, cell(r.d.source), r.w.source && r.w.source !== r.d.source ? [' ', cell(r.w.source)] : null)))))),
      h('p', { class: 'hint' }, t('guides.checklists.compareNote')));
  }

  function rerender(container) {
    const y = window.scrollY;
    clear(container);
    container.append(kitBlock(container), daysBlock(), compareBlock());
    window.scrollTo({ top: y, behavior: 'instant' });
  }

  function render(panel) {
    const wrap = h('div', { class: 'g-checklists' });
    panel.appendChild(wrap);
    rerender(wrap);
    const off = use('events').on('state:change', (keys) => {
      if (keys.includes('inventory') || keys.includes('heating')) rerender(wrap);
    });
    return off;
  }

  return { render };
});
