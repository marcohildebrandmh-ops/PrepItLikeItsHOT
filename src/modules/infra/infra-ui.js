P.define('infra-ui', (use) => {
  const util = use('util');
  const { h, fmtDistance, fmtAge, compassLabel } = util;
  const ui = use('ui');
  const events = use('events');
  const store = use('store');
  const infra = use('infra');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const net = () => use('net');
  const overpass = () => use('overpass');
  const PAGE = 25;
  const ESSENTIAL_ORDER = ['hospital', 'pharmacy', 'shelter', 'water', 'fire', 'police', 'supermarket', 'fuel'];
  const STRATEGIC_ORDER = ['nuclear', 'substation', 'dam', 'airport', 'port', 'rail', 'chemical'];

  function regionName(cc) {
    try {
      return new Intl.DisplayNames([i18n.lang()], { type: 'region' }).of(cc) || cc;
    } catch {
      return cc;
    }
  }

  function focusMap(lat, lon) {
    if (!P.has('map')) return;
    use('router').go('#/map/map');
    P.use('map').focus(lat, lon, 13);
  }

  function direction(deg) {
    return h('span', { class: 'infra-dir' },
      h('span', { class: 'infra-dir-arrow', style: { transform: `rotate(${Math.round(deg)}deg)` } }, ui.icon('navigation-2', { size: 12 })),
      h('span', null, compassLabel(deg)));
  }

  function row({ icon, title, sub, km, bearingDeg, lat, lon, cls, unnamed }) {
    const canFocus = P.has('map');
    const dirLabel = t('infra.dirLabel', { distance: fmtDistance(km), dir: compassLabel(bearingDeg) });
    const inner = [
      h('span', { class: 'infra-row-icon' }, ui.icon(icon, { size: 18 })),
      h('span', { class: 'infra-row-main' },
        h('span', { class: ['infra-row-title', unnamed && 'is-unnamed'] }, title),
        sub ? h('span', { class: 'infra-row-sub' }, sub) : null),
      h('span', { class: 'infra-row-dist', 'aria-label': dirLabel },
        h('span', { class: 'infra-km num' }, fmtDistance(km)),
        direction(bearingDeg)),
    ];
    if (canFocus) {
      inner.push(ui.icon('chevron-right', { size: 16, cls: 'infra-row-go' }));
      return h('li', { class: ['infra-li', cls] },
        h('button', { type: 'button', class: 'infra-row', title: t('infra.showOnMap'), on: { click: () => focusMap(lat, lon) } }, inner));
    }
    return h('li', { class: ['infra-li', cls] }, h('div', { class: 'infra-row' }, inner));
  }

  function attributionLine({ mirror, fetchedAt, extra } = {}) {
    return h('p', { class: 'source-line infra-source' },
      h('span', { class: 'source-label' }, t('common.source')), ' ',
      ui.externalLink(infra.attribution.url, infra.attribution.text),
      mirror ? h('span', null, ' · ', t('infra.via', { mirror })) : null,
      fetchedAt ? h('span', { class: 'source-age' }, ' · ', t('infra.fetchedAgo', { age: fmtAge(fetchedAt) })) : null,
      extra ? h('span', null, ' · ', extra) : null);
  }

  function legalBlock() {
    const cc = infra.countryCode();
    const note = infra.legalNote(cc);
    const kids = [h('span', { class: 'infra-note-lead' }, t('infra.notes.photo'))];
    if (note) {
      kids.push(' ', h('span', { class: 'infra-legal' },
        h('strong', null, regionName(note.country), ': '),
        t(note.textKey),
        note.verified ? null : h('em', { class: 'infra-partial' }, ' ', t('infra.legal.partial')),
        ' ', ui.externalLink(note.url, t('infra.legal.source'))));
    } else {
      kids.push(' ', t('infra.legal.generic'));
    }
    return h('p', { class: 'infra-note' }, ui.icon('camera', { size: 18, cls: 'infra-note-icon' }), h('span', null, kids));
  }

  function notes() {
    return h('div', { class: 'infra-notes', role: 'note', 'aria-label': t('infra.notes.label') },
      h('p', { class: 'infra-note infra-note-strong' }, ui.icon('triangle-alert', { size: 18, cls: 'infra-note-icon' }), h('span', null, t('infra.notes.notShelter'))),
      h('p', { class: 'infra-note' }, ui.icon('info', { size: 18, cls: 'infra-note-icon' }), h('span', null, t('infra.notes.incomplete'))),
      legalBlock());
  }

  function radiusControl(id, values, current, onPick) {
    const group = h('div', { class: 'infra-seg', role: 'radiogroup', 'aria-labelledby': `${id}-label`, id });
    const buttons = values.map((km) => h('button', {
      type: 'button', class: 'infra-seg-btn', role: 'radio', 'aria-checked': String(km === current), tabindex: km === current ? '0' : '-1',
      dataset: { km },
      on: { click: () => onPick(km) },
    }, fmtDistance(km)));
    group.append(...buttons);
    group.addEventListener('keydown', (e) => {
      const i = values.indexOf(current);
      let next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = values[Math.min(values.length - 1, i + 1)];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = values[Math.max(0, i - 1)];
      if (next != null && next !== current) {
        e.preventDefault();
        onPick(next, true);
      }
    });
    return h('div', { class: 'infra-radius' }, h('span', { class: 'label', id: `${id}-label` }, t('infra.radius')), group);
  }

  function noLocation() {
    const router = use('router');
    return ui.empty({
      icon: 'map-pin', title: t('infra.noLocation.title'), text: t('infra.noLocation.text'),
      action: { label: t('infra.noLocation.action'), icon: 'locate', href: router.href('map', 'map') },
    });
  }

  function statusLine(kind, text, action) {
    return h('div', { class: ['infra-status', `infra-status-${kind}`], role: 'status', 'aria-live': 'polite' },
      kind === 'loading' ? h('span', { class: 'infra-spinner', 'aria-hidden': 'true' }) : ui.icon({ ok: 'circle-check', offline: 'cloud-off', error: 'triangle-alert', idle: 'info', cache: 'history' }[kind] || 'info', { size: 16 }),
      h('span', { class: 'infra-status-text' }, text),
      action || null);
  }

  // Shared state machine for list views: cached entry, loading flag, last error, auto-load once consent exists.
  function listController(el, { fetch, entry, layerId, render }) {
    const st = { loading: false, error: null, partial: null, showAll: false };
    const root = h('div', { class: 'infra-view' });
    el.appendChild(root);
    const offs = [];
    let disposed = false;

    // Buttons pass their click event (a manual refresh that bypasses fresh caches); auto() passes false.
    async function load(manual) {
      if (st.loading || !infra.savedLocation() || !alive()) return;
      st.loading = true;
      st.error = null;
      paint();
      const res = await fetch(manual !== false);
      st.loading = false;
      st.error = res.ok ? null : res.error;
      st.partial = res.ok ? res.data?.failed || null : null;
      if (!disposed) paint();
    }

    let wasConnected = false;

    // Hosts may drop the panel without calling the cleanup; stop listening once it has left the document.
    function alive() {
      if (disposed) return false;
      if (root.isConnected) wasConnected = true;
      else if (wasConnected) {
        dispose();
        return false;
      }
      return true;
    }

    function paint() {
      if (!alive()) return;
      const active = root.contains(document.activeElement) ? document.activeElement : null;
      const focusKey = active?.dataset?.focusKey || null;
      root.replaceChildren(render({ st, load, paint, entry: entry() }));
      if (focusKey) root.querySelector(`[data-focus-key="${focusKey}"]`)?.focus({ preventScroll: true });
    }

    function dispose() {
      disposed = true;
      offs.forEach((off) => off());
    }

    function auto() {
      const e = entry();
      if (infra.savedLocation() && net().online() && !infra.isFresh(e) && overpass().hasConsent()) load(false);
    }

    offs.push(
      events.on('location:change', () => {
        paint();
        auto();
      }),
      events.on('layer:data', (p) => {
        if (p?.id === layerId && !st.loading) paint();
      }),
      events.on('online:change', paint),
    );
    paint();
    auto();
    return { load, paint, st, auto, dispose };
  }

  function stateLine({ st, load, entry, count, countKey, radiusKm }) {
    const online = net().online();
    if (st.loading) return statusLine('loading', t('infra.state.loading'));
    const age = entry ? fmtAge(entry.fetchedAt) : null;
    if (entry && !online) return statusLine('offline', t('infra.state.offline', { age }));
    if (entry && st.error) {
      return statusLine('cache', t('infra.state.staleError', { age, error: overpass().errorText(st.error) }),
        ui.button({ label: t('common.actions.retry'), icon: 'refresh-cw', variant: 'ghost', size: 'sm', onClick: load }));
    }
    if (entry) return statusLine('ok', `${t(countKey, { count, radius: fmtDistance(radiusKm) })} · ${t('infra.state.offlineReady', { age })}`);
    if (!online) return statusLine('offline', t('infra.state.offlineEmpty'));
    if (st.error) {
      return statusLine('error', overpass().errorText(st.error),
        ui.button({ label: t('common.actions.retry'), icon: 'refresh-cw', variant: 'secondary', size: 'sm', onClick: load }));
    }
    return statusLine('idle', t('infra.state.idle'));
  }

  // ---------- Military list ----------

  function militaryExtras({ from, R, paint }) {
    const wrap = h('div', { class: 'infra-extras' });
    const enabled = !!store.get().layers?.militaryWikidata;
    const cc = infra.countryCode();
    const wd = infra.wikidataCached();
    const switchId = 'infra-wd-toggle';
    wrap.appendChild(h('div', { class: 'form-row infra-wd-row' },
      h('div', { class: 'form-row-text' },
        h('label', { class: 'label', for: switchId }, t('infra.wikidata.toggle')),
        h('p', { class: 'hint', id: `${switchId}-hint` }, t('infra.wikidata.hint'))),
      h('div', { class: 'form-row-control' }, h('input', {
        id: switchId, type: 'checkbox', class: 'switch', role: 'switch', checked: enabled, 'aria-describedby': `${switchId}-hint`,
        dataset: { focusKey: 'wd-toggle' },
        on: {
          change: async (e) => {
            const on = e.currentTarget.checked;
            store.update((s) => {
              s.layers.militaryWikidata = on;
            });
            if (on && !infra.isFresh(infra.wikidataCached())) {
              await infra.fetchWikidata({ interactive: true });
            }
            paint();
          },
        },
      }))));
    if (enabled) {
      if (!cc || !wd) {
        wrap.appendChild(h('p', { class: 'hint' }, cc ? t('infra.wikidata.notLoaded') : t('infra.wikidata.noCountry')));
      } else {
        const items = wd.data.items.map((s) => infra.withGeo(s, from, wd.fetchedAt)).filter((s) => s.km <= R).sort((a, b) => a.km - b.km);
        wrap.appendChild(h('h3', { class: 'infra-sub-h' }, t('infra.wikidata.title'), ' ', h('span', { class: 'infra-count num' }, String(items.length))));
        wrap.appendChild(h('p', { class: 'hint' }, t('infra.wikidata.label')));
        if (items.length) {
          wrap.appendChild(h('ol', { class: 'infra-rows infra-rows-wd' }, items.slice(0, 20).map((s) => row({
            icon: 'book-open', title: s.n || t('infra.unnamed'), unnamed: !s.n, sub: t('infra.wikidata.entry'), km: s.km, bearingDeg: s.bearingDeg, lat: s.la, lon: s.lo,
          }))));
        } else {
          wrap.appendChild(h('p', { class: 'hint' }, t('infra.wikidata.none', { radius: fmtDistance(R) })));
        }
        wrap.appendChild(h('p', { class: 'source-line' }, h('span', { class: 'source-label' }, t('common.source')), ' ',
          ui.externalLink('https://www.wikidata.org/wiki/Wikidata:Licensing', t('infra.wikidata.attribution')),
          h('span', { class: 'source-age' }, ' · ', t('infra.fetchedAgo', { age: fmtAge(wd.fetchedAt) }))));
      }
    }
    const byo = infra.byoCached();
    if (byo.length) {
      wrap.appendChild(h('h3', { class: 'infra-sub-h' }, t('infra.byo.title')));
      for (const b of byo) {
        const items = b.items.map((s) => infra.withGeo(s, from, b.fetchedAt)).filter((s) => s.km <= R).sort((a, b2) => a.km - b2.km);
        wrap.appendChild(h('p', { class: 'hint' }, t('infra.byo.source', { label: b.entry.label || b.entry.id, count: items.length })));
        if (b.missing) {
          wrap.appendChild(ui.button({
            label: t('infra.byo.load'), icon: 'download', variant: 'secondary', size: 'sm',
            onClick: async () => {
              await infra.fetchByo({ interactive: true });
              paint();
            },
          }));
        } else if (items.length) {
          wrap.appendChild(h('ol', { class: 'infra-rows' }, items.slice(0, 50).map((s) => row({
            icon: 'map-pin', title: s.n || t('infra.unnamed'), unnamed: !s.n, sub: t('infra.military.customSource', { source: b.entry.label || b.entry.id }), km: s.km, bearingDeg: s.bearingDeg, lat: s.la, lon: s.lo,
          }))));
        }
      }
    }
    return wrap;
  }

  function renderMilitaryList(el, { embedded = false } = {}) {
    const ctl = listController(el, {
      layerId: 'military',
      fetch: (force) => infra.fetchMilitary({ radiusKm: infra.militaryRadius(), force }),
      entry: () => infra.militaryEntry(infra.savedLocation(), infra.militaryRadius()),
      render: ({ st, load, paint, entry }) => {
        const from = infra.savedLocation();
        const R = infra.militaryRadius();
        const head = [
          embedded ? null : h('p', { class: 'kicker' }, t('infra.military.kicker')),
          embedded ? null : h('h2', { class: 'block-title' }, t('infra.military.title')),
          h('p', { class: 'block-lede' }, t('infra.military.purpose')),
          notes(),
        ];
        if (!from) return h('section', { class: 'block infra-mil' }, head, noLocation(), attributionLine());
        const sites = infra.militarySites(entry, from, R);
        const pick = (km, viaKeyboard) => {
          if (km === infra.militaryRadius()) return;
          infra.setMilitaryRadius(km);
          st.showAll = false;
          paint();
          if (viaKeyboard) el.querySelector(`.infra-mil [data-km="${km}"]`)?.focus();
          const e = infra.militaryEntry(from, km);
          if (!infra.isFresh(e) && net().online() && (overpass().hasConsent() || entry)) load(false);
        };
        const controls = h('div', { class: 'infra-controls' },
          radiusControl('infra-mil-radius', infra.MIL_RADII, R, pick),
          ui.button({
            label: entry ? t('common.actions.refresh') : t('infra.military.loadButton'), icon: entry ? 'refresh-cw' : 'download', variant: entry ? 'ghost' : 'primary',
            attrs: { id: 'infra-mil-load', 'data-focus-key': 'mil-load' }, disabled: st.loading || !net().online(), onClick: load,
          }));
        const body = [];
        if (entry) {
          if (sites.length) {
            const shown = st.showAll ? sites : sites.slice(0, PAGE);
            body.push(h('ol', { class: 'infra-rows', id: 'infra-mil-rows', 'aria-label': t('infra.military.listLabel') }, shown.map((s) => row({
              icon: s.ty === 'airfield' ? 'plane' : 'flag', title: s.n || t('infra.unnamed'), unnamed: !s.n,
              sub: [t(`infra.military.types.${s.ty}`), s.op ? t('infra.operator', { operator: s.op }) : null].filter(Boolean).join(' · '),
              km: s.km, bearingDeg: s.bearingDeg, lat: s.la, lon: s.lo,
            }))));
            if (sites.length > shown.length) {
              body.push(h('div', { class: 'actions-row' }, ui.button({
                label: t('infra.showAll', { count: sites.length }), variant: 'secondary', size: 'sm',
                onClick: () => {
                  st.showAll = true;
                  paint();
                },
              })));
            }
          } else {
            body.push(ui.empty({ icon: 'flag', title: t('infra.military.emptyTitle', { radius: fmtDistance(R) }), text: t('infra.military.emptyText') }));
          }
        }
        return h('section', { class: 'block infra-mil' }, head, controls,
          stateLine({ st, load, entry, count: sites.length, countKey: 'infra.military.count', radiusKm: R }),
          body,
          attributionLine({ mirror: entry?.data?.mirror, fetchedAt: entry?.fetchedAt }),
          militaryExtras({ from, R, paint }));
      },
    });
    return () => ctl.dispose();
  }

  // ---------- Civil infrastructure list ----------

  function renderInfraList(el, { embedded = false } = {}) {
    const ctl = listController(el, {
      layerId: 'infra',
      fetch: (force) => infra.fetchAmenities({ radiusKm: infra.infraRadius(), force }),
      entry: () => infra.amenityEntry(infra.savedLocation(), infra.infraRadius()),
      render: ({ st, load, paint, entry }) => {
        const from = infra.savedLocation();
        const R = infra.infraRadius();
        const head = [
          embedded ? null : h('p', { class: 'kicker' }, t('infra.civil.kicker')),
          embedded ? null : h('h2', { class: 'block-title' }, t('infra.civil.title')),
          h('p', { class: 'block-lede' }, t('infra.civil.lede')),
        ];
        if (!from) return h('section', { class: 'block infra-civil' }, head, noLocation(), attributionLine());
        const pick = (km, viaKeyboard) => {
          if (km === infra.infraRadius()) return;
          infra.setInfraRadius(km);
          paint();
          if (viaKeyboard) el.querySelector(`.infra-civil [data-km="${km}"]`)?.focus();
          if (!infra.isFresh(infra.amenityEntry(from, km)) && net().online() && (overpass().hasConsent() || entry)) load(false);
        };
        const list = infra.amenityList(from, entry);
        const group = (ids, titleKey) => {
          const rows = ids.map((id) => {
            const k = infra.kind(id);
            const near = list.find((i) => i.k === id);
            const r = entry ? entry.data.radii?.[id] ?? infra.kindRadius(id, R) : infra.kindRadius(id, R);
            if (!near) {
              const notLoaded = entry?.data?.radii?.[id] == null;
              return h('li', { class: 'infra-li is-none' }, h('div', { class: 'infra-row' },
                h('span', { class: 'infra-row-icon' }, ui.icon(k.icon, { size: 18 })),
                h('span', { class: 'infra-row-main' }, h('span', { class: 'infra-row-title' }, t(`infra.kinds.${id}`)),
                  h('span', { class: 'infra-row-sub' }, notLoaded ? t('infra.civil.notLoaded') : t('infra.civil.noneWithin', { radius: fmtDistance(r) })))));
            }
            const n = list.filter((i) => i.k === id).length;
            return row({
              icon: k.icon, title: t(`infra.kinds.${id}`), cls: `infra-kind-${id}`,
              sub: [near.n || t('infra.unnamed'), near.s ? t(`infra.sub.${near.s}`) : null, t('infra.civil.within', { count: n, radius: fmtDistance(r) })].filter(Boolean).join(' · '),
              km: near.km, bearingDeg: near.bearingDeg, lat: near.la, lon: near.lo,
            });
          });
          return [h('h3', { class: 'infra-sub-h' }, t(titleKey)), h('ol', { class: 'infra-rows' }, rows)];
        };
        return h('section', { class: 'block infra-civil' }, head,
          h('div', { class: 'infra-controls' },
            radiusControl('infra-civ-radius', infra.INFRA_RADII, R, pick),
            ui.button({
              label: entry ? t('common.actions.refresh') : t('infra.load'), icon: entry ? 'refresh-cw' : 'download', variant: entry ? 'ghost' : 'primary',
              attrs: { id: 'infra-civ-load', 'data-focus-key': 'civ-load' }, disabled: st.loading || !net().online(), onClick: load,
            })),
          stateLine({ st, load, entry, count: entry ? entry.data.items.length : 0, countKey: 'infra.civil.count', radiusKm: R }),
          !st.loading && st.partial ? st.partial.map((f) => statusLine('cache', t(`infra.partial.${f.part}`, { error: f.message || '' }),
            ui.button({ label: t('common.actions.retry'), icon: 'refresh-cw', variant: 'ghost', size: 'sm', onClick: load }))) : null,
          entry ? [group(ESSENTIAL_ORDER, 'infra.civil.essentials'), group(STRATEGIC_ORDER, 'infra.civil.strategic')] : null,
          h('p', { class: 'hint infra-civil-notes' }, t('infra.civil.shelterTags'), ' ', t('infra.civil.waterNote')),
          attributionLine({ mirror: entry?.data?.mirror, fetchedAt: entry?.fetchedAt }));
      },
    });
    return () => ctl.dispose();
  }

  return { renderMilitaryList, renderInfraList, notes };
});
