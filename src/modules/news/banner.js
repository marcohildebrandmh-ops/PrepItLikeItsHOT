P.define('boot:alert-banner', (use) => {
  const { h, clear } = use('util');
  const ui = use('ui');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const news = () => use('news');
  const view = () => use('news.view');
  let expanded = false;
  let live = null;

  function liveRegion() {
    if (live && document.body.contains(live)) return live;
    live = h('div', { id: 'news-alert-live', class: 'visually-hidden', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    document.body.appendChild(live);
    return live;
  }

  function announce(list) {
    const fresh = list.filter((a) => view().claimAnnounce(a.id));
    if (!fresh.length) return;
    const a = fresh[0];
    const msg = t('news.banner.announce', { level: t(`news.level.${a.level}`), title: a.title, source: a.source });
    const extra = fresh.length > 1 ? ` ${t('news.banner.andMore', { count: fresh.length - 1 })}` : '';
    const region = liveRegion();
    setTimeout(() => {
      region.textContent = msg + extra;
    }, 400);
  }

  function dismiss(a, rowIndex) {
    news().dismissAlert(a.id);
    ui.toast(t('news.banner.dismissed'), 'ok', {
      timeout: 6000,
      action: { label: t('news.banner.undo'), onClick: () => news().restoreAlert(a.id) },
    });
    requestAnimationFrame(() => {
      const slot = document.getElementById('alert-slot');
      const xs = slot ? slot.querySelectorAll('.news-alert-x') : [];
      const target = xs[Math.min(rowIndex, xs.length - 1)] || document.getElementById('main');
      target?.focus({ preventScroll: true });
    });
  }

  function render() {
    const slot = document.getElementById('alert-slot');
    if (!slot) return;
    const list = news().alerts().filter((a) => !a.dismissed);
    if (!list.length) {
      clear(slot);
      return;
    }
    announce(list);
    const top = list[0].level;
    const show = window.matchMedia('(max-width: 767.98px)').matches ? 1 : 2;
    const visible = expanded ? list : list.slice(0, show);
    const rest = list.length - show;
    const toggle = rest > 0 ? ui.button({
      icon: expanded ? 'chevron-up' : 'chevron-down',
      label: expanded ? t('news.banner.fewer') : t('news.banner.more', { count: rest }),
      variant: 'ghost', size: 'sm', cls: 'alert-banner-toggle',
      attrs: { 'aria-expanded': String(expanded) },
      onClick: () => {
        expanded = !expanded;
        render();
        document.querySelector('.alert-banner-toggle')?.focus({ preventScroll: true });
      },
    }) : null;
    const banner = h('section', { class: ['alert-banner', `is-${top}`], 'aria-labelledby': 'alert-banner-title' },
      h('div', { class: 'alert-banner-inner' },
        h('h2', { class: 'alert-banner-title', id: 'alert-banner-title' },
          ui.icon('siren', { size: 18 }), h('span', null, t('news.banner.title', { count: list.length }))),
        h('ul', { class: 'news-alerts alert-banner-list' }, visible.map((a, i) => view().alertRow(a, { onDismiss: (x) => dismiss(x, i) }))),
        h('div', { class: 'alert-banner-foot' },
          toggle,
          h('a', { class: 'link alert-banner-all', href: '#/news/alerts' }, t('news.banner.all')))));
    clear(slot).appendChild(banner);
  }

  function ensure() {
    const slot = document.getElementById('alert-slot');
    if (slot && !slot.firstChild) render();
  }

  return {
    order: 40,
    run() {
      liveRegion();
      news().start();
      render();
      events.on('alerts:update', render);
      events.on('lang:change', () => setTimeout(render, 0));
      events.on('route:change', ensure);
    },
  };
});
