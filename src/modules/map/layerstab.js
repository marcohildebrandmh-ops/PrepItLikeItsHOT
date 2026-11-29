/* Layers tab: every registered layer with provider, data sent, terms, refresh interval, cache and consent. */
P.define('map-layers-tab', (use) => {
  const util = use('util');
  const { h, clear } = util;
  const ui = use('ui');
  const events = use('events');
  const store = use('store');
  const t = (k, p) => use('i18n').t(k, p);
  const layers = use('layers');
  const GROUPS = ['weather', 'space', 'hazard', 'water', 'infra', 'military', 'nature', 'custom'];

  function ttlText(min) {
    if (!min) return t('layers.tab.ttlNone');
    if (min < 60) return t('layers.tab.ttlMin', { count: min });
    return t('layers.tab.ttlHours', { count: Math.round(min / 60) });
  }

  function row(l) {
    const cid = layers.consentId(l);
    const consentAt = store.get().consent?.[cid];
    const cached = layers.data(l.id);
    const r = layers.result(l.id);
    const avail = layers.availability(l);
    const block = layers.blocker(l);
    const id = `lt-toggle-${l.id}`;
    const toggle = h('input', {
      type: 'checkbox', class: 'switch', role: 'switch', id, checked: layers.enabled(l.id), dataset: { layer: l.id },
      on: {
        change: async (e) => {
          const el = e.currentTarget;
          el.disabled = true;
          const ok = await layers.setEnabled(l.id, el.checked);
          el.disabled = false;
          if (!ok) el.checked = layers.enabled(l.id);
        },
      },
    });
    const facts = [
      [t('layers.tab.provider'), l.provider?.url ? ui.externalLink(l.provider.url, l.provider.name) : (l.provider?.name || '–')],
      [t('layers.tab.dataSent'), layers.dataSent(l)],
      [t('layers.tab.access'), h('span', null, t(`layers.avail.${avail}Long`), block && block.kind !== 'nolocation' ? h('span', { class: 'hint lt-block' }, ` · ${layers.errorText(block)}`) : null)],
      [t('layers.tab.ttl'), l.tiles && !l.fetch ? t('layers.tab.liveTiles') : ttlText(l.ttlMin)],
      [t('layers.tab.lastFetched'), cached ? h('span', null, util.fmtAge(cached.fetchedAt), ' ', h('span', { class: 'badge badge-cache' }, ui.icon('database', { size: 14 }), t('layers.tab.cached'))) : (l.tiles && !l.fetch ? t('layers.tab.notCached') : t('common.time.never'))],
      [t('layers.tab.consent'), l.provider?.consentHandled ? t('layers.tab.consentHandled') : consentAt
        ? h('span', { class: 'lt-consent' }, t('layers.tab.consentSince', { date: util.fmtDate(consentAt) }), ' ',
          ui.button({ label: t('layers.tab.revoke'), variant: 'ghost', size: 'sm', onClick: () => { layers.revoke(l.id); ui.toast(t('layers.tab.revoked'), 'ok'); } }))
        : t('layers.tab.consentNone')],
    ];
    if (l.provider?.terms) facts.push([t('layers.tab.terms'), ui.externalLink(l.provider.terms, t('layers.tab.termsLink'))]);
    if (l.provider?.license) facts.push([t('layers.tab.license'), l.provider.license]);
    const errText = r?.error && layers.enabled(l.id) ? layers.errorText(r.error) : '';
    return h('li', { class: 'lt-row', dataset: { layer: l.id } },
      h('div', { class: 'lt-head' },
        ui.icon(l.icon || 'layers', { size: 20, cls: 'lt-icon' }),
        h('label', { class: 'lt-name', for: id }, layers.label(l)),
        avail !== 'direct' ? h('span', { class: 'lyr-tag' }, t(`layers.avail.${avail}`)) : null,
        toggle),
      layers.note(l) ? h('p', { class: 'lt-note' }, layers.note(l)) : null,
      errText ? h('p', { class: 'lt-error' }, ui.icon('triangle-alert', { size: 14 }), errText) : null,
      h('dl', { class: 'lt-facts' }, facts.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))));
  }

  // Lists implemented by the infra module (OVERPASS agent), embedded when it is part of the build.
  function infraBlock(fnName, id, titleKey, icon) {
    if (!P.has('infra')) return null;
    const infra = use('infra');
    if (typeof infra[fnName] !== 'function') return null;
    return ui.accordion({
      id, title: t(titleKey), icon, level: 3,
      body: () => {
        const el = h('div', { class: 'lt-infra' });
        try {
          infra[fnName](el);
        } catch (err) {
          console.error(`layers tab: ${fnName} failed`, err);
        }
        return el;
      },
    });
  }

  function render(panel) {
    const wrap = h('div', { class: 'layers-tab' });
    panel.appendChild(wrap);

    function draw() {
      const focusedId = document.activeElement?.id;
      clear(wrap);
      const all = layers.all();
      const groups = new Map();
      for (const l of all) {
        const g = GROUPS.includes(l.group) ? l.group : 'custom';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(l);
      }
      const on = all.filter((l) => layers.enabled(l.id)).length;
      wrap.append(ui.section({ title: t('layers.tab.title'), lede: t('layers.tab.lede') },
        h('p', { class: 'meta-line' }, t('layers.tab.count', { count: all.length, on })),
        h('div', { class: 'actions-row' },
          ui.button({ icon: 'map', label: t('layers.tab.openMap'), variant: 'secondary', href: use('router').href('map', 'map') }),
          ui.button({ icon: 'sliders-horizontal', label: t('layers.tab.settings'), variant: 'ghost', href: '#/settings/layers' }))));
      for (const g of GROUPS.filter((x) => groups.has(x))) {
        wrap.appendChild(h('section', { class: 'block lt-group', dataset: { group: g } },
          h('h2', { class: 'block-title block-title-sm' }, t(`layers.groups.${g}`)),
          h('ul', { class: 'lt-rows' }, groups.get(g).map(row))));
      }
      const extra = [
        infraBlock('renderInfraList', 'map-layers-infra', 'layers.tab.infra', 'building-2'),
        infraBlock('renderMilitaryList', 'map-layers-military', 'layers.tab.military', 'shield'),
      ].filter(Boolean);
      if (extra.length) wrap.appendChild(h('section', { class: 'block lt-group lt-extra' }, extra));
      if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    }

    const redraw = util.debounce(draw, 60);
    draw();
    const offs = [
      events.on('layer:data', ({ loading } = {}) => { if (!loading) redraw(); }),
      events.on('state:change', (c) => { if (c.some((k) => ['consent', 'layers', 'byo', 'location'].includes(k))) redraw(); }),
    ];
    return () => {
      redraw.cancel();
      offs.forEach((off) => off());
    };
  }

  return { render };
});
