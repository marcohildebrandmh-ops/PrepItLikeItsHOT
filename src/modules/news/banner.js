P.define('boot:alert-banner', (use) => {
  const { h, clear, fmtAge, parseDate } = use('util');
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

  const PHONE = '(max-width: 767.98px)';

  function focusToggle() {
    document.querySelector('.alert-banner-toggle')?.focus({ preventScroll: true });
  }

  function setExpanded(v) {
    expanded = v;
    render();
    focusToggle();
  }

  /* Phone, collapsed: one line for the headline and one for level, source and age (about 80 px).
     The banner heading, the other warnings and the link to all warnings come with "details". */
  function compactRow(a, count) {
    const d = parseDate(a.at);
    return h('li', { class: ['news-alert', 'alert-compact', `is-${a.level}`], dataset: { alert: a.id } },
      h('div', { class: 'alert-compact-body' },
        h('p', { class: 'alert-compact-title' }, view().headline(a.title, a.href, 'news-alert-link alert-compact-link')),
        h('p', { class: 'news-meta alert-compact-meta' },
          view().levelStatus(a.level),
          h('span', { class: 'news-source' }, a.source),
          d ? h('time', { class: 'news-time', datetime: d.toISOString() }, fmtAge(a.at)) : null,
          count > 1 ? h('span', { class: 'alert-compact-more' }, t('news.banner.moreCount', { count: count - 1 })) : null)),
      ui.button({
        icon: 'chevron-down', label: t('news.banner.details'), variant: 'ghost', iconOnly: true, size: 'sm', cls: 'alert-banner-toggle',
        attrs: { 'aria-expanded': 'false', 'aria-controls': 'alert-slot' },
        onClick: () => setExpanded(true),
      }),
      ui.button({
        icon: 'x', label: t('news.banner.dismiss', { title: a.title }), variant: 'ghost', iconOnly: true, size: 'sm', cls: 'news-alert-x',
        onClick: () => dismiss(a, 0),
      }));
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
    const phone = window.matchMedia(PHONE).matches;
    const title = h('h2', { class: ['alert-banner-title', phone && !expanded && 'visually-hidden'], id: 'alert-banner-title' },
      ui.icon('siren', { size: 18 }), h('span', null, t('news.banner.title', { count: list.length })));
    if (phone && !expanded) {
      clear(slot).appendChild(h('section', { class: ['alert-banner', 'is-compact', `is-${top}`], 'aria-labelledby': 'alert-banner-title' },
        h('div', { class: 'alert-banner-inner' }, title,
          h('ul', { class: 'news-alerts alert-banner-list' }, compactRow(list[0], list.length)))));
      return;
    }
    const show = phone ? list.length : 2;
    const visible = expanded ? list : list.slice(0, show);
    const rest = list.length - show;
    const toggle = rest > 0 || phone ? ui.button({
      icon: expanded ? 'chevron-up' : 'chevron-down',
      label: expanded ? t('news.banner.fewer') : t('news.banner.more', { count: rest }),
      variant: 'ghost', size: 'sm', cls: 'alert-banner-toggle',
      attrs: { 'aria-expanded': String(expanded) },
      onClick: () => setExpanded(!expanded),
    }) : null;
    const banner = h('section', { class: ['alert-banner', `is-${top}`], 'aria-labelledby': 'alert-banner-title' },
      h('div', { class: 'alert-banner-inner' },
        title,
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
      const mq = window.matchMedia(PHONE);
      mq.addEventListener?.('change', () => render());
    },
  };
});
