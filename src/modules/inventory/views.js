P.define('inventory.views', (use) => {
  const util = use('util');
  const { h, clear, fmtNumber, fmtDate, fmtVolume, debounce } = util;
  const ui = use('ui');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const inv = () => use('inventory');
  const router = () => use('router');

  const STEP = { g: 100, ml: 100, mAh: 1000, Wh: 10 };
  const levelLabel = (lvl) => t(`common.status.${lvl || 'unknown'}`);

  function onInventoryChange(fn) {
    return events.on('state:change', (keys) => {
      if (!Array.isArray(keys) || keys.includes('inventory') || keys.includes('household')) fn();
    });
  }

  function fmtKcal(n) {
    return fmtNumber(Math.round(n), { maximumFractionDigits: 0 });
  }

  function fmtWh(n) {
    if (n >= 1000) return `${fmtNumber(n / 1000, { maximumFractionDigits: 1 })} kWh`;
    return `${fmtNumber(n, { maximumFractionDigits: 0 })} Wh`;
  }

  function fmtDays(d) {
    if (d == null || Number.isNaN(Number(d))) return null;
    if (d >= 365) return '365+';
    return fmtNumber(d, { maximumFractionDigits: d < 10 ? 1 : 0 });
  }

  function coverage(state) {
    if (!P.has('engine')) return null;
    try {
      const c = P.use('engine').coverage(state, {});
      return c && typeof c === 'object' ? c : null;
    } catch {
      return null;
    }
  }

  // One status scale everywhere: the engine's ratio thresholds.
  function daysStatus(days, recommended) {
    if (days == null) return null;
    const rec = Number(recommended) || 10;
    const ratio = Math.min(1, Math.max(0, days) / rec);
    if (P.has('engine')) return P.use('engine').status(ratio);
    if (ratio >= 0.9) return 'ok';
    if (ratio >= 0.6) return 'watch';
    if (ratio >= 0.3) return 'warning';
    return 'critical';
  }

  function relDays(days) {
    if (days === 0) return t('inventory.expiry.today');
    if (days < 0) return t('inventory.expiry.ago', { count: -days });
    return t('inventory.expiry.inDays', { count: days });
  }

  function figureFor(it) {
    const api = inv();
    const field = api.category(it.category).field;
    if (field === 'kcalPerUnit' && api.kcalOf(it) > 0) return `${fmtKcal(api.kcalOf(it))} kcal`;
    if (it.category === 'water' && api.litersOf(it) > 0 && it.litersPerUnit != null) return fmtVolume(api.litersOf(it));
    if (field === 'whPerUnit' && api.whOf(it) > 0) return fmtWh(api.whOf(it));
    return null;
  }

  function expiryBadge(it) {
    const info = inv().expiryInfo(it);
    if (!info) return null;
    if (info.level === 'ok') return h('span', { class: 'inv-date' }, t('inventory.items.bestBefore', { date: fmtDate(it.expiry) }));
    return ui.status(info.level, `${levelLabel(info.level)} · ${relDays(info.days)}`);
  }

  // Overview

  function renderOverview(el) {
    function paint() {
      clear(el);
      const state = store.get();
      const api = inv();
      const tot = api.totals(state);
      const actions = h('div', { class: 'actions-row inv-actions-top' },
        ui.button({ icon: 'plus', label: t('inventory.actions.add'), variant: 'primary', attrs: { id: 'inv-add' }, onClick: () => api.openAdd() }),
        ui.button({ icon: 'scan-barcode', label: t('inventory.actions.scan'), onClick: () => api.openScan() }));

      if (!tot.items) {
        el.append(
          ui.empty({
            level: 2, icon: 'package', title: t('inventory.overview.emptyTitle'), text: t('inventory.overview.emptyText'),
            action: h('div', { class: 'actions-row inv-empty-actions' },
              ui.button({ icon: 'plus', label: t('inventory.actions.addFirst'), variant: 'primary', attrs: { id: 'inv-add' }, onClick: () => api.openAdd() }),
              ui.button({ icon: 'scan-barcode', label: t('inventory.actions.scan'), onClick: () => api.openScan() })),
          }),
          ui.section({ title: t('inventory.overview.startTitle'), lede: t('inventory.overview.startLede') },
            h('ol', { class: 'inv-start' },
              ['water', 'food', 'light', 'medical', 'comms'].map((id) => h('li', null,
                ui.icon(api.category(id).icon, { size: 18 }),
                h('span', null, h('strong', null, api.categoryLabel(id)), ' ', h('span', { class: 'meta-line' }, t(`inventory.overview.start.${id}`))))))));
        return;
      }

      const cov = coverage(state);
      const rec = cov?.recommendedDays;
      const daySub = (days, fallbackKey, value) => {
        if (!cov) return value > 0 ? null : t(fallbackKey);
        const d = fmtDays(days);
        return d == null ? t('inventory.overview.noDays') : t('inventory.overview.days', { days: d, rec: rec ?? '–' });
      };
      const soon = tot.expired + tot.expiringSoon;
      const expiryLevel = tot.expired ? 'critical' : tot.expiringSoon ? 'warning' : 'ok';
      const href = (tab, prm) => router().href('inventory', tab, prm);
      const imperial = state.settings?.units === 'imperial';
      const waterFig = imperial ? tot.liters * 0.264172 : tot.liters;
      const catIcon = (id) => api.category(id).icon;

      el.append(actions,
        h('div', { class: 'kpi-list inv-kpis' },
          ui.kpi({ icon: catIcon('food'), label: t('inventory.overview.food'), value: fmtKcal(tot.kcal), unit: 'kcal', sub: daySub(cov?.foodDays, 'inventory.overview.foodHint', tot.kcal), status: cov ? daysStatus(cov.foodDays, rec) : null, href: href('items', 'cat:food') }),
          ui.kpi({ icon: catIcon('water'), label: t('inventory.overview.water'), value: fmtNumber(waterFig, { maximumFractionDigits: waterFig < 10 ? 1 : 0 }), unit: imperial ? t('inventory.units.gal', { count: waterFig }) : t('inventory.units.l', { count: waterFig }), sub: daySub(cov?.waterDays, 'inventory.overview.waterHint', tot.liters), status: cov ? daysStatus(cov.waterDays, rec) : null, href: href('items', 'cat:water') }),
          ui.kpi({ icon: catIcon('power'), label: t('inventory.overview.power'), value: fmtNumber(tot.wh, { maximumFractionDigits: 0 }), unit: 'Wh', sub: daySub(cov?.powerDays, 'inventory.overview.powerHint', tot.wh), status: cov ? daysStatus(cov.powerDays, rec) : null, href: href('items', 'cat:power') }),
          ui.kpi({ icon: 'calendar-clock', label: t('inventory.overview.expiring'), value: String(soon), sub: t('inventory.overview.expiringSub', { expired: tot.expired, soon: tot.expiringSoon }), status: expiryLevel, href: href('expiry') })));

      if (!cov) el.appendChild(h('p', { class: 'hint inv-cov-hint' }, t('inventory.overview.noEngine')));

      const stocked = api.categories.filter((c) => tot.byCategory[c.id].count > 0);
      const missing = api.categories.filter((c) => tot.byCategory[c.id].count === 0);
      el.appendChild(ui.section({ title: t('inventory.overview.byCategory'), lede: t('inventory.overview.byCategoryLede', { count: tot.items }) },
        h('ul', { class: 'inv-cats' }, stocked.map((c) => {
          const b = tot.byCategory[c.id];
          let fig = null;
          if (c.field === 'kcalPerUnit' && b.kcal > 0) fig = `${fmtKcal(b.kcal)} kcal`;
          else if (c.id === 'water' && b.liters > 0) fig = fmtVolume(b.liters);
          else if (c.field === 'whPerUnit' && b.wh > 0) fig = fmtWh(b.wh);
          return h('li', null, h('a', { class: 'inv-cat', href: href('items', `cat:${c.id}`) },
            h('span', { class: 'inv-cat-icon' }, ui.icon(c.icon, { size: 20 })),
            h('span', { class: 'inv-cat-name' }, t(c.labelKey)),
            h('span', { class: 'inv-cat-count num' }, t('inventory.overview.itemCount', { count: b.count })),
            h('span', { class: 'inv-cat-fig num' }, fig || ''),
            ui.icon('chevron-right', { size: 18, cls: 'inv-cat-go' })));
        })),
        missing.length ? h('p', { class: 'meta-line inv-missing' }, h('strong', null, t('inventory.overview.missing')), ' ', missing.map((c) => t(c.labelKey)).join(' · ')) : null));
    }
    paint();
    return onInventoryChange(paint);
  }

  // Items

  function parseParam(param) {
    const out = { cat: '', loc: '' };
    if (!param) return out;
    const isCat = (id) => inv().categories.some((c) => c.id === id);
    if (isCat(String(param))) return { ...out, cat: String(param) };
    const [kind, ...rest] = String(param).split(':');
    const v = rest.join(':');
    if (kind === 'cat' && isCat(v)) out.cat = v;
    if (kind === 'loc') out.loc = v;
    return out;
  }

  function renderItems(el, param) {
    const api = inv();
    const pre = parseParam(param);
    const f = { q: '', cat: pre.cat, loc: pre.loc, sort: 'name' };

    const q = h('input', { id: 'inv-q', type: 'search', class: 'input', placeholder: t('inventory.items.searchPlaceholder'), autocomplete: 'off', value: '' });
    const catSel = h('select', { id: 'inv-filter-cat', class: 'select' },
      h('option', { value: '' }, t('inventory.items.allCategories')),
      api.categories.map((c) => h('option', { value: c.id, selected: c.id === f.cat }, t(c.labelKey))));
    const locSel = h('select', { id: 'inv-filter-loc', class: 'select' });
    const sortSel = h('select', { id: 'inv-sort', class: 'select' },
      ['name', 'expiry', 'category'].map((s) => h('option', { value: s }, t(`inventory.items.sort.${s}`))));
    const count = h('p', { class: 'meta-line inv-count', role: 'status', 'aria-live': 'polite' });
    const list = h('ul', { class: 'inv-list', id: 'inv-list', 'aria-label': t('inventory.items.listLabel') });
    const emptySlot = h('div');

    const ctl = (id, label, control) => h('div', { class: 'field inv-ctl' }, h('label', { class: 'label', for: id }, label), control);

    el.append(
      h('div', { class: 'inv-toolbar' },
        h('div', { class: 'field inv-ctl inv-ctl-q' }, h('label', { class: 'label', for: 'inv-q' }, t('inventory.items.search')),
          h('div', { class: 'inv-search' }, ui.icon('search', { size: 18, cls: 'inv-search-icon' }), q)),
        ctl('inv-filter-cat', t('inventory.items.category'), catSel),
        ctl('inv-filter-loc', t('inventory.items.location'), locSel),
        ctl('inv-sort', t('inventory.items.sortBy'), sortSel)),
      h('div', { class: 'inv-list-head' }, count,
        ui.button({ icon: 'plus', label: t('inventory.actions.add'), variant: 'primary', size: 'sm', attrs: { id: 'inv-add' }, onClick: () => api.openAdd(f.cat ? { category: f.cat } : {}) })),
      list, emptySlot);

    function paintLocations() {
      const locs = api.locations();
      if (f.loc && !locs.includes(f.loc)) locs.push(f.loc);
      clear(locSel).append(h('option', { value: '' }, t('inventory.items.allLocations')),
        ...locs.map((l) => h('option', { value: l, selected: l === f.loc }, l)));
      locSel.disabled = locs.length === 0;
    }

    function filtered() {
      const search = use('search');
      const all = api.items();
      const out = all.filter((it) => (!f.cat || it.category === f.cat)
        && (!f.loc || (it.location || '').trim() === f.loc)
        && (!f.q || search.matches(f.q, it.name, it.location, it.notes, it.barcode, api.categoryLabel(it.category))));
      const coll = new Intl.Collator(use('i18n').locale(), { sensitivity: 'base', numeric: true });
      const byName = (a, b) => coll.compare(a.name, b.name);
      if (f.sort === 'expiry') out.sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999') || byName(a, b));
      else if (f.sort === 'category') out.sort((a, b) => coll.compare(api.categoryLabel(a.category), api.categoryLabel(b.category)) || byName(a, b));
      else out.sort(byName);
      return { out, total: all.length };
    }

    function row(it) {
      const cat = api.category(it.category);
      const step = STEP[it.unit] || 1;
      const qty = Number(it.quantity) || 0;
      const fig = figureFor(it);
      return h('li', { class: 'inv-row', dataset: { id: it.id } },
        h('span', { class: 'inv-row-icon' }, ui.icon(cat.icon, { size: 20 })),
        h('div', { class: 'inv-row-main' },
          h('button', { type: 'button', class: 'inv-row-name', dataset: { focus: `name-${it.id}` }, on: { click: () => api.openEdit(it.id) } }, it.name),
          h('p', { class: 'inv-row-meta' },
            h('span', null, t(cat.labelKey)),
            it.location ? h('span', null, ui.icon('map-pin', { size: 14 }), it.location) : null,
            fig ? h('span', { class: 'num' }, fig) : null,
            expiryBadge(it))),
        h('div', { class: 'inv-qty', role: 'group', 'aria-label': t('inventory.items.qtyGroup', { name: it.name }) },
          ui.button({ icon: 'minus', label: t('inventory.items.decrease', { name: it.name, step }), iconOnly: true, size: 'sm', variant: 'ghost', disabled: qty <= 0, attrs: { 'data-focus': `dec-${it.id}` }, onClick: () => api.adjust(it.id, -step) }),
          h('span', { class: 'inv-qty-val num' }, api.fmtQty(it)),
          ui.button({ icon: 'plus', label: t('inventory.items.increase', { name: it.name, step }), iconOnly: true, size: 'sm', variant: 'ghost', attrs: { 'data-focus': `inc-${it.id}` }, onClick: () => api.adjust(it.id, step) })),
        h('div', { class: 'inv-row-actions' },
          ui.button({ icon: 'pencil', label: t('inventory.actions.editNamed', { name: it.name }), iconOnly: true, size: 'sm', variant: 'ghost', onClick: () => api.openEdit(it.id) }),
          ui.button({ icon: 'trash-2', label: t('inventory.actions.deleteNamed', { name: it.name }), iconOnly: true, size: 'sm', variant: 'ghost', cls: 'inv-del', onClick: () => use('inventory.form').confirmDelete(it) })));
    }

    function paint() {
      const focusKey = document.activeElement?.dataset?.focus;
      const { out, total } = filtered();
      clear(list).append(...out.map(row));
      clear(emptySlot);
      count.textContent = t('inventory.items.count', { count: out.length, total });
      if (!total) {
        emptySlot.appendChild(ui.empty({ level: 2, icon: 'package', title: t('inventory.overview.emptyTitle'), text: t('inventory.overview.emptyText'), action: { icon: 'plus', label: t('inventory.actions.addFirst'), variant: 'primary', onClick: () => api.openAdd() } }));
      } else if (!out.length) {
        emptySlot.appendChild(ui.empty({
          level: 2, icon: 'filter', title: t('inventory.items.noMatchTitle'), text: t('inventory.items.noMatchText'),
          action: {
            icon: 'x', label: t('inventory.items.clearFilters'),
            onClick: () => {
              Object.assign(f, { q: '', cat: '', loc: '' });
              q.value = '';
              catSel.value = '';
              paintLocations();
              paint();
            },
          },
        }));
      }
      if (focusKey) {
        const again = list.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`);
        if (again && !again.disabled) again.focus();
        else list.querySelector(`[data-focus="name-${CSS.escape(focusKey.split('-').slice(1).join('-'))}"]`)?.focus();
      }
    }

    const onQ = debounce(() => {
      f.q = q.value.trim();
      paint();
    }, 120);
    q.addEventListener('input', onQ);
    catSel.addEventListener('change', () => { f.cat = catSel.value; paint(); });
    locSel.addEventListener('change', () => { f.loc = locSel.value; paint(); });
    sortSel.addEventListener('change', () => { f.sort = sortSel.value; paint(); });

    paintLocations();
    paint();
    const off = onInventoryChange(() => {
      paintLocations();
      paint();
    });
    return () => {
      onQ.cancel();
      off();
    };
  }

  // Expiry

  function renderExpiry(el) {
    const api = inv();
    const GROUPS = [
      { id: 'expired', level: 'critical', icon: 'calendar-x', test: (d) => d < 0 },
      { id: 'soon', level: 'warning', icon: 'calendar-clock', test: (d) => d >= 0 && d <= api.LEVEL_DAYS.warning },
      { id: 'watch', level: 'watch', icon: 'calendar', test: (d) => d > api.LEVEL_DAYS.warning && d <= api.LEVEL_DAYS.watch },
    ];

    function markUsed(it) {
      const copy = JSON.parse(JSON.stringify(it));
      api.remove(it.id);
      ui.toast(t('inventory.expiry.usedDone', { name: it.name }), 'ok', {
        timeout: 6000,
        action: {
          label: t('inventory.expiry.undo'),
          onClick: () => store.update((s) => {
            if (!s.inventory.items.some((x) => x.id === copy.id)) s.inventory.items.push(copy);
          }),
        },
      });
    }

    function row(x) {
      const it = x.item;
      const cat = api.category(it.category);
      return h('li', { class: 'inv-row inv-row-exp', dataset: { id: it.id } },
        h('span', { class: 'inv-row-icon' }, ui.icon(cat.icon, { size: 20 })),
        h('div', { class: 'inv-row-main' },
          h('button', { type: 'button', class: 'inv-row-name', on: { click: () => api.openEdit(it.id) } }, it.name),
          h('p', { class: 'inv-row-meta' },
            h('span', { class: 'num' }, api.fmtQty(it)),
            it.location ? h('span', null, ui.icon('map-pin', { size: 14 }), it.location) : null,
            h('span', { class: 'num' }, fmtDate(it.expiry)))),
        h('div', { class: 'inv-exp-when' }, ui.status(x.level, relDays(x.days))),
        h('div', { class: 'inv-row-actions inv-exp-actions' },
          ui.button({ icon: 'check', label: t('inventory.expiry.used'), size: 'sm', variant: 'secondary', attrs: { 'aria-label': t('inventory.expiry.usedNamed', { name: it.name }) }, onClick: () => markUsed(it) }),
          ui.button({ icon: 'refresh-cw', label: t('inventory.expiry.replace'), size: 'sm', variant: 'ghost', attrs: { 'aria-label': t('inventory.expiry.replaceNamed', { name: it.name }) }, onClick: () => use('inventory.form').open({ id: it.id, prefill: { expiry: null }, focus: 'expiry' }) })));
    }

    function paint() {
      clear(el);
      const state = store.get();
      const all = api.items(state);
      const list = api.expiring(state, api.LEVEL_DAYS.watch);
      const noDate = all.filter((it) => !it.expiry).length;

      el.appendChild(h('div', { class: 'kpi-list inv-exp-kpis' }, GROUPS.map((g) => ui.kpi({
        icon: g.icon, label: t(`inventory.expiry.${g.id}Title`), value: String(list.filter((x) => g.test(x.days)).length),
        sub: t(`inventory.expiry.${g.id}Sub`), status: list.some((x) => g.test(x.days)) ? g.level : 'ok',
        onClick: !list.some((x) => g.test(x.days)) ? null : () => {
          const target = document.getElementById(`inv-exp-${g.id}`);
          if (target) {
            target.scrollIntoView({ behavior: ui.motionOK() ? 'smooth' : 'auto', block: 'start' });
            target.querySelector('.inv-row-name')?.focus({ preventScroll: true });
          }
        },
      }))));

      if (!all.length) {
        el.appendChild(ui.empty({ level: 2, icon: 'calendar-clock', title: t('inventory.expiry.emptyTitle'), text: t('inventory.expiry.emptyNoItems'), action: { icon: 'plus', label: t('inventory.actions.addFirst'), variant: 'primary', onClick: () => api.openAdd() } }));
        return;
      }
      if (!list.length) {
        el.appendChild(ui.empty({ level: 2, icon: 'circle-check', title: t('inventory.expiry.emptyTitle'), text: t('inventory.expiry.emptyText') }));
      }
      for (const g of GROUPS) {
        const rows = list.filter((x) => g.test(x.days));
        if (!rows.length) continue;
        const sec = ui.section({ title: t(`inventory.expiry.${g.id}Title`), lede: t(`inventory.expiry.${g.id}Lede`), cls: 'inv-exp-group' },
          h('ul', { class: 'inv-list' }, rows.map(row)));
        sec.id = `inv-exp-${g.id}`;
        sec.querySelector('.block-title')?.prepend(ui.status(g.level, levelLabel(g.level)), ' ');
        el.appendChild(sec);
      }
      if (noDate) el.appendChild(h('p', { class: 'meta-line inv-nodate' }, ui.icon('info', { size: 16 }), ' ', t('inventory.expiry.noDate', { count: noDate })));
    }

    paint();
    return onInventoryChange(paint);
  }

  return { renderOverview, renderItems, renderExpiry, fmtDays, daysStatus };
});
