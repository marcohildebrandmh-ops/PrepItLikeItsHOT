P.define('section:news', (use) => {
  const { h, clear, fmtAge, fmtNumber } = use('util');
  const ui = use('ui');
  const store = use('store');
  const events = use('events');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const news = () => use('news');
  const view = () => use('news.view');

  const TABS = ['all', 'alerts', 'weather', 'space', 'security', 'health', 'energy'];
  const PAGE = 40;

  function regionField(onChange) {
    const n = news();
    const c = n.ctx();
    const current = store.get().settings.newsRegion || 'location';
    const effective = n.effectiveRegion();
    const opts = [
      { id: 'location', disabled: !c.loc },
      { id: 'country', disabled: !c.country },
      { id: 'world', disabled: false },
    ];
    const name = 'news-region';
    const seg = h('div', { class: 'news-seg', role: 'radiogroup', 'aria-labelledby': 'news-region-label' },
      opts.map((o) => {
        const id = `news-region-${o.id}`;
        return h('span', { class: 'news-seg-opt' },
          h('input', {
            type: 'radio', name, id, value: o.id, class: 'news-seg-input', checked: effective === o.id, disabled: o.disabled,
            on: { change: () => onChange('region', o.id) },
          }),
          h('label', { for: id, class: 'news-seg-label' }, t(`news.filters.region.${o.id}`)));
      }));
    let hint = null;
    if (current !== effective) {
      const noLoc = current === 'location' && !c.loc && !!c.country;
      hint = h('p', { class: 'hint' }, t(noLoc ? 'news.filters.noLocation' : 'news.filters.noCountry'), ' ',
        h('a', { class: 'link', href: noLoc ? '#/map/map' : '#/settings/general' }, t(noLoc ? 'news.filters.fixLocation' : 'news.filters.fixCountry')));
    }
    return h('div', { class: 'news-filter' },
      h('p', { class: 'news-filter-label', id: 'news-region-label' }, t('news.filters.region.label')),
      seg,
      hint);
  }

  function langField(onChange) {
    const langs = news().effectiveLangs();
    const chips = i18n.langs.map((l) => {
      const id = `news-lang-${l}`;
      return h('span', { class: 'news-chip' },
        h('input', {
          type: 'checkbox', id, class: 'news-chip-input', value: l, checked: langs.includes(l),
          on: {
            change: (e) => {
              const box = e.currentTarget;
              const next = i18n.langs.filter((x) => (x === l ? box.checked : langs.includes(x)));
              if (!next.length) {
                box.checked = true;
                ui.toast(t('news.filters.oneLang'), 'watch', { timeout: 2400 });
                return;
              }
              onChange('langs', next);
            },
          },
        }),
        h('label', { for: id, class: 'news-chip-label' }, h('span', { class: 'news-chip-code', 'aria-hidden': 'true' }, l.toUpperCase()), h('span', null, t(`shell.langNames.${l}`))));
    });
    return h('fieldset', { class: 'news-filter' },
      h('legend', { class: 'news-filter-label' }, t('news.filters.langs')),
      h('div', { class: 'news-chips' }, chips),
      h('p', { class: 'hint' }, t('news.filters.langsHint')));
  }

  function connectBlock(pending, { compact }) {
    const n = news();
    const boxes = new Map();
    const group = (title, list) => (list.length ? h('div', { class: 'news-connect-group' },
      h('p', { class: 'news-connect-group-title' }, title),
      h('ul', { class: 'news-connect-list' }, list.map((p) => {
        const id = `news-consent-${p.id.replace(/[^a-z0-9]/gi, '-')}`;
        const box = h('input', { type: 'checkbox', id, class: 'check', value: p.id });
        boxes.set(p.id, box);
        return h('li', { class: 'news-connect-row' },
          h('label', { for: id, class: 'news-connect-name' }, box, h('span', null, p.name)),
          h('div', { class: 'news-connect-text' },
            h('p', { class: 'hint' }, n.dataSentText(p)),
            p.termsUrl ? h('p', { class: 'news-connect-terms' }, ui.externalLink(p.termsUrl, t('news.sources.terms'), { cls: 'tap-link' })) : null));
      }))) : null);
    const services = pending.filter((p) => p.services);
    const feeds = pending.filter((p) => !p.services);
    const status = h('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
    const allow = ui.button({
      icon: 'circle-check', label: t('news.connect.allow'), variant: 'primary',
      onClick: () => {
        const picked = [...boxes].filter(([, b]) => b.checked).map(([id]) => id);
        if (!picked.length) {
          status.textContent = t('news.connect.none');
          ui.toast(t('news.connect.none'), 'watch', { timeout: 2400 });
          return;
        }
        n.grantProviders(picked);
        ui.toast(t('news.connect.granted', { count: picked.length }), 'ok', { timeout: 2400 });
        n.refresh({ manual: true });
      },
    });
    allow.id = 'news-connect-allow';
    const selectAll = ui.button({
      label: t('news.connect.selectAll'), variant: 'ghost',
      onClick: () => {
        const all = [...boxes.values()].every((b) => b.checked);
        for (const b of boxes.values()) b.checked = !all;
      },
    });
    selectAll.id = 'news-connect-all';
    const body = [
      h('p', { class: 'block-lede' }, t('news.connect.lede')),
      group(t('news.connect.services'), services),
      group(t('news.connect.feeds'), feeds),
      h('div', { class: 'actions-row' }, allow, selectAll),
      h('p', { class: 'hint' }, t('news.connect.revoke')),
      status,
    ];
    if (compact) {
      return ui.accordion({ id: 'news-connect-more', title: t('news.connect.moreTitle'), icon: 'rss', badge: String(pending.length), body: () => body, cls: 'news-connect' });
    }
    return h('section', { class: 'block news-connect', id: 'news-connect' },
      h('p', { class: 'kicker' }, t('news.connect.kicker')),
      h('h2', { class: 'block-title' }, t('news.connect.title')),
      body);
  }

  function statusText(itemsCount) {
    const n = news();
    const last = n.lastUpdated();
    if (n.isRunning()) return [ui.icon('refresh-cw', { size: 16, cls: 'news-spin' }), h('span', null, t('news.status.checking'))];
    if (n.isOffline()) {
      return [ui.status('warning', t('news.status.offline')),
        h('span', null, last ? t('news.status.offlineCached', { count: itemsCount, age: fmtAge(last) }) : t('news.status.offlineEmpty'))];
    }
    if (!last) return [h('span', null, t('news.status.never'))];
    return [ui.icon('clock', { size: 16 }), h('span', null, t('news.status.updated', { age: fmtAge(last), count: itemsCount }))];
  }

  function problemsNote(srcRows) {
    const active = srcRows.filter((r) => r.availability.ok && r.status?.error);
    const cors = active.filter((r) => r.status.error === 'cors');
    const other = active.filter((r) => r.status.error !== 'cors');
    const proxy = srcRows.filter((r) => r.availability.reason === 'needsProxy');
    const notes = [];
    if (cors.length) {
      notes.push(h('div', { class: 'news-note is-warning', role: 'note', id: 'news-cors-note' },
        ui.icon('triangle-alert', { size: 20 }),
        h('p', null, t('news.problems.cors', { names: cors.map((r) => r.src.label).join(', ') }), ' ',
          h('a', { class: 'link', href: '#/settings/keys' }, t('news.problems.setProxy')))));
    }
    if (other.length) {
      notes.push(h('div', { class: 'news-note', role: 'note' },
        ui.icon('info', { size: 20 }),
        h('p', null, t('news.problems.other', { count: other.length, names: other.map((r) => r.src.label).join(', ') }))));
    }
    if (proxy.length) {
      notes.push(h('div', { class: 'news-note', role: 'note', id: 'news-proxy-note' },
        ui.icon('plug', { size: 20 }),
        h('p', null, t('news.problems.needsProxy', { count: proxy.length }), ' ',
          h('a', { class: 'link', href: '#/settings/keys' }, t('news.problems.setProxy')))));
    }
    return notes.length ? h('div', { class: 'news-notes' }, notes) : null;
  }

  function alertsBlock(list, tab) {
    const active = list;
    if (!active.length) {
      if (tab !== 'alerts') return null;
      const c = news().ctx();
      return h('section', { class: 'block news-alerts-block' },
        h('h2', { class: 'block-title block-title-sm' }, t('news.alerts.title')),
        h('p', { class: 'news-calm' }, ui.status('ok', t('news.alerts.none')), ' ',
          h('span', { class: 'hint' }, c.loc ? t('news.alerts.noneHint') : t('news.alerts.noLocation'))));
    }
    return h('section', { class: 'block news-alerts-block', 'aria-labelledby': 'news-alerts-title' },
      h('h2', { class: 'block-title block-title-sm', id: 'news-alerts-title' }, t('news.alerts.title'),
        h('span', { class: 'news-count' }, fmtNumber(active.length))),
      h('ul', { class: 'news-alerts' }, active.map((a) => view().alertRow(a))));
  }

  function kpLine() {
    const kp = news().kpNow();
    if (!kp) return null;
    const v = Number(kp.kp);
    let level = 'ok';
    if (v >= 8) level = 'critical';
    else if (v >= 6) level = 'warning';
    else if (v >= 5) level = 'watch';
    const key = v >= 5 ? 'news.space.storm' : v >= 4 ? 'news.space.active' : 'news.space.quiet';
    return h('div', { class: 'news-kp' },
      h('p', { class: 'kicker' }, t('news.space.kicker')),
      h('p', { class: 'news-kp-figure' }, h('span', { class: 'num' }, fmtNumber(v, { maximumFractionDigits: 1 })), h('span', { class: 'news-kp-unit' }, 'Kp')),
      h('div', null, ui.status(level, t(key)), h('p', { class: 'hint' }, t('news.space.hint'), ' ', view().timeEl(kp.at || kp.fetchedAt))));
  }

  function itemsList(list, tab) {
    if (!list.length) {
      return ui.empty({
        icon: news().TOPIC_ICON[tab] || 'newspaper',
        title: t('news.empty.title', { topic: t(`news.tabs.${tab}`) }),
        text: t('news.empty.text'),
      });
    }
    let shown = PAGE;
    const listTitle = t('news.list.label', { topic: t(`news.tabs.${tab}`) });
    const ol = h('ol', { class: 'news-list', 'aria-label': listTitle });
    const more = h('div', { class: 'news-more' });
    function paint() {
      clear(ol);
      for (const it of list.slice(0, shown)) ol.appendChild(view().itemRow(it));
      clear(more);
      if (list.length > shown) {
        more.appendChild(ui.button({
          icon: 'chevron-down', label: t('news.list.more', { count: Math.min(PAGE, list.length - shown) }), variant: 'secondary',
          onClick: () => {
            const firstNew = shown;
            shown += PAGE;
            paint();
            ol.children[firstNew]?.querySelector('a, .is-plain')?.focus?.();
          },
        }));
      }
    }
    paint();
    // Hidden h2 so the h3 headlines follow the page h1 without skipping a level.
    return h('div', { class: 'news-list-wrap' }, h('h2', { class: 'visually-hidden' }, listTitle), ol, more);
  }

  function reasonStatus(row) {
    const { availability: av, status: st } = row;
    if (av.ok) {
      if (st?.error) return ui.status('warning', t(`news.sources.error.${st.error}`));
      if (row.fetchedAt) return ui.status('ok', t('news.sources.loaded', { count: st?.count ?? 0 }));
      return ui.status('unknown', t('news.sources.waiting'));
    }
    const lvl = av.reason === 'needsProxy' ? 'watch' : 'unknown';
    return ui.status(lvl, t(`news.sources.reason.${av.reason}`));
  }

  function sourcesList(rows) {
    const n = news();
    const visible = rows.filter((r) => !['failed', 'needsInput'].includes(r.availability.reason));
    const rank = (r) => (r.availability.ok ? 0 : { consent: 1, needsProxy: 2, needsLocation: 3, disabled: 4, region: 5, lang: 6 }[r.availability.reason] ?? 7);
    visible.sort((a, b) => rank(a) - rank(b) || a.src.label.localeCompare(b.src.label));
    const hidden = rows.length - visible.length;
    return h('div', { class: 'news-sources-wrap' },
      h('ul', { class: 'news-sources' }, visible.map((r) => {
        const { src, status: st } = r;
        const actions = [];
        if (r.availability.reason === 'consent') {
          actions.push(ui.button({ label: t('news.sources.allow'), size: 'sm', variant: 'secondary', onClick: async () => {
            if (await n.askProvider(src.provider)) n.refresh({ manual: true });
          } }));
        }
        if (r.availability.reason === 'needsProxy' || st?.error === 'cors') {
          actions.push(h('a', { class: 'link tap-link news-src-link', href: '#/settings/keys' }, t('news.problems.setProxy')));
        }
        if (src.termsUrl) actions.push(ui.externalLink(src.termsUrl, t('news.sources.terms'), { cls: 'tap-link news-src-link' }));
        return h('li', { class: 'news-src', dataset: { source: src.id } },
          h('div', { class: 'news-src-main' },
            h('p', { class: 'news-src-name' }, src.name),
            h('p', { class: 'news-meta' },
              h('span', null, src.label),
              view().kindBadge(src.custom ? 'custom' : src.type),
              src.lang ? h('span', { class: 'mono' }, src.lang.toUpperCase()) : null,
              h('span', null, t('news.sources.minInterval', { count: n.minIntervalMin(src) })))),
          h('div', { class: 'news-src-state' },
            reasonStatus(r),
            h('p', { class: 'news-src-when' }, st?.lastAttempt
              ? t('news.sources.lastFetch', { age: fmtAge(st.lastAttempt) })
              : t('news.sources.neverFetched')),
            st?.error && r.availability.ok ? h('p', { class: 'hint news-src-error' }, use('net').errorText({ kind: st.error, status: st.status })) : null),
          h('div', { class: 'news-src-actions' }, actions));
      })),
      hidden > 0 ? h('p', { class: 'hint' }, t('news.sources.hidden', { count: hidden })) : null,
      h('p', { class: 'hint' }, t('news.sources.note'), ' ', h('a', { class: 'link', href: '#/settings/feeds' }, t('news.sources.manage'))));
  }

  function aiBlock(list, region) {
    if (!P.has('ai')) return null;
    return ui.accordion({
      id: 'news-ai', title: t('news.ai.title'), icon: 'bot',
      body: () => {
        const el = h('div', { class: 'news-ai' });
        const payload = {
          kind: 'news',
          items: list.slice(0, 30).map((it) => ({ title: it.title, source: it.source, time: it.at })),
          region: { mode: region, country: news().ctx().country },
        };
        try {
          use('ai').panel(el, payload);
        } catch {
          el.appendChild(h('p', { class: 'hint' }, t('news.ai.unavailable')));
        }
        return el;
      },
    });
  }

  function renderTab(tab) {
    return (panel) => {
      const n = news();
      n.start();
      if (store.get().news?.lastTab !== tab) {
        store.update((s) => {
          s.news.lastTab = tab;
        });
      }
      const statusEl = h('p', { class: 'news-status', role: 'status', 'aria-live': 'polite' });
      const refreshBtn = ui.button({
        icon: 'refresh-cw', label: t('news.refresh'), variant: 'secondary', size: 'sm',
        onClick: async () => {
          if (n.isOffline()) {
            ui.toast(t('news.status.offlineToast'), 'warning');
            paintStatus();
            return;
          }
          refreshBtn.disabled = true;
          const p = n.refresh({ manual: true });
          paintStatus();
          const res = await p;
          refreshBtn.disabled = false;
          const fetched = res?.results?.length || 0;
          if (!fetched && n.hasAnyConsent()) ui.toast(t('news.status.upToDate'), 'ok', { timeout: 2200 });
        },
      });
      refreshBtn.id = 'news-refresh';
      const filters = h('div', { class: 'news-filters' });
      const dyn = h('div', { class: 'news-dyn' });
      let count = 0;

      function onFilter(kind, value) {
        store.update((s) => {
          if (kind === 'region') s.settings.newsRegion = value;
          else s.settings.newsLangs = value;
        });
        paintFilters();
        paint();
        n.refresh({ manual: true });
      }

      function paintFilters() {
        clear(filters).append(regionField(onFilter), langField(onFilter));
      }

      function paintStatus() {
        clear(statusEl).append(...statusText(count));
      }

      function paint() {
        const region = n.effectiveRegion();
        const list = n.items({ tab, region });
        count = list.length;
        paintStatus();
        const rows = n.sources();
        const pending = n.pendingProviders();
        const anyConsent = n.hasAnyConsent();
        const alertList = tab === 'alerts' ? n.alerts() : [];
        clear(dyn);
        if (pending.length && !anyConsent) {
          dyn.append(connectBlock(pending, { compact: false }));
        } else {
          dyn.append(...[
            problemsNote(rows),
            tab === 'space' ? kpLine() : null,
            alertsBlock(alertList, tab),
            anyConsent ? itemsList(list, tab) : null,
          ].filter(Boolean));
        }
        const accs = h('div', { class: 'news-accs' },
          pending.length && anyConsent ? connectBlock(pending, { compact: true }) : null,
          ui.accordion({ id: 'news-sources', title: t('news.sources.title'), icon: 'rss', badge: String(rows.filter((r) => r.availability.ok).length), body: () => sourcesList(rows) }),
          anyConsent ? aiBlock(n.items({ tab: 'all', region }), region) : null);
        dyn.append(accs);
      }

      panel.append(
        h('div', { class: 'news-bar' }, statusEl, refreshBtn),
        filters,
        dyn);
      paintFilters();
      paint();

      const offs = [
        events.on('news:update', () => {
          paint();
        }),
        events.on('state:change', (changed) => {
          if (changed.includes('consent') || changed.includes('location')) {
            paintFilters();
            paint();
          }
        }),
      ];
      const timer = setInterval(paintStatus, 60000);
      return () => {
        offs.forEach((off) => off());
        clearInterval(timer);
      };
    };
  }

  return {
    id: 'news',
    order: 60,
    titleKey: 'news.title',
    ledeKey: 'news.lede',
    tabs: TABS.map((id) => ({ id, labelKey: `news.tabs.${id}`, icon: use('news').TOPIC_ICON[id], render: renderTab(id) })),
  };
});
