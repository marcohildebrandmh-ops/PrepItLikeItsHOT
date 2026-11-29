P.define('boot:ticker', (use) => {
  const { h, clear, fmtAge } = use('util');
  const ui = use('ui');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const news = () => use('news');
  const view = () => use('news.view');

  const HOLD_MS = 6500;
  const SCROLL_PX_PER_S = 45;
  const ANNOUNCE_GAP_MS = 60000;
  const MAX = 20;

  let root = null;
  let refs = {};
  let list = [];
  let idx = 0;
  let timer = null;
  let remaining = HOLD_MS;
  let startedAt = 0;
  let scrollAnim = null;
  let enterAnim = null;
  const paused = { hover: false, focus: false, tap: false, manual: false };
  let suppressClick = false;
  let live = null;
  let lastAnnounce = 0;
  const queue = [];
  let announceTimer = null;
  let mql = null;

  const enabled = () => !!store.get().settings.tickerEnabled;
  const staticMode = () => !ui.motionOK();
  const isPaused = () => Object.values(paused).some(Boolean);

  function liveRegion() {
    if (live && document.body.contains(live)) return live;
    live = h('div', { id: 'news-ticker-live', class: 'visually-hidden', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    document.body.appendChild(live);
    return live;
  }

  function buildList() {
    const n = news();
    const out = [];
    const seen = new Set();
    const norm = (s) => use('news.classify').normalize(s).trim();
    for (const a of n.alerts().filter((x) => !x.dismissed)) {
      out.push({ id: a.id, title: a.title, source: a.source, at: a.at, href: a.href, alert: true, level: a.level, topic: 'alerts' });
      seen.add(norm(a.title));
    }
    for (const it of n.items({ tab: 'all', limit: 60 })) {
      if (out.length >= MAX) break;
      const key = norm(it.title);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id: it.id, title: it.title, source: it.source, at: it.at, href: it.link, alert: it.alert, level: it.level, topic: it.alert ? 'alerts' : it.topic });
    }
    return out.slice(0, MAX);
  }

  function queueAnnouncements() {
    for (const it of list) {
      if (it.alert && view().claimAnnounce(it.id)) queue.push(it);
    }
    flushAnnounce();
  }

  function flushAnnounce() {
    if (!queue.length || Date.now() - lastAnnounce < ANNOUNCE_GAP_MS) return;
    const it = queue.shift();
    lastAnnounce = Date.now();
    const region = liveRegion();
    setTimeout(() => {
      region.textContent = t('news.ticker.announce', { title: it.title, source: it.source });
    }, 300);
  }

  function stopTimers() {
    clearTimeout(timer);
    timer = null;
    scrollAnim?.cancel();
    enterAnim?.cancel();
    scrollAnim = null;
    enterAnim = null;
  }

  function schedule(ms) {
    clearTimeout(timer);
    remaining = ms;
    startedAt = Date.now();
    if (!isPaused() && !staticMode() && list.length > 1) timer = setTimeout(() => go(1), ms);
  }

  function applyPause() {
    if (!root) return;
    const p = isPaused();
    root.dataset.paused = String(p);
    if (refs.pauseBtn) {
      const manual = paused.manual;
      refs.pauseBtn.setAttribute('aria-pressed', String(manual));
      refs.pauseBtn.setAttribute('aria-label', manual ? t('news.ticker.play') : t('news.ticker.pause'));
      refs.pauseBtn.title = manual ? t('news.ticker.play') : t('news.ticker.pause');
      refs.pauseBtn.querySelector('use')?.setAttribute('href', manual ? '#i-play' : '#i-pause');
    }
    if (staticMode()) return;
    if (p) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
        remaining = Math.max(800, remaining - (Date.now() - startedAt));
      }
      scrollAnim?.pause();
    } else if (!timer && list.length > 1) {
      scrollAnim?.play();
      schedule(remaining);
    }
  }

  function setPause(kind, value) {
    if (paused[kind] === value) return;
    paused[kind] = value;
    applyPause();
  }

  function itemNode(it, motion) {
    const link = it.href
      ? h('a', {
        class: 'ticker-link', href: it.href, target: '_blank', rel: 'noopener noreferrer', tabindex: motion ? '-1' : null,
        on: {
          click: (e) => {
            if (suppressClick) {
              e.preventDefault();
              suppressClick = false;
            }
          },
        },
      }, it.title, motion ? null : h('span', { class: 'visually-hidden' }, ` (${t('news.item.opensNew')})`))
      : h('span', { class: 'ticker-link is-plain' }, it.title);
    return h('span', { class: ['ticker-item', it.alert && 'is-alert', it.level && `is-${it.level}`] },
      ui.icon(it.alert ? 'siren' : view().topicIcon(it.topic), { size: 16, cls: 'ticker-icon' }),
      link,
      h('span', { class: 'ticker-meta' }, h('span', { class: 'ticker-source' }, it.source), h('span', { 'aria-hidden': 'true' }, ' · '), fmtAge(it.at)));
  }

  function show(i, dir = 1) {
    if (!root || !list.length) return;
    stopTimers();
    idx = (i + list.length) % list.length;
    const it = list[idx];
    const motion = !staticMode();
    const node = itemNode(it, motion);
    clear(refs.track).appendChild(node);
    refs.count.textContent = t('news.ticker.position', { n: idx + 1, total: list.length });
    root.dataset.alert = String(!!it.alert);
    if (!motion) return;
    if (typeof node.animate === 'function') {
      enterAnim = node.animate([{ transform: `translateY(${dir > 0 ? 70 : -70}%)`, opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    requestAnimationFrame(() => {
      if (!root || refs.track.firstChild !== node) return;
      const overflow = node.scrollWidth - refs.view.clientWidth;
      let hold = HOLD_MS;
      if (overflow > 8 && typeof node.animate === 'function') {
        const dur = (overflow / SCROLL_PX_PER_S) * 1000;
        scrollAnim = node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-overflow - 16}px)` }], { duration: dur, delay: 1400, fill: 'forwards', easing: 'linear' });
        hold = Math.max(HOLD_MS, dur + 1400 + 2200);
        if (isPaused()) scrollAnim.pause();
      }
      schedule(hold);
    });
  }

  function go(step) {
    if (!list.length) return;
    show(idx + step, step);
  }

  function closeTicker() {
    store.update((s) => {
      s.settings.tickerEnabled = false;
    });
    ui.toast(t('news.ticker.closed'), 'ok', {
      timeout: 7000,
      action: {
        label: t('news.ticker.undo'),
        onClick: () => store.update((s) => {
          s.settings.tickerEnabled = true;
        }),
      },
    });
  }

  function build() {
    const slot = document.getElementById('ticker-slot');
    if (!slot) return;
    stopTimers();
    const motion = !staticMode();
    list = buildList();
    refs = {};
    refs.track = h('div', { class: 'ticker-track' });
    refs.view = h('div', { class: 'ticker-view', 'aria-hidden': motion ? 'true' : null }, refs.track);
    refs.count = h('span', { class: 'ticker-count', 'aria-hidden': motion ? 'true' : null });
    const ctl = (icon, label, onClick, id) => {
      const b = ui.button({ icon, label, variant: 'ghost', iconOnly: true, size: 'sm', onClick, cls: 'ticker-btn' });
      if (id) b.id = id;
      return b;
    };
    refs.prev = ctl('chevron-left', t('news.ticker.prev'), () => go(-1), 'ticker-prev');
    refs.next = ctl('chevron-right', t('news.ticker.next'), () => go(1), 'ticker-next');
    refs.pauseBtn = motion ? ctl('pause', t('news.ticker.pause'), () => setPause('manual', !paused.manual), 'ticker-pause') : null;
    if (refs.pauseBtn) refs.pauseBtn.setAttribute('aria-pressed', 'false');
    const close = ctl('x', t('news.ticker.close'), closeTicker, 'ticker-close');
    const empty = !list.length;
    root = h('section', { class: 'ticker', 'aria-label': t('news.ticker.label'), dataset: { mode: motion ? 'motion' : 'static', paused: 'false' } },
      h('a', { class: 'ticker-label', href: '#/news/all', 'aria-label': t('news.ticker.title') }, ui.icon('newspaper', { size: 16 }), h('span', null, t('news.ticker.title'))),
      empty
        ? h('p', { class: 'ticker-empty' }, t('news.ticker.empty'), ' ', h('a', { class: 'link', href: '#/news/all' }, t('news.ticker.open')))
        : refs.view,
      h('div', { class: 'ticker-ctrl' }, empty ? null : [refs.count, refs.prev, refs.pauseBtn, refs.next], close));

    root.addEventListener('mouseenter', () => setPause('hover', true));
    root.addEventListener('mouseleave', () => setPause('hover', false));
    root.addEventListener('focusin', () => setPause('focus', true));
    root.addEventListener('focusout', (e) => {
      if (!root.contains(e.relatedTarget)) setPause('focus', false);
    });
    refs.view.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (staticMode()) return;
      if (!paused.tap) {
        suppressClick = !!e.target.closest?.('a');
        setPause('tap', true);
      } else if (!e.target.closest?.('a')) {
        suppressClick = false;
        setPause('tap', false);
      }
    });

    clear(slot).appendChild(root);
    paused.hover = false;
    paused.focus = false;
    paused.tap = false;
    applyPause();
    if (!empty) show(Math.min(idx, list.length - 1));
    queueAnnouncements();
  }

  function update() {
    if (!enabled()) return;
    if (!root || !document.body.contains(root)) {
      build();
      return;
    }
    const currentId = list[idx]?.id;
    const next = buildList();
    const wasEmpty = !list.length;
    list = next;
    if (wasEmpty !== !list.length) {
      build();
      return;
    }
    if (!list.length) return;
    const keep = list.findIndex((x) => x.id === currentId);
    if (keep >= 0) {
      idx = keep;
      refs.count.textContent = t('news.ticker.position', { n: idx + 1, total: list.length });
    } else {
      show(0);
    }
    queueAnnouncements();
  }

  function unmount() {
    stopTimers();
    const slot = document.getElementById('ticker-slot');
    if (slot && root && slot.contains(root)) clear(slot);
    root = null;
    clearInterval(announceTimer);
    announceTimer = null;
  }

  function sync() {
    if (enabled()) {
      build();
      if (!announceTimer) announceTimer = setInterval(flushAnnounce, 10000);
    } else {
      unmount();
    }
  }

  function ensure() {
    if (enabled() && (!root || !document.body.contains(root))) sync();
  }

  return {
    order: 50,
    run() {
      liveRegion();
      news().start();
      sync();
      events.on('news:update', update);
      events.on('alerts:update', update);
      events.on('lang:change', () => setTimeout(sync, 0));
      events.on('route:change', ensure);
      let lastMotion = store.get().settings.motion;
      events.on('state:change', (changed) => {
        if (!changed.includes('settings')) return;
        const s = store.get().settings;
        const motionChanged = s.motion !== lastMotion;
        lastMotion = s.motion;
        if (motionChanged || !!root !== enabled()) sync();
      });
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      mql.addEventListener?.('change', () => {
        if (enabled()) sync();
      });
    },
  };
});
