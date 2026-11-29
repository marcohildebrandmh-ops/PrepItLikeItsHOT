/*
  Layers tab: a dense list with one row per layer (icon, name, status, source, switch) and the
  details (provider, data sent, terms, refresh interval, cache, permission) behind a disclosure on
  the row. The nearby-infrastructure and military lists are their own top-level accordions; the
  route #/map/layers/military (or /infra) opens and scrolls to them.
*/
P.define('map-layers-tab', (use) => {
  const util = use('util');
  const { h, clear } = util;
  const ui = use('ui');
  const events = use('events');
  const store = use('store');
  const t = (k, p) => use('i18n').t(k, p);
  const layers = use('layers');
  const GROUPS = ['weather', 'space', 'hazard', 'water', 'infra', 'military', 'nature', 'custom'];
  const ANCHORS = { military: 'map-layers-military', infra: 'map-layers-infra' };

  function ttlText(min) {
    if (!min) return t('layers.tab.ttlNone');
    if (min < 60) return t('layers.tab.ttlMin', { count: min });
    return t('layers.tab.ttlHours', { count: Math.round(min / 60) });
  }

  function stateOf(l) {
    const on = layers.enabled(l.id);
    const r = layers.result(l.id);
    const cached = layers.data(l.id);
    if (!on) {
      const block = layers.blocker(l);
      if (block && block.kind !== 'nolocation') return { text: t(`layers.status.${block.kind}`), level: 'unknown' };
      return { text: t('layers.status.off'), level: null };
    }
    if (r?.loading) return { text: t('layers.status.loading'), level: null };
    if (l.tiles && !l.fetch) return { text: t('layers.status.live'), level: 'ok' };
    if (r?.error && !r.fromCache) return { text: t('layers.status.error'), level: 'warning' };
    const data = r?.data ?? cached?.data ?? null;
    if (data != null && typeof l.status === 'function') {
      try {
        const st = l.status(data);
        if (st) return { text: t(st.labelKey, st.params), level: st.level };
      } catch {
        /* fall through to the age line */
      }
    }
    const at = r?.fetchedAt ?? cached?.fetchedAt;
    if (at) return { text: t('layers.status.fetchedAge', { age: util.fmtAge(at) }), level: null };
    return { text: t('layers.status.waiting'), level: null };
  }

  function details(l) {
    const cid = layers.consentId(l);
    const consentAt = store.get().consent?.[cid];
    const cached = layers.data(l.id);
    const r = layers.result(l.id);
    const avail = layers.availability(l);
    const block = layers.blocker(l);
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
    const attr = layers.attributionText(l);
    if (attr) facts.push([t('layers.tab.attribution'), attr]);
    const errText = r?.error && layers.enabled(l.id) ? layers.errorText(r.error) : '';
    return [
      layers.note(l) ? h('p', { class: 'lt-note' }, layers.note(l)) : null,
      errText ? h('p', { class: 'lt-error' }, ui.icon('triangle-alert', { size: 14 }), errText) : null,
      h('dl', { class: 'lt-facts' }, facts.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))),
    ].filter(Boolean);
  }

  function row(l, open) {
    const id = `lt-toggle-${l.id}`;
    const panelId = `lt-details-${l.id}`;
    const avail = layers.availability(l);
    const st = stateOf(l);
    const isOpen = open.has(l.id);
    const toggle = h('input', {
      type: 'checkbox', class: 'switch', role: 'switch', id, checked: layers.enabled(l.id), dataset: { layer: l.id },
      'aria-describedby': `${id}-meta`,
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
    const panel = h('div', { class: 'lt-details', id: panelId, hidden: !isOpen }, isOpen ? details(l) : null);
    const more = h('button', {
      type: 'button', class: 'lt-more', id: `lt-more-${l.id}`, 'aria-expanded': String(isOpen), 'aria-controls': panelId,
      title: t('layers.tab.details'),
      on: {
        click: () => {
          const next = panel.hidden;
          if (next) open.add(l.id);
          else open.delete(l.id);
          more.setAttribute('aria-expanded', String(next));
          if (next && !panel.childNodes.length) panel.append(...details(l));
          panel.hidden = !next;
        },
      },
    }, h('span', { class: 'visually-hidden' }, t('layers.tab.detailsFor', { name: layers.label(l) })), ui.icon('chevron-down', { size: 18, cls: 'lt-more-icon' }));
    const statusEl = st.level ? ui.status(st.level, st.text) : h('span', { class: 'lt-state' }, st.text);
    return h('li', { class: 'lt-row', dataset: { layer: l.id } },
      h('div', { class: 'lt-head' },
        ui.icon(l.icon || 'layers', { size: 20, cls: 'lt-icon' }),
        h('div', { class: 'lt-main' },
          h('label', { class: 'lt-name', for: id }, layers.label(l),
            avail !== 'direct' ? h('span', { class: 'lyr-tag' }, t(`layers.avail.${avail}`)) : null),
          h('p', { class: 'lt-meta', id: `${id}-meta` }, statusEl, h('span', { class: 'lt-src' }, l.provider?.name || ''))),
        more,
        toggle),
      panel);
  }

  // Lists implemented by the infra module, embedded as top-level accordions when it is part of the build.
  function infraBlock(fnName, key, titleKey, icon) {
    if (!P.has('infra')) return null;
    const infra = use('infra');
    if (typeof infra[fnName] !== 'function') return null;
    return ui.accordion({
      id: ANCHORS[key], title: t(titleKey), icon, level: 2, cls: 'lt-acc',
      body: () => {
        const el = h('div', { class: 'lt-infra' });
        try {
          infra[fnName](el, { embedded: true });
        } catch (err) {
          console.error(`layers tab: ${fnName} failed`, err);
        }
        return el;
      },
    });
  }

  function render(panel, param) {
    const wrap = h('div', { class: 'layers-tab' });
    const head = h('div', { class: 'lt-top' });
    const nearby = h('section', { class: 'block lt-nearby', 'aria-label': t('layers.tab.nearby') });
    const list = h('div', { class: 'lt-list' });
    wrap.append(head, nearby, list);
    panel.appendChild(wrap);
    const open = new Set();

    const accs = {
      infra: infraBlock('renderInfraList', 'infra', 'layers.tab.infra', 'building-2'),
      military: infraBlock('renderMilitaryList', 'military', 'layers.tab.military', 'flag'),
    };
    nearby.append(...[accs.infra, accs.military].filter(Boolean));
    nearby.hidden = !accs.infra && !accs.military;

    function drawHead() {
      const all = layers.all();
      const on = all.filter((l) => layers.enabled(l.id)).length;
      clear(head).append(ui.section({ title: t('layers.tab.title'), lede: t('layers.tab.lede') },
        h('p', { class: 'meta-line' }, t('layers.tab.count', { count: all.length, on })),
        h('div', { class: 'actions-row' },
          ui.button({ icon: 'map', label: t('layers.tab.openMap'), variant: 'secondary', href: use('router').href('map', 'map') }),
          ui.button({ icon: 'sliders-horizontal', label: t('layers.tab.settings'), variant: 'ghost', href: '#/settings/layers' }))));
    }

    function drawList() {
      const focusedId = list.contains(document.activeElement) ? document.activeElement.id : null;
      const all = layers.all();
      const groups = new Map();
      for (const l of all) {
        const g = GROUPS.includes(l.group) ? l.group : 'custom';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(l);
      }
      clear(list);
      for (const g of GROUPS.filter((x) => groups.has(x))) {
        list.appendChild(h('section', { class: 'block lt-group', dataset: { group: g } },
          h('h2', { class: 'lt-group-title' }, t(`layers.groups.${g}`)),
          h('ul', { class: 'lt-rows' }, groups.get(g).map((l) => row(l, open)))));
      }
      if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    }

    function draw() {
      drawHead();
      drawList();
    }

    const redraw = util.debounce(draw, 60);
    draw();

    const target = param ? accs[param] : null;
    if (target) {
      target.toggle(true);
      // After the router has finished its own focus and scroll handling, bring the inline load
      // button (or the accordion heading) into view and focus it.
      setTimeout(() => {
        if (!target.isConnected) return;
        const btn = target.querySelector(param === 'military' ? '#infra-mil-load' : '#infra-civ-load');
        (btn || target.querySelector('.acc-btn'))?.focus({ preventScroll: true });
        (btn || target).scrollIntoView({ block: btn ? 'center' : 'start' });
      }, 250);
    }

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
