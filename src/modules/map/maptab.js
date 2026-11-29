/* Map tab: search, location picking, map frame, layer drawer, list panel and active layer notes. */
P.define('map-tab', (use) => {
  const util = use('util');
  const { h, clear } = util;
  const ui = use('ui');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const layers = use('layers');
  const mapApi = use('map');
  const geo = use('map-geo');
  const GROUPS = ['weather', 'space', 'hazard', 'water', 'infra', 'military', 'nature', 'custom'];
  const DRAWER_KEY = 'prepper.ui.mapDrawer';
  const LIST_LIMIT = 12;

  // A slash keeps the pair readable in locales that use a decimal comma.
  const fmtCoord = (lat, lon) => util.fmtCoords(lat, lon);

  function drawerOpen() {
    try {
      return localStorage.getItem(DRAWER_KEY) === 'open';
    } catch {
      return false;
    }
  }

  function rememberDrawer(open) {
    try {
      localStorage.setItem(DRAWER_KEY, open ? 'open' : 'closed');
    } catch {
      /* optional */
    }
  }

  function statusOf(layer) {
    const r = layers.result(layer.id);
    const cached = layers.data(layer.id);
    const data = r?.data ?? cached?.data ?? null;
    let st = null;
    if (data != null && typeof layer.status === 'function') {
      try {
        st = layer.status(data);
      } catch {
        st = null;
      }
    }
    return { r, data, fetchedAt: r?.fetchedAt ?? cached?.fetchedAt ?? null, fromCache: !!r?.fromCache, st };
  }

  function groupLabel(g) {
    return t(`layers.groups.${g}`);
  }

  function byGroup(list) {
    const groups = new Map();
    for (const l of list) {
      const g = GROUPS.includes(l.group) ? l.group : 'custom';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(l);
    }
    return GROUPS.filter((g) => groups.has(g)).map((g) => [g, groups.get(g)]);
  }

  function shortState(layer) {
    const { r, fetchedAt, fromCache } = statusOf(layer);
    const on = layers.enabled(layer.id);
    if (!on) {
      const block = layers.blocker(layer);
      if (block && block.kind !== 'nolocation') return t(`layers.status.${block.kind}`);
      return t('layers.status.off');
    }
    if (r?.loading) return t('layers.status.loading');
    if (layer.tiles && !layer.fetch) return t('layers.status.live');
    if (r?.error && !fromCache) return t('layers.status.error');
    if (fetchedAt) return fromCache ? t('layers.status.cachedAge', { age: util.fmtAge(fetchedAt) }) : t('layers.status.fetchedAge', { age: util.fmtAge(fetchedAt) });
    return t('layers.status.waiting');
  }

  function render(panel, param) {
    const offs = [];
    let pick = null;
    let resultsItems = [];
    let mounted = false;
    let disposed = false;

    const root = h('div', { class: 'map-tab' });
    const input = h('input', {
      type: 'search', class: 'input map-search-input', id: 'map-search', name: 'q', autocomplete: 'off',
      placeholder: t('map.search.placeholder'), 'aria-label': t('map.search.label'), enterkeyhint: 'search',
    });
    const searchBtn = ui.button({ icon: 'search', label: t('map.search.submit'), variant: 'primary', type: 'submit', attrs: { id: 'map-search-submit' } });
    const searchForm = h('form', { class: 'map-search', role: 'search', on: { submit: onSearch } },
      h('label', { class: 'visually-hidden', for: 'map-search' }, t('map.search.label')), input, searchBtn);
    const locateBtn = ui.button({ icon: 'locate-fixed', label: t('map.locate.button'), variant: 'secondary', onClick: onLocate, attrs: { id: 'map-locate' } });
    const drawerId = 'map-drawer';
    const drawerBtn = ui.button({ icon: 'layers', label: t('map.drawer.toggle'), variant: 'secondary', onClick: () => openDrawerFromButton(), attrs: { id: 'map-drawer-toggle', 'aria-controls': drawerId, 'aria-expanded': 'false' } });
    const drawerCount = h('span', { class: 'map-count num' });
    drawerBtn.appendChild(drawerCount);
    const bar = h('div', { class: 'map-bar' }, searchForm, h('div', { class: 'map-bar-actions' }, locateBtn, drawerBtn));
    const results = h('div', { class: 'map-results', 'aria-live': 'polite' });
    const locLine = h('div', { class: 'map-loc' });
    const drawer = h('div', { class: 'map-drawer', id: drawerId, hidden: true });
    const frame = h('div', { class: 'map-frame' });
    const pickEl = h('div', { class: 'map-pick', hidden: true, role: 'region', 'aria-label': t('map.pick.title') });
    const listEl = h('aside', { class: 'map-list', 'aria-label': t('map.list.title'), hidden: true });
    const stage = h('div', { class: 'map-stage' }, h('div', { class: 'map-main' }, frame), listEl);
    const active = h('section', { class: 'block map-active', 'aria-labelledby': 'map-active-title' });
    root.append(bar, results, locLine, stage, drawer, active);
    panel.appendChild(root);

    // Location summary --------------------------------------------------------------------
    function renderLoc() {
      const { saved, compare } = store.get().location || {};
      clear(locLine);
      if (saved) {
        locLine.appendChild(h('p', { class: 'map-loc-row' },
          ui.icon('map-pin', { size: 16, cls: 'map-loc-icon' }),
          h('span', { class: 'map-loc-k' }, t('map.location.saved')), ' ',
          h('strong', null, saved.label), ' ',
          h('span', { class: 'meta-line num' }, `${fmtCoord(saved.lat, saved.lon)} · ${t('map.location.setAt', { age: util.fmtAge(saved.setAt) })}`)));
      } else {
        locLine.appendChild(h('p', { class: 'map-loc-row hint' }, ui.icon('map-pin', { size: 16, cls: 'map-loc-icon' }), t('map.location.none')));
      }
      if (compare) {
        locLine.appendChild(h('p', { class: 'map-loc-row' },
          ui.icon('scale', { size: 16, cls: 'map-loc-icon' }),
          h('span', { class: 'map-loc-k' }, t('map.location.compare')), ' ',
          h('strong', null, compare.label), ' ',
          h('span', { class: 'meta-line num' }, fmtCoord(compare.lat, compare.lon)), ' ',
          ui.button({ label: t('map.location.clearCompare'), variant: 'ghost', size: 'sm', onClick: () => geo.clearCompare() })));
      }
    }

    // Search ------------------------------------------------------------------------------
    async function onSearch(e) {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      searchBtn.disabled = true;
      clear(results).appendChild(h('p', { class: 'meta-line' }, t('map.search.searching')));
      const r = await geo.search(q);
      searchBtn.disabled = false;
      if (disposed) return;
      clear(results);
      if (!r.ok) {
        if (r.error?.kind !== 'consent') results.appendChild(h('p', { class: 'map-error' }, ui.icon('triangle-alert', { size: 16 }), use('net').errorText(r.error)));
        return;
      }
      resultsItems = r.items;
      if (!resultsItems.length) {
        results.appendChild(h('p', { class: 'meta-line' }, t('map.search.none', { q })));
        return;
      }
      results.append(
        h('p', { class: 'map-results-head' }, h('span', null, t('map.search.results', { count: resultsItems.length })),
          ui.button({ icon: 'x', label: t('common.actions.close'), variant: 'ghost', size: 'sm', iconOnly: true, onClick: () => clear(results) })),
        h('ul', { class: 'map-results-list' }, resultsItems.map((it) => h('li', null,
          h('button', { type: 'button', class: 'map-result', on: { click: () => choose(it) } },
            ui.icon('map-pin', { size: 18, cls: 'map-result-icon' }),
            h('span', { class: 'map-result-text' }, h('span', { class: 'map-result-title' }, it.short || it.label), h('span', { class: 'map-result-sub' }, it.label)))))),
        h('p', { class: 'hint map-attr' }, t('map.search.attribution')));
      results.querySelector('.map-result')?.focus();
    }

    function choose(it) {
      clear(results);
      setPickPoint({ lat: it.lat, lon: it.lon, label: it.short || it.label, countryCode: it.countryCode, source: 'search' });
      mapApi.focus(it.lat, it.lon, 11);
    }

    async function onLocate() {
      locateBtn.disabled = true;
      const r = await geo.geolocate();
      locateBtn.disabled = false;
      if (disposed) return;
      if (!r.ok) {
        ui.toast(t(`map.locate.${r.error}`), 'warning');
        return;
      }
      setPickPoint({ lat: r.lat, lon: r.lon, label: '', countryCode: null, source: 'gps' });
      mapApi.focus(r.lat, r.lon, 11);
    }

    // Picked point --------------------------------------------------------------------------
    function setPickPoint(p) {
      pick = p ? { ...p, lat: geo.roundCoord(p.lat), lon: geo.roundCoord(p.lon) } : null;
      mapApi.setPick(pick);
      renderPick();
    }

    function renderPick() {
      clear(pickEl);
      pickEl.hidden = !pick;
      if (!pick) return;
      const title = pick.label || t('map.pick.unnamed');
      pickEl.append(
        h('div', { class: 'map-pick-text' },
          h('p', { class: 'map-pick-kicker' }, t('map.pick.title')),
          h('p', { class: 'map-pick-title' }, title),
          h('p', { class: 'meta-line num' }, `${fmtCoord(pick.lat, pick.lon)} · ${t('map.pick.rounded')}`)),
        h('div', { class: 'map-pick-actions' },
          ui.button({ icon: 'save', label: t('map.pick.save'), variant: 'primary', size: 'sm', onClick: onSave, attrs: { id: 'map-save-location' } }),
          ui.button({ icon: 'scale', label: t('map.pick.compare'), variant: 'secondary', size: 'sm', onClick: onCompare, attrs: { id: 'map-set-compare' } }),
          ui.button({ icon: 'x', label: t('map.pick.clear'), variant: 'ghost', size: 'sm', iconOnly: true, onClick: () => setPickPoint(null) })));
    }

    async function ensureLabel() {
      if (pick.label && pick.countryCode) return;
      const r = await geo.reverse(pick.lat, pick.lon);
      if (r.ok) {
        pick.label = pick.label || r.label;
        pick.countryCode = pick.countryCode || r.countryCode;
      }
    }

    async function onSave() {
      if (!pick) return;
      await ensureLabel();
      if (disposed || !pick) return;
      geo.save(pick);
      ui.toast(t('map.pick.saved', { label: pick.label || fmtCoord(pick.lat, pick.lon) }), 'ok');
      setPickPoint(null);
    }

    async function onCompare() {
      if (!pick) return;
      await ensureLabel();
      if (disposed || !pick) return;
      geo.setCompare(pick);
      ui.toast(t('map.pick.compareSet', { label: pick.label || fmtCoord(pick.lat, pick.lon) }), 'ok');
      setPickPoint(null);
    }

    // Map frame -------------------------------------------------------------------------------
    function renderPlaceholder() {
      clear(frame);
      frame.classList.remove('has-map');
      frame.append(pickEl, h('div', { class: 'map-placeholder' },
        h('span', { class: 'map-placeholder-icon' }, ui.icon('map', { size: 28 })),
        h('h2', { class: 'map-placeholder-title' }, t('map.consent.placeholderTitle')),
        h('p', { class: 'map-placeholder-text' }, t('map.consent.placeholderText')),
        h('div', { class: 'actions-row' }, ui.button({ icon: 'map', label: t('map.consent.load'), variant: 'primary', onClick: loadMap, attrs: { id: 'map-load' } })),
        h('p', { class: 'hint' }, t('map.consent.layersStillWork'))));
    }

    async function loadMap() {
      clear(frame);
      const canvas = h('div', { class: 'map-canvas', id: 'map-canvas', role: 'application', 'aria-label': t('map.canvasLabel') });
      frame.append(canvas, pickEl, h('p', { class: 'map-hint' }, ui.icon('mouse-pointer-click', { size: 14 }), t('map.pick.hint')));
      frame.classList.add('has-map');
      const map = await mapApi.mountMain(canvas);
      if (disposed) return;
      if (!map) {
        renderPlaceholder();
        return;
      }
      mounted = true;
      if (pick) mapApi.setPick(pick);
    }

    // Drawer --------------------------------------------------------------------------------
    function toggleDrawer(force) {
      const open = force ?? drawer.hidden;
      drawer.hidden = !open;
      drawerBtn.setAttribute('aria-expanded', String(open));
      rememberDrawer(open);
      if (open) renderDrawer();
      return open;
    }

    function openDrawerFromButton() {
      if (toggleDrawer()) drawer.scrollIntoView({ block: 'start', behavior: ui.motionOK() ? 'smooth' : 'auto' });
    }

    async function onToggle(layer, inputEl) {
      const want = inputEl.checked;
      inputEl.disabled = true;
      const ok = await layers.setEnabled(layer.id, want);
      inputEl.disabled = false;
      if (!ok) inputEl.checked = layers.enabled(layer.id);
      renderAll();
    }

    function renderDrawer() {
      const all = layers.all();
      const on = all.filter((l) => layers.enabled(l.id)).length;
      drawerCount.textContent = on ? ` · ${t('map.drawer.countOn', { count: on })}` : '';
      if (drawer.hidden) return;
      const focusedId = document.activeElement?.id;
      clear(drawer);
      drawer.append(h('div', { class: 'map-drawer-head' },
        h('h2', { class: 'map-drawer-title' }, t('map.drawer.title')),
        h('p', { class: 'hint' }, t('map.drawer.lede'))));
      const grid = h('div', { class: 'map-drawer-groups' });
      for (const [g, list] of byGroup(all)) {
        grid.appendChild(h('section', { class: 'lyr-group' },
          h('h3', { class: 'lyr-group-title' }, groupLabel(g)),
          h('ul', { class: 'lyr-rows' }, list.map((l) => {
            const id = `lyr-toggle-${l.id}`;
            const inp = h('input', {
              type: 'checkbox', class: 'switch', role: 'switch', id, checked: layers.enabled(l.id),
              dataset: { layer: l.id }, 'aria-describedby': `${id}-sub`,
              on: { change: (e) => onToggle(l, e.currentTarget) },
            });
            const avail = layers.availability(l);
            return h('li', { class: 'lyr-row', dataset: { layer: l.id } },
              ui.icon(l.icon || 'layers', { size: 18, cls: 'lyr-row-icon' }),
              h('label', { class: 'lyr-row-text', for: id },
                h('span', { class: 'lyr-row-name' }, layers.label(l), avail !== 'direct' ? h('span', { class: 'lyr-tag' }, t(`layers.avail.${avail}`)) : null),
                h('span', { class: 'lyr-row-sub', id: `${id}-sub` }, `${l.provider?.name || ''} · ${shortState(l)}`)),
              inp);
          }))));
      }
      drawer.appendChild(grid);
      if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    }

    // List panel ------------------------------------------------------------------------------
    const expanded = new Set();
    function renderList() {
      const from = layers.from();
      const listable = layers.enabledLayers().filter((l) => typeof l.list === 'function');
      const sections = [];
      for (const l of listable) {
        const { data } = statusOf(l);
        if (data == null) continue;
        let rows = [];
        try {
          rows = l.list(data, from) || [];
        } catch {
          rows = [];
        }
        const all = expanded.has(l.id);
        const shown = all ? rows : rows.slice(0, LIST_LIMIT);
        sections.push(h('section', { class: 'map-list-sec', dataset: { layer: l.id } },
          h('h3', { class: 'map-list-title' }, ui.icon(l.icon || 'layers', { size: 16 }), h('span', null, layers.label(l)), h('span', { class: 'map-list-count num' }, String(rows.length))),
          rows.length
            ? h('ul', { class: 'map-list-rows' }, shown.map((row) => listRow(l, row)))
            : h('p', { class: 'meta-line map-list-empty' }, t('map.list.empty')),
          rows.length > LIST_LIMIT ? ui.button({
            label: all ? t('common.actions.less') : t('map.list.showAll', { count: rows.length }), variant: 'ghost', size: 'sm',
            onClick: () => {
              if (all) expanded.delete(l.id);
              else expanded.add(l.id);
              renderList();
            },
          }) : null));
      }
      clear(listEl);
      listEl.hidden = !sections.length;
      stage.classList.toggle('has-list', sections.length > 0);
      if (!sections.length) return;
      listEl.append(h('h2', { class: 'map-list-head' }, t('map.list.title')),
        from ? h('p', { class: 'hint' }, t(from.saved ? 'map.list.fromSaved' : 'map.list.fromCenter')) : null,
        ...sections);
    }

    function listRow(layer, row) {
      const dist = row.km != null ? `${util.fmtDistance(row.km)} ${util.compassLabel(row.bearing)}` : null;
      const body = [
        row.level ? h('span', { class: ['map-row-dot', `lyr-dot-${row.level}`], 'aria-hidden': 'true' }) : ui.icon(row.icon || layer.icon || 'map-pin', { size: 16, cls: 'map-row-icon' }),
        h('span', { class: 'map-row-text' }, h('span', { class: 'map-row-title' }, row.title), row.sub ? h('span', { class: 'map-row-sub' }, row.sub) : null),
        dist ? h('span', { class: 'map-row-dist num' }, dist) : null,
      ];
      if (row.lat != null && row.lon != null) {
        return h('li', null, h('button', {
          type: 'button', class: 'map-row', title: t('map.list.focus'),
          on: { click: () => mapApi.focus(row.lat, row.lon, row.zoom ?? 10, { layerId: layer.id, key: row.key }) },
        }, body));
      }
      return h('li', null, row.url
        ? h('div', { class: 'map-row map-row-static' }, body, ui.externalLink(row.url, t('layers.common.details'), { cls: 'map-row-link' }))
        : h('div', { class: 'map-row map-row-static' }, body));
    }

    // Active layers -----------------------------------------------------------------------------
    function renderActive() {
      clear(active);
      const list = layers.enabledLayers();
      active.append(h('h2', { class: 'block-title', id: 'map-active-title' }, t('map.active.title')));
      if (!list.length) {
        active.appendChild(ui.empty({
          icon: 'layers', title: t('map.active.emptyTitle'), text: t('map.active.empty'),
          action: { icon: 'layers', label: t('map.drawer.open'), onClick: () => { toggleDrawer(true); drawer.scrollIntoView({ block: 'start', behavior: ui.motionOK() ? 'smooth' : 'auto' }); } },
        }));
        if (P.has('infra')) {
          const router = use('router');
          active.appendChild(h('div', { class: 'map-active-lists' },
            h('p', { class: 'hint' }, t('map.active.listsHint')),
            h('div', { class: 'actions-row' },
              ui.button({ icon: 'flag', label: t('map.active.militaryList'), variant: 'secondary', size: 'sm', href: router.href('map', 'layers', 'military'), attrs: { 'data-k': 'active-mil' } }),
              ui.button({ icon: 'building-2', label: t('map.active.infraList'), variant: 'secondary', size: 'sm', href: router.href('map', 'layers', 'infra'), attrs: { 'data-k': 'active-infra' } }))));
        }
        return;
      }
      active.appendChild(h('div', { class: 'lyr-actives' }, list.map(activeItem)));
    }

    function activeItem(l) {
      const { r, data, fetchedAt, fromCache, st } = statusOf(l);
      const err = r?.error;
      const head = h('div', { class: 'lyr-active-head' },
        ui.icon(l.icon || 'layers', { size: 20, cls: 'lyr-active-icon' }),
        h('h3', { class: 'lyr-active-title' }, layers.label(l)),
        r?.loading ? h('span', { class: 'meta-line' }, t('layers.status.loading')) : null,
        st ? ui.status(st.level, t(st.labelKey, st.params)) : null);
      const legend = Array.isArray(l.legend) ? h('ul', { class: 'lyr-legend' }, l.legend.map(([lvl, key]) => h('li', null, h('span', { class: ['lyr-swatch', `lyr-dot-${lvl}`], 'aria-hidden': 'true' }), t(key)))) : null;
      const summary = typeof l.summary === 'function' && data != null ? safe(() => l.summary(data)) : null;
      const note = layers.note(l);
      const meta = h('p', { class: 'source-line' },
        h('span', { class: 'source-label' }, t('common.source')), ' ',
        l.provider?.url ? ui.externalLink(l.provider.url, l.provider.name) : h('span', null, l.provider?.name || ''),
        fetchedAt ? h('span', { class: 'source-age' }, ' · ', t('map.active.fetched', { age: util.fmtAge(fetchedAt) })) : null,
        l.tiles && !l.fetch ? h('span', { class: 'source-age' }, ' · ', t('layers.status.live')) : null,
        fromCache ? h('span', { class: 'badge badge-cache' }, ui.icon('database', { size: 14 }), t('map.active.fromCache')) : null);
      const errEl = err ? errorBox(l, err, fromCache) : null;
      const attr = layers.attributionText(l);
      return h('article', { class: ['lyr-active', err && 'has-error'], dataset: { layer: l.id } },
        head, summary ? h('div', { class: 'lyr-summary' }, summary) : null, legend, note ? h('p', { class: 'lyr-note' }, note) : null, errEl, meta,
        attr ? h('p', { class: 'lyr-attr' }, attr) : null);
    }

    function safe(fn) {
      try {
        return fn();
      } catch {
        return null;
      }
    }

    function errorBox(l, err, fromCache) {
      const actions = [];
      if (err.kind === 'cors' || err.kind === 'needsProxy' || err.kind === 'needsKey') {
        actions.push(ui.button({ icon: 'key-round', label: t(err.kind === 'needsKey' ? 'map.active.keysHint' : 'map.active.proxyHint'), variant: 'secondary', size: 'sm', href: '#/settings/keys' }));
      }
      if (!err.blocked && err.kind !== 'region' && err.kind !== 'needsProxy' && err.kind !== 'needsKey' && err.kind !== 'nolocation') {
        actions.push(ui.button({ icon: 'refresh-cw', label: t('common.actions.retry'), variant: 'ghost', size: 'sm', onClick: () => layers.refresh(l.id, { force: true }) }));
      }
      if (err.kind === 'consent') {
        actions.push(ui.button({ icon: 'check', label: t('map.active.allow'), variant: 'secondary', size: 'sm', onClick: () => layers.setEnabled(l.id, true) }));
      }
      const level = err.kind === 'region' || err.kind === 'nolocation' ? 'unknown' : 'warning';
      return h('div', { class: ['lyr-error', `lyr-error-${level}`], role: 'status', dataset: { kind: err.kind } },
        ui.icon(level === 'unknown' ? 'info' : 'triangle-alert', { size: 18 }),
        h('div', null,
          h('p', null, layers.errorText(err)),
          fromCache ? h('p', { class: 'hint' }, t('map.active.showingCache')) : null,
          layers.retryAt(l.id) ? h('p', { class: 'hint' }, t('map.active.retryAt', { time: util.fmtDate(new Date(layers.retryAt(l.id)), { timeStyle: 'short' }) })) : null,
          actions.length ? h('div', { class: 'actions-row' }, actions) : null));
    }

    // Wiring --------------------------------------------------------------------------------------
    const renderAll = util.debounce(() => {
      if (disposed) return;
      renderDrawer();
      renderList();
      renderActive();
    }, 40);

    renderLoc();
    renderDrawer();
    if (drawerOpen()) toggleDrawer(true);
    renderList();
    renderActive();
    if (mapApi.hasTileConsent()) loadMap();
    else renderPlaceholder();

    mapApi.onPick((p) => setPickPoint({ ...p, label: '', countryCode: null, source: 'map' }));
    offs.push(events.on('layer:data', () => renderAll()));
    offs.push(events.on('state:change', (changed) => {
      if (changed.includes('location')) {
        renderLoc();
        renderAll();
      }
      if (changed.includes('byo') || changed.includes('consent')) renderAll();
    }));
    offs.push(events.on('location:change', () => layers.refreshEnabled()));
    offs.push(events.on('online:change', () => layers.refreshEnabled()));
    layers.refreshEnabled();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') layers.refreshEnabled();
    }, 60000);

    if (param === 'layers') toggleDrawer(true);
    if (param === 'compare') {
      results.appendChild(h('p', { class: 'hint' }, ui.icon('scale', { size: 16 }), ' ', t('map.search.compareHint')));
      input.focus({ preventScroll: true });
    }

    return () => {
      disposed = true;
      clearInterval(timer);
      offs.forEach((off) => off());
      mapApi.onPick(null);
      if (mounted) mapApi.unmountMain();
      renderAll.cancel();
    };
  }

  return { render };
});
