P.define('section:home', (use) => {
  const util = use('util');
  const { h } = util;
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const events = use('events');
  const router = use('router');
  const model = use('home');
  const t = (k, p) => i18n.t(k, p);

  const RERENDER_ON = ['state:change', 'layer:data', 'news:update', 'alerts:update', 'location:change', 'online:change'];
  let lastTotal = null;

  function fmtDays(n) {
    if (n == null || Number.isNaN(Number(n))) return '–';
    const v = Number(n);
    if (!Number.isFinite(v) || v >= 999) return '999+';
    return util.fmtNumber(v, { maximumFractionDigits: v < 10 ? 1 : 0 });
  }

  function minDefined(...vals) {
    const nums = vals.filter((v) => v != null && !Number.isNaN(Number(v))).map(Number);
    return nums.length ? Math.min(...nums) : null;
  }

  function coverLevel(days, rec) {
    if (days == null || !(rec > 0)) return 'unknown';
    return model.statusOf(Math.min(1, Math.max(0, days) / rec));
  }

  function chip({ href, icon, level = 'unknown', text, pulse = false, key, title }) {
    return h('li', null, h('a', { class: ['home-chip', `home-chip-${level}`], href, dataset: { k: key }, title },
      pulse ? h('span', { class: 'home-pulse', 'aria-hidden': 'true' }) : ui.icon(icon, { size: 16, cls: 'home-chip-icon' }),
      h('span', null, text)));
  }

  function dateline(state) {
    const sw = model.spaceweather();
    const al = model.alerts(state);
    const sos = model.emergency(state.settings.country || null);
    const chips = [];

    if (sw.state === 'ok') {
      const parts = [];
      if (sw.kp != null) parts.push(`Kp ${util.fmtNumber(sw.kp, { maximumFractionDigits: 1 })}`);
      if (sw.g != null && sw.g > 0) parts.push(`G${sw.g}`);
      chips.push(chip({
        key: 'chip-space', href: router.href('news', 'space'), icon: 'orbit', level: sw.level,
        pulse: sw.elevated && ui.motionOK(),
        text: t('home.chips.space', { value: parts.join(' · '), label: t(`home.space.${sw.word}`) }),
        title: sw.fetchedAt ? t('common.time.updated', { age: util.fmtAge(sw.fetchedAt) }) : null,
      }));
    } else {
      chips.push(chip({ key: 'chip-space', href: router.href('news', 'space'), icon: 'orbit', text: t('home.chips.spaceNone') }));
    }

    if (al.state === 'ok') {
      chips.push(chip({
        key: 'chip-alerts', href: router.href('news', 'alerts'), icon: al.count ? 'siren' : 'bell', level: al.count ? al.level : 'ok',
        text: al.count ? t('home.chips.alerts', { count: al.count }) : t('home.chips.alertsNone'),
      }));
    } else {
      chips.push(chip({
        key: 'chip-alerts', href: router.href('news', 'alerts'), icon: 'bell',
        text: al.state === 'nolocation' ? t('home.chips.alertsNoLocation') : t('home.chips.alertsAbsent'),
      }));
    }

    chips.push(h('li', null, h('a', {
      class: 'home-chip home-chip-sos', href: `tel:${sos.dial.replace(/[^\d+*#]/g, '')}`, dataset: { k: 'chip-sos' },
      'aria-label': t('home.chips.emergencyLabel', { label: t('home.chips.emergency'), number: sos.label }),
    }, ui.icon('phone', { size: 16, cls: 'home-chip-icon' }), h('span', null, t('home.chips.emergency')), ' ', h('strong', { class: 'num' }, sos.label))));

    const country = model.countryInfo(state);
    const today = util.fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
    return h('div', { class: 'home-dateline' },
      h('p', { class: 'home-date' }, h('span', null, today), state.settings.country ? h('span', { class: 'home-date-country' }, country.name) : null),
      h('ul', { class: 'home-chips', 'aria-label': t('home.chips.label') }, chips));
  }

  function scoreBlock(state, sc, tr) {
    const ringHost = h('div', { class: 'home-ring', 'aria-hidden': 'true' });
    const body = h('div', { class: 'home-score-body' });
    const wrap = h('section', { class: 'home-score', 'aria-labelledby': 'home-score-h' },
      h('h2', { class: 'visually-hidden', id: 'home-score-h' }, t('home.score.title')),
      // Named by its content (visible figure and label first) so the accessible name contains the visible text.
      h('a', { class: 'home-ring-link', href: router.href('plan', 'score'), dataset: { k: 'score-ring' } },
        ringHost,
        h('span', { class: 'visually-hidden' }, t('home.score.openNamed', { value: sc.state === 'ok' ? String(sc.total) : '–', label: t('home.score.ringLabel') }))),
      body);

    if (sc.state !== 'ok') {
      ui.ring(ringHost, null, { label: t('home.score.ringLabel'), size: 148, stroke: 9, status: 'unknown' });
      body.append(
        h('p', { class: 'kicker' }, t('home.score.kicker')),
        h('p', { class: 'home-score-head' }, t('home.score.absentTitle')),
        h('p', { class: 'home-score-text' }, t(sc.state === 'absent' ? 'home.score.absentText' : 'home.score.errorText')));
      return wrap;
    }

    const isStatic = lastTotal === sc.total;
    lastTotal = sc.total;
    if (isStatic) ringHost.classList.add('home-ring-static');
    ui.ring(ringHost, sc.total, { label: t('home.score.ringLabel'), size: 148, stroke: 9, status: sc.level });

    let trendEl;
    if (tr && tr.delta !== 0) {
      const up = tr.delta > 0;
      const since = tr.since ? util.fmtDate(tr.since, { day: 'numeric', month: 'short' }) : null;
      trendEl = h('p', { class: ['home-trend', up ? 'is-up' : 'is-down'] },
        ui.icon(up ? 'trending-up' : 'trending-down', { size: 16 }),
        h('span', null, since
          ? t(up ? 'home.score.trendUpSince' : 'home.score.trendDownSince', { count: Math.abs(tr.delta), date: since })
          : t(up ? 'home.score.trendUp' : 'home.score.trendDown', { count: Math.abs(tr.delta) })));
    } else {
      trendEl = h('p', { class: 'home-trend' }, ui.icon('minus', { size: 16 }), h('span', null, t(tr ? 'home.score.trendFlat' : 'home.score.trendNone')));
    }

    const lever = sc.lever;
    let leverEl = null;
    if (lever && model.tipText(lever)) {
      const text = model.tipText(lever);
      const impact = Number(lever.impact);
      const points = t('home.score.points', { count: Math.round(impact) });
      const [before, after] = t('home.score.leverLine', { points: '\u0000', text: '\u0001' }).split('\u0000');
      const [sep, tail] = String(after ?? '').split('\u0001');
      leverEl = h('a', { class: 'home-lever', href: lever.href || router.href('plan', 'score'), dataset: { k: 'score-lever' } },
        h('span', { class: 'home-lever-kicker' }, t('home.score.lever')),
        h('span', { class: 'home-lever-text' },
          impact > 0 ? [before || null, h('strong', { class: 'num' }, points), sep, text, tail || null] : text),
        ui.icon('arrow-right', { size: 18, cls: 'home-lever-go' }));
    }

    body.append(
      h('p', { class: 'kicker' }, t('home.score.kicker')),
      h('p', { class: 'home-score-head' }, model.overallLabel(sc.level)));
    trendEl.classList.add('home-score-trend');
    wrap.appendChild(trendEl);
    if (leverEl) wrap.appendChild(leverEl);
    return wrap;
  }

  function coverageBlock(state, people) {
    const country = model.countryInfo(state);
    const cov = model.coverage(state);
    const rec = Number(cov.value?.recommendedDays) || country.days;
    const head = h('div', { class: 'home-block-head' },
      h('h2', { class: 'home-h', id: 'home-cov-h' }, t('home.coverage.title')),
      h('p', { class: 'home-block-meta' }, t(country.hasData ? 'home.coverage.target' : 'home.coverage.targetFallback', { count: rec, country: country.name })));
    const foodIcon = model.categoryIcon('food', 'utensils');
    const powerIcon = model.categoryIcon('power', 'battery-charging');
    const wrap = h('section', { class: 'home-coverage', 'aria-labelledby': 'home-cov-h' }, head);

    if (cov.state === 'absent' || !people.persons) {
      const noPeople = !people.persons;
      wrap.appendChild(compactEmpty({
        icon: noPeople ? 'users' : 'gauge',
        title: t(noPeople ? 'home.coverage.emptyTitle' : 'home.coverage.absentTitle'),
        text: t(noPeople ? 'home.coverage.emptyText' : 'home.coverage.absentText', { count: rec }),
        action: noPeople ? { label: t('home.household.add'), href: router.href('plan', 'household'), key: 'cov-empty' } : null,
      }));
      return wrap;
    }
    if (cov.state !== 'ok') {
      wrap.appendChild(compactEmpty({ icon: 'triangle-alert', title: t('home.coverage.errorTitle'), text: t('home.coverage.errorText') }));
      return wrap;
    }

    const c = cov.value;
    const rows = [
      { id: 'water', icon: 'droplet', days: c.waterDays, href: router.href('inventory', 'items', 'water') },
      { id: 'food', icon: foodIcon, days: c.foodDays, href: router.href('inventory', 'items', 'food') },
      { id: 'heat', icon: model.categoryIcon('heating', 'heater'), days: minDefined(c.heatDays, c.cookDays), parts: [['heat', c.heatDays], ['cook', c.cookDays]], href: router.href('inventory', 'heating') },
      { id: 'power', icon: powerIcon, days: minDefined(c.powerDays, c.lightDays), parts: [['power', c.powerDays], ['light', c.lightDays]], href: router.href('inventory', 'items', 'power') },
    ];
    const scale = rec * 1.5;
    const list = h('ul', { class: 'home-cov-list', style: { '--target': `${(100 / 1.5).toFixed(2)}%` } }, rows.map((r) => {
      const days = r.days == null ? null : Number(r.days);
      const lvl = coverLevel(days, rec);
      const pct = days == null ? 0 : Math.max(0, Math.min(100, (days / scale) * 100));
      const label = t(`home.coverage.rows.${r.id}`);
      const statusLabel = model.statusLabel(lvl);
      const figure = days == null ? '–' : fmtDays(days);
      const parts = r.parts && r.parts.every(([, v]) => v != null)
        ? h('span', { class: 'home-cov-parts' }, r.parts.map(([k, v]) => t(`home.coverage.parts.${k}`, { value: fmtDays(v) })).join(' · '))
        : null;
      // The visible text names the link; a visually hidden suffix adds the target (label in name).
      return h('li', null, h('a', { class: ['home-cov-row', `is-${lvl}`], href: r.href, dataset: { k: `cov-${r.id}` } },
        ui.icon(r.icon, { size: 20, cls: 'home-cov-icon' }),
        h('span', { class: 'home-cov-label' }, h('span', { class: 'home-cov-name' }, label), ' ', ui.status(lvl, statusLabel)),
        h('span', { class: 'home-cov-meter', 'aria-hidden': 'true' },
          h('span', { class: 'home-cov-bar' }, h('span', { class: 'home-cov-fill', style: { width: `${pct.toFixed(1)}%` } })),
          parts),
        h('span', { class: 'home-cov-fig' },
          ' ', h('span', { class: 'home-cov-num num' }, figure), ' ',
          h('span', { class: 'home-cov-unit' }, days == null ? '' : t('home.coverage.daysUnit', { count: days >= 999 ? 999 : Math.round(days * 10) / 10 }))),
        days == null ? null : h('span', { class: 'visually-hidden' }, ` ${t('home.coverage.ofTarget', { count: rec })}`),
        ui.icon('chevron-right', { size: 18, cls: 'home-cov-go' })));
    }));
    wrap.appendChild(list);
    return wrap;
  }

  function compactEmpty({ icon, title, text, action }) {
    let act = null;
    if (action) {
      act = ui.button({ label: action.label, icon: action.icon, href: action.href, onClick: action.onClick, variant: 'secondary', size: 'sm', attrs: { 'data-k': action.key } });
    }
    return h('div', { class: 'home-empty' },
      ui.icon(icon, { size: 22, cls: 'home-empty-icon' }),
      h('div', null,
        h('p', { class: 'home-empty-title' }, title),
        text ? h('p', { class: 'home-empty-text' }, text) : null,
        act ? h('div', { class: 'home-empty-action' }, act) : null));
  }

  function figure({ key, href, onClick, icon, label, value, unit, sub, level, valueText = false }) {
    const tag = href ? 'a' : 'button';
    const attrs = { class: ['home-fig', level && `is-${level}`], dataset: { k: key } };
    if (href) attrs.href = href;
    else Object.assign(attrs, { type: 'button', on: { click: onClick } });
    return h(tag, attrs,
      h('span', { class: 'home-fig-label' }, ui.icon(icon, { size: 16, cls: 'home-fig-icon' }), h('span', null, label)),
      h('span', { class: ['home-fig-figure', valueText && 'is-text'] }, h('span', { class: 'home-fig-value' }, value), unit ? h('span', { class: 'home-fig-unit' }, unit) : null),
      sub ? h('span', { class: 'home-fig-sub' }, sub) : null,
      level && level !== 'unknown' ? ui.status(level, model.statusLabel(level)) : null,
      ui.icon('arrow-right', { size: 16, cls: 'home-fig-go' }));
  }

  function householdFig(people) {
    const href = router.href('plan', 'household');
    if (!people.persons && !people.pets) {
      return figure({ key: 'fig-household', href, icon: 'users', label: t('home.household.title'), value: '–', sub: t('home.household.empty') });
    }
    const parts = [];
    if (people.adults) parts.push(t('home.household.adults', { count: people.adults }));
    if (people.children) parts.push(t('home.household.children', { count: people.children }));
    if (people.seniors) parts.push(t('home.household.seniors', { count: people.seniors }));
    if (people.pets) parts.push(t('home.household.pets', { count: people.pets }));
    return figure({
      key: 'fig-household', href, icon: 'users', label: t('home.household.title'),
      value: util.fmtNumber(people.persons), unit: t('home.household.people', { count: people.persons }), sub: parts.join(' · '),
    });
  }

  function expiryFig(state) {
    const ex = model.expiring(state, 30);
    const href = router.href('inventory', 'expiry');
    const label = t('home.expiry.title');
    if (!ex.total) return figure({ key: 'fig-expiry', href, icon: 'calendar-clock', label, value: '–', sub: t('home.expiry.emptyNoItems') });
    if (!ex.withExpiry) return figure({ key: 'fig-expiry', href, icon: 'calendar-clock', label, value: '–', sub: t('home.expiry.emptyNoDates') });
    if (!ex.rows.length) return figure({ key: 'fig-expiry', href, icon: 'calendar-clock', label, value: '0', sub: t('home.expiry.none'), level: 'ok' });
    const next = ex.rows.find((r) => r.days >= 0);
    let sub;
    if (ex.expired && next) sub = t('home.expiry.expiredAndNext', { count: ex.expired, name: util.stripText(next.item.name, 40), when: when(next.days) });
    else if (ex.expired) sub = t('home.expiry.expired', { count: ex.expired });
    else sub = t('home.expiry.next', { name: util.stripText(next.item.name, 40), when: when(next.days) });
    let level = 'watch';
    if (ex.expired) level = 'critical';
    else if (ex.rows.some((r) => r.days <= 7)) level = 'warning';
    return figure({
      key: 'fig-expiry', href, icon: 'calendar-clock', label, value: util.fmtNumber(ex.rows.length),
      unit: t('home.expiry.items', { count: ex.rows.length }), sub, level,
    });
  }

  function when(days) {
    if (days === 0) return t('common.time.today');
    if (days === 1) return t('common.time.tomorrow');
    return t('common.time.inDays', { count: days });
  }

  function riskFig(state, res, scen) {
    const href = router.href('map', 'index');
    const label = t('home.risk.title');
    if (res.state === 'nolocation') return figure({ key: 'fig-risk', href, icon: 'shield-half', label, value: '–', sub: t('home.risk.noLocation') });
    if (res.state === 'absent') return figure({ key: 'fig-risk', href, icon: 'shield-half', label, value: '–', sub: t('home.risk.absent') });
    if (res.state === 'pending') return figure({ key: 'fig-risk', href, icon: 'shield-half', label, value: '…', sub: t('home.risk.pending') });
    if (res.state !== 'ok') return figure({ key: 'fig-risk', href, icon: 'shield-half', label, value: '–', sub: t('home.risk.noData') });
    const place = state.location.saved.label ? util.stripText(state.location.saved.label.split(',')[0], 32) : null;
    return figure({
      key: 'fig-risk', href, icon: 'shield-half', label, valueText: true,
      value: t(`home.risk.band.${res.band}`),
      sub: place ? t('home.risk.subPlace', { scenario: scen.label, place }) : t('home.risk.sub', { scenario: scen.label }),
      level: res.level,
    });
  }

  function nearbyBlock(state) {
    const kinds = [['hospital', 'hospital'], ['shelter', 'house'], ['military', 'flag']];
    const online = P.has('net') ? use('net').online() : navigator.onLine !== false;
    const head = h('div', { class: 'home-block-head' },
      h('h2', { class: 'home-h', id: 'home-near-h' }, t('home.nearby.title')),
      h('a', { class: 'home-more', href: router.href('map', 'layers'), dataset: { k: 'near-more' } }, t('home.nearby.more'), ui.icon('arrow-right', { size: 16 })));
    const wrap = h('section', { class: 'home-nearby', 'aria-labelledby': 'home-near-h' }, head);

    if (!state.location?.saved) {
      wrap.appendChild(compactEmpty({
        icon: 'map-pin', title: t('home.nearby.noLocationTitle'), text: t('home.nearby.noLocationText'),
        action: { label: t('home.nearby.setLocation'), icon: 'locate-fixed', onClick: () => model.setLocation(), key: 'near-set' },
      }));
      return wrap;
    }
    const results = kinds.map(([kind, icon]) => ({ kind, icon, r: model.nearest(kind, state) }));
    if (results.every((x) => x.r.state === 'absent')) {
      wrap.appendChild(compactEmpty({ icon: 'map', title: t('home.nearby.absentTitle'), text: t('home.nearby.absentText') }));
      return wrap;
    }
    wrap.appendChild(h('ul', { class: 'home-near-list' }, results.map(({ kind, icon, r }) => {
      let main;
      let meta = null;
      if (r.state === 'ok') {
        const dir = r.bearing != null ? util.compassLabel(r.bearing) : '';
        main = h('span', { class: 'home-near-fig' }, h('strong', { class: 'num' }, util.fmtDistance(r.km)), dir ? h('span', { class: 'home-near-dir' }, dir) : null);
        if (r.fetchedAt) meta = t(online ? 'home.nearby.updated' : 'home.nearby.cached', { age: util.fmtAge(r.fetchedAt) });
      } else {
        main = h('span', { class: 'home-near-none' }, t('home.nearby.noData'));
      }
      return h('li', null, h('a', { class: 'home-near-row', href: router.href('map', 'layers', kind === 'military' ? 'military' : 'infra'), dataset: { k: `near-${kind}` } },
        ui.icon(icon, { size: 18, cls: 'home-near-icon' }),
        h('span', { class: 'home-near-text' },
          h('span', { class: 'home-near-kind' }, t(`home.nearby.kinds.${kind}`)),
          h('span', { class: 'home-near-name' }, r.state === 'ok' ? (r.name || t('home.nearby.unnamed')) : t('home.nearby.loadHint'))),
        h('span', { class: 'home-near-right' }, main, meta ? h('span', { class: ['home-near-age', !online && 'is-offline'] }, meta) : null)));
    })));
    if (!results.some((x) => x.r.state === 'ok')) {
      wrap.appendChild(h('div', { class: 'actions-row home-near-actions' },
        ui.button({ label: t('home.nearby.loadPlaces'), icon: 'map-pin', href: router.href('map', 'layers', 'infra'), variant: 'secondary', size: 'sm', attrs: { 'data-k': 'near-load' } }),
        ui.button({ label: t('home.nearby.showMilitary'), icon: 'flag', href: router.href('map', 'layers', 'military'), variant: 'secondary', size: 'sm', attrs: { 'data-k': 'near-load-mil' } })));
    }
    const place = util.stripText(String(state.location.saved.label || '').split(',')[0], 40);
    wrap.appendChild(h('p', { class: 'home-near-foot' },
      h('span', null, t('home.nearby.around', { place })),
      h('button', { class: 'home-link-btn', type: 'button', dataset: { k: 'near-change' }, on: { click: () => model.setLocation() } }, t('home.nearby.change'))));
    return wrap;
  }

  function nextBlock(state, ctx) {
    const rec = model.recommendations(state, ctx, 3);
    const head = h('div', { class: 'home-block-head' },
      h('h2', { class: 'home-h', id: 'home-next-h' }, t('home.next.title')),
      rec.engine ? h('a', { class: 'home-more', href: router.href('plan', 'score'), dataset: { k: 'next-more' } }, t('home.next.more'), ui.icon('arrow-right', { size: 16 })) : null);
    const wrap = h('section', { class: 'home-next', 'aria-labelledby': 'home-next-h' }, head);
    if (!rec.tips.length) {
      wrap.appendChild(compactEmpty({ icon: 'circle-check', title: t('home.next.doneTitle'), text: t('home.next.doneText') }));
      return wrap;
    }
    wrap.appendChild(h('ol', { class: 'home-next-list' }, rec.tips.map((tip, i) => {
      const impact = Number(tip.impact);
      const kids = [
        h('span', { class: 'home-next-num', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
        h('span', { class: 'home-next-text' }, model.tipText(tip)),
        impact > 0 ? h('span', { class: 'home-next-impact num' }, t('home.next.impact', { count: Math.round(impact) })) : null,
        ui.icon('arrow-right', { size: 18, cls: 'home-next-go' }),
      ];
      if (tip.action === 'location') {
        return h('li', null, h('button', { class: 'home-next-row', type: 'button', dataset: { k: `next-${i}` }, on: { click: () => model.setLocation() } }, kids));
      }
      return h('li', null, h('a', { class: 'home-next-row', href: tip.href || router.href('plan', 'score'), dataset: { k: `next-${i}` } }, kids));
    })));
    return wrap;
  }

  function quickBlock(state, scen) {
    const btn = (key, icon, label, opts) => ui.button({ icon, label, variant: key === 'q-add' ? 'primary' : 'secondary', attrs: { 'data-k': key }, ...opts });
    return h('section', { class: 'home-quick', 'aria-labelledby': 'home-quick-h' },
      h('h2', { class: 'visually-hidden', id: 'home-quick-h' }, t('home.quick.title')),
      h('div', { class: 'home-quick-row' },
        btn('q-add', 'plus', t('home.quick.add'), { onClick: () => model.openAdd() }),
        btn('q-scan', 'scan-barcode', t('home.quick.scan'), { onClick: () => model.openScan() }),
        btn('q-guide', 'book-open', t('home.quick.guide', { scenario: scen.label }), { href: router.href('guides', 'scenarios', scen.id) }),
        btn('q-backup', 'download', t('home.quick.backup'), { onClick: () => model.backup() })));
  }

  function installSlot() {
    if (!P.has('pwa')) return null;
    const st = model.installState();
    if (st !== 'available' && st !== 'ios') return null;
    const pwa = model.mod('pwa');
    if (!pwa || typeof pwa.renderPanel !== 'function') return null;
    const el = h('div', { class: 'home-install' });
    try {
      pwa.renderPanel(el);
    } catch (err) {
      console.warn('home: pwa.renderPanel() failed', err);
      return null;
    }
    return el;
  }

  function build(panel, rerender) {
    const state = store.get();
    const people = model.household(state);
    const scen = model.scenario(state);
    const res = model.resilience(state, rerender);
    const ctx = { resilience: res.state === 'ok' ? res.raw : null };
    const sc = model.score(state, ctx);
    const tr = sc.state === 'ok' ? model.trend(state, sc.total) : null;

    const home = h('div', { class: 'home' },
      dateline(state),
      h('div', { class: 'home-lead' }, scoreBlock(state, sc, tr), coverageBlock(state, people)),
      h('section', { class: 'home-strip', 'aria-label': t('home.strip.label') },
        householdFig(people), expiryFig(state), riskFig(state, res, scen)),
      h('div', { class: 'home-lower' }, nextBlock(state, ctx), nearbyBlock(state)),
      quickBlock(state, scen),
      installSlot(),
      h('p', { class: 'home-foot' },
        h('button', { class: 'home-foot-btn', type: 'button', dataset: { k: 'restart' }, on: { click: () => P.has('onboarding') && P.use('onboarding').start() } },
          ui.icon('refresh-cw', { size: 14 }), h('span', null, t('home.restart')))));
    if (!P.has('onboarding')) home.querySelector('.home-foot').remove();
    panel.replaceChildren(home);
  }

  function render(panel) {
    let disposed = false;
    const rerender = util.debounce(() => {
      if (disposed || !panel.isConnected) return;
      const active = document.activeElement;
      const key = panel.contains(active) ? active.closest('[data-k]')?.dataset.k : null;
      build(panel, rerender);
      if (key) panel.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
    }, 120);
    build(panel, rerender);
    const offs = RERENDER_ON.map((evt) => events.on(evt, rerender));
    return () => {
      disposed = true;
      rerender.cancel();
      offs.forEach((off) => off());
    };
  }

  return {
    id: 'home',
    order: 10,
    titleKey: 'home.title',
    ledeKey: 'home.lede',
    tabs: [{ id: 'overview', labelKey: 'home.tabs.overview', icon: 'house', render }],
  };
});
