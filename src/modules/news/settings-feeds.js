P.define('settings:feeds', (use) => {
  const { h, clear, fmtAge, fmtDate } = use('util');
  const ui = use('ui');
  const store = use('store');
  const events = use('events');
  const t = (k, p) => use('i18n').t(k, p);
  const news = () => use('news');
  const view = () => use('news.view');

  function countriesText(list) {
    return (list || []).map((c) => {
      if (c === 'WORLD') return t('news.settings.world');
      if (c === 'EU') return 'EU';
      try {
        return new Intl.DisplayNames([use('i18n').lang()], { type: 'region' }).of(c) || c;
      } catch {
        return c;
      }
    }).join(', ');
  }

  function verifiedStatus(row) {
    const { src, availability: av, status: st } = row;
    if (src.verified === 'failed') return ui.status('unknown', t('news.settings.verified.failed'));
    if (av.ok && st?.error) return ui.status('warning', t(`news.sources.error.${st.error}`));
    if (av.ok && row.fetchedAt) return ui.status('ok', t('news.sources.loaded', { count: st?.count ?? 0 }));
    if (src.verified === 'needs-proxy') return ui.status('watch', t('news.settings.verified.needsProxy'));
    if (av.reason === 'needsInput' || av.reason === 'needsLocation') return ui.status('unknown', t(`news.sources.reason.${av.reason}`));
    return ui.status('ok', t('news.settings.verified.ok'));
  }

  function feedRow(row) {
    const { src } = row;
    const id = `feed-toggle-${src.id}`;
    const failed = src.verified === 'failed';
    const sw = h('input', {
      id, type: 'checkbox', class: 'switch', role: 'switch', checked: row.enabled && !failed, disabled: failed,
      'aria-describedby': `${id}-meta`,
      on: {
        change: (e) => {
          news().setFeedEnabled(src.id, e.currentTarget.checked);
          ui.toast(t('settings.saved'), 'ok', { timeout: 1600 });
        },
      },
    });
    const consent = news().consentedProviders().includes(src.provider);
    return h('li', { class: ['form-row', 'feed-row', failed && 'is-failed'], dataset: { feed: src.id } },
      h('div', { class: 'form-row-text' },
        h('label', { class: 'label', for: id }, src.name),
        h('p', { class: 'news-meta', id: `${id}-meta` },
          h('span', null, src.label),
          view().kindBadge(src.custom ? 'custom' : src.type),
          src.lang ? h('span', { class: 'mono' }, src.lang.toUpperCase()) : null,
          h('span', null, countriesText(src.countries)),
          src.point ? h('span', null, t('news.settings.sendsLocation')) : null),
        h('div', { class: 'feed-row-state' },
          verifiedStatus(row),
          row.status?.lastAttempt ? h('span', { class: 'hint' }, t('news.sources.lastFetch', { age: fmtAge(row.status.lastAttempt) })) : null,
          src.termsUrl ? ui.externalLink(src.termsUrl, t('news.sources.terms'), { cls: 'tap-link news-src-link' }) : null,
          consent ? ui.button({
            label: t('news.settings.revoke'), variant: 'ghost', size: 'sm',
            onClick: () => {
              news().revokeProvider(src.provider);
              ui.toast(t('news.settings.revoked', { provider: news().providerInfo(src.provider).name }), 'ok');
            },
          }) : null)),
      h('div', { class: 'form-row-control' }, sw));
  }

  function customRow(feed, rerender) {
    const result = h('p', { class: 'hint feed-test-result', role: 'status' });
    return h('li', { class: 'form-row feed-row', dataset: { custom: feed.id } },
      h('div', { class: 'form-row-text' },
        h('p', { class: 'label' }, feed.label),
        h('p', { class: 'news-meta' }, h('span', { class: 'mono feed-url' }, feed.url), h('span', null, t(`news.settings.kind.${feed.kind}`))),
        result),
      h('div', { class: 'form-row-control actions-row feed-row-actions' },
        ui.button({
          icon: 'activity', label: t('news.settings.test'), variant: 'secondary', size: 'sm',
          onClick: async () => {
            result.textContent = t('news.settings.testing');
            showResult(result, await news().testFeed(feed));
          },
        }),
        ui.button({
          icon: 'trash-2', label: t('news.settings.remove'), variant: 'ghost', size: 'sm',
          onClick: async () => {
            const ok = await ui.confirm({
              title: t('news.settings.removeTitle'), text: t('news.settings.removeText', { label: feed.label }),
              confirmLabel: t('news.settings.remove'), danger: true,
            });
            if (!ok) return;
            news().removeCustomFeed(feed.id);
            rerender();
          },
        })));
  }

  function showResult(el, res) {
    clear(el);
    el.classList.toggle('is-ok', !!res.ok);
    el.classList.toggle('is-error', !res.ok);
    if (res.ok) {
      el.append(ui.status('ok', t('news.settings.testOk', { count: res.count })), ' ', h('span', null, t('news.settings.testLatest', { title: res.latest })));
      return;
    }
    const msg = ['invalidUrl', 'consent', 'empty'].includes(res.kind)
      ? t(`news.settings.testError.${res.kind}`)
      : use('net').errorText({ kind: res.kind, status: res.status });
    el.append(ui.status('warning', t('news.settings.testFailed')), ' ', h('span', null, msg));
    if (res.kind === 'cors') el.append(' ', h('a', { class: 'link', href: '#/settings/keys' }, t('news.problems.setProxy')));
  }

  function addForm(rerender) {
    const label = ui.field({ label: t('news.settings.form.label'), id: 'feed-label', placeholder: t('news.settings.form.labelPlaceholder'), attrs: { maxlength: '60' } });
    const url = ui.field({ label: t('news.settings.form.url'), id: 'feed-url', type: 'url', placeholder: 'https://example.org/feed.xml', hint: t('news.settings.form.urlHint'), attrs: { inputmode: 'url', autocomplete: 'off', spellcheck: 'false' } });
    const kind = ui.field({
      label: t('news.settings.form.kind'), id: 'feed-kind', type: 'select', value: 'rss',
      options: [['rss', t('news.settings.kind.rss')], ['json', t('news.settings.kind.json')]],
    });
    const result = h('p', { class: 'hint feed-test-result', id: 'feed-test-result', role: 'status', 'aria-live': 'polite' });
    const read = () => ({
      label: document.getElementById('feed-label').value.trim(),
      url: document.getElementById('feed-url').value.trim(),
      kind: document.getElementById('feed-kind').value,
    });
    const testBtn = ui.button({
      icon: 'activity', label: t('news.settings.test'), variant: 'secondary',
      onClick: async () => {
        result.textContent = t('news.settings.testing');
        showResult(result, await news().testFeed(read()));
      },
    });
    testBtn.id = 'feed-test';
    const addBtn = ui.button({
      icon: 'plus', label: t('news.settings.add'), variant: 'primary',
      onClick: async () => {
        const v = read();
        const safe = use('util').sanitizeUrl(v.url);
        if (!safe) {
          showResult(result, { ok: false, kind: 'invalidUrl' });
          document.getElementById('feed-url').focus();
          return;
        }
        if ((store.get().news?.customFeeds || []).some((f) => f.url === safe)) {
          clear(result).append(ui.status('watch', t('news.settings.duplicate')));
          return;
        }
        const feed = news().addCustomFeed(v);
        if (!feed) return;
        ui.toast(t('news.settings.added', { label: feed.label }), 'ok');
        const src = news().source(`custom_${feed.id}`);
        if (src && await news().askProvider(src.provider)) news().refresh({ manual: true });
        rerender();
      },
    });
    addBtn.id = 'feed-add';
    return h('div', { class: 'feed-form' },
      h('div', { class: 'feed-form-grid' }, label, url, kind),
      h('div', { class: 'actions-row' }, testBtn, addBtn),
      result);
  }

  function render(el) {
    const wrap = h('div', { class: 'feeds-settings' });
    el.appendChild(wrap);

    function paint() {
      const rows = news().sources({ region: 'world' });
      const builtin = rows.filter((r) => !r.src.custom);
      const services = builtin.filter((r) => r.src.type === 'official');
      const media = builtin.filter((r) => r.src.type === 'media');
      const customs = store.get().news?.customFeeds || [];
      const minutes = Number(store.get().settings.newsIntervalMin) || 15;
      const verifiedAt = use('data').get('feeds')?.verifiedAt;
      const sortRows = (a, b) => Number(a.src.verified === 'failed') - Number(b.src.verified === 'failed') || a.src.name.localeCompare(b.src.name);
      clear(wrap).append(
        h('div', { class: 'news-note', role: 'note' },
          ui.icon('clock', { size: 20 }),
          h('p', null, t('news.settings.interval', { count: minutes }), ' ',
            h('a', { class: 'link', href: '#/settings/general' }, t('news.settings.intervalLink')))),
        ui.section({ title: t('news.settings.officialTitle'), lede: t('news.settings.officialLede', { date: verifiedAt ? fmtDate(verifiedAt) : '–' }) },
          h('ul', { class: 'form-rows feed-rows' }, services.sort(sortRows).map(feedRow))),
        ui.section({ title: t('news.settings.mediaTitle'), lede: t('news.settings.mediaLede') },
          h('ul', { class: 'form-rows feed-rows' }, media.sort(sortRows).map(feedRow))),
        ui.section({ title: t('news.settings.customTitle'), lede: t('news.settings.customLede') },
          customs.length
            ? h('ul', { class: 'form-rows feed-rows', id: 'custom-feeds' }, customs.map((f) => customRow(f, paint)))
            : h('p', { class: 'hint', id: 'custom-feeds-empty' }, t('news.settings.noCustom')),
          addForm(paint)));
    }

    paint();
    const off = events.on('state:change', (changed) => {
      if (!changed.includes('consent')) return;
      if (wrap.contains(document.activeElement) && document.activeElement.closest('.feed-form')) return;
      paint();
    });
    return () => off();
  }

  return { render };
});
