P.define('search', (use) => {
  const { h, clear, debounce } = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const providers = new Map();
  const MAX = 40;
  let dlg = null;
  let token = 0;

  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function matches(q, ...fields) {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    const hay = norm(fields.join(' '));
    return terms.every((term) => hay.includes(term));
  }

  function rank(q, title) {
    const nq = norm(q).trim();
    const nt = norm(title);
    if (!nq) return 0;
    if (nt.startsWith(nq)) return 3;
    if (nt.includes(nq)) return 2;
    return 1;
  }

  function provider(p) {
    if (!p || !p.id || typeof p.search !== 'function') throw new Error('search.provider: needs {id, search}');
    providers.set(p.id, p);
  }

  provider({
    id: 'core-sections',
    order: 0,
    search(q) {
      const router = use('router');
      const out = [];
      for (const n of router.NAV) {
        const title = t(`shell.nav.${n.id}`);
        if (matches(q, title, t(`shell.sections.${n.id}.lede`))) out.push({ title, sub: t('shell.palette.section'), icon: n.icon, go: router.href(n.id), score: rank(q, title) });
        const api = router.section(n.id);
        if (api && api.tabs.length > 1) {
          for (const tab of api.tabs) {
            const label = t(tab.labelKey);
            if (q && matches(q, label, title)) out.push({ title: label, sub: title, icon: tab.icon || n.icon, go: router.href(n.id, tab.id), score: rank(q, label) });
          }
        }
      }
      const settings = router.section('settings');
      const settingsTitle = t('shell.header.settings');
      if (settings) {
        for (const tab of settings.tabs) {
          const label = t(tab.labelKey);
          if (matches(q, label, settingsTitle)) out.push({ title: label, sub: settingsTitle, icon: tab.icon || 'settings', go: router.href('settings', tab.id), score: rank(q, label) });
        }
      }
      return out;
    },
  });

  /* Individual settings, so that "units" or "proxy" lands on the right control. */
  const SETTINGS = [
    { id: 'units', tab: 'general', param: 'units', icon: 'scale' },
    { id: 'language', tab: 'general', param: 'language', icon: 'languages' },
    { id: 'country', tab: 'general', param: 'country', icon: 'flag' },
    { id: 'theme', tab: 'general', param: 'theme', icon: 'moon' },
    { id: 'motion', tab: 'general', param: 'motion', icon: 'sliders-horizontal' },
    { id: 'ticker', tab: 'general', param: 'ticker', icon: 'newspaper' },
    { id: 'proxy', tab: 'keys', icon: 'shield' },
    { id: 'keys', tab: 'keys', icon: 'key-round' },
    { id: 'ai', tab: 'ai', icon: 'bot' },
    { id: 'feeds', tab: 'feeds', icon: 'rss' },
    { id: 'layers', tab: 'layers', icon: 'layers' },
    { id: 'export', tab: 'data', param: 'export', icon: 'download' },
    { id: 'import', tab: 'data', param: 'import', icon: 'upload' },
    { id: 'reset', tab: 'data', param: 'reset', icon: 'trash-2' },
  ];

  provider({
    id: 'core-settings',
    order: 1,
    search(q) {
      if (!q) return [];
      const router = use('router');
      if (!router.section('settings')) return [];
      const i18n = use('i18n');
      const settingsTitle = t('shell.header.settings');
      const out = [];
      for (const it of SETTINGS) {
        const key = `shell.palette.settings.${it.id}`;
        const title = t(`${key}.title`);
        const fields = [title, t(`${key}.keywords`), i18n.tFor('en', `${key}.title`), i18n.tFor('en', `${key}.keywords`)];
        if (!matches(q, ...fields)) continue;
        out.push({
          title,
          sub: `${settingsTitle} · ${t(`settings.tabs.${it.tab}`)}`,
          icon: it.icon,
          go: router.href('settings', it.tab, it.param),
          score: rank(q, title) + 0.5,
        });
      }
      return out;
    },
  });

  function close() {
    if (dlg) {
      const d = dlg;
      dlg = null;
      d.close();
      d.remove();
    }
  }

  function open(initial = '') {
    if (dlg) return;
    const ui = use('ui');
    const opener = document.activeElement;
    const listId = 'palette-list';
    let results = [];
    let active = 0;

    const input = h('input', {
      class: 'palette-input', type: 'search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': listId,
      'aria-autocomplete': 'list', 'aria-label': t('shell.palette.label'), placeholder: t('shell.palette.placeholder'),
      autocomplete: 'off', spellcheck: 'false', value: initial,
    });
    const list = h('ul', { class: 'palette-list', id: listId, role: 'listbox', tabindex: '-1', 'aria-label': t('shell.palette.results') });
    const empty = h('p', { class: 'palette-empty', hidden: true }, t('shell.palette.empty'));
    const hint = h('p', { class: 'palette-hint' },
      h('span', null, h('kbd', null, '↑'), h('kbd', null, '↓'), ' ', t('shell.palette.hintMove')),
      h('span', null, h('kbd', null, 'Enter'), ' ', t('shell.palette.hintOpen')),
      h('span', null, h('kbd', null, 'Esc'), ' ', t('shell.palette.hintClose')));

    dlg = h('dialog', { class: 'palette', 'aria-label': t('shell.palette.label') },
      h('div', { class: 'palette-bar' }, ui.icon('search', { size: 20 }), input),
      list, empty, hint);

    function setActive(i) {
      active = Math.max(0, Math.min(results.length - 1, i));
      [...list.children].forEach((li, idx) => li.setAttribute('aria-selected', String(idx === active)));
      const li = list.children[active];
      if (li) {
        input.setAttribute('aria-activedescendant', li.id);
        li.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }

    function choose(i) {
      const r = results[i];
      if (!r) return;
      close();
      if (typeof r.go === 'function') r.go();
      else if (typeof r.go === 'string') use('router').go(r.go);
    }

    function paint() {
      clear(list);
      input.setAttribute('aria-expanded', String(results.length > 0));
      results.forEach((r, i) => {
        list.appendChild(h('li', {
          id: `palette-opt-${i}`, role: 'option', class: 'palette-opt', 'aria-selected': 'false',
          on: { click: () => choose(i), mousemove: () => { if (active !== i) setActive(i); } },
        }, ui.icon(r.icon || 'arrow-right', { size: 18, cls: 'palette-opt-icon' }),
        h('span', { class: 'palette-opt-text' }, h('span', { class: 'palette-opt-title' }, r.title), r.sub ? h('span', { class: 'palette-opt-sub' }, r.sub) : null)));
      });
      empty.hidden = results.length > 0;
      setActive(0);
    }

    async function run() {
      const q = input.value.trim();
      const my = ++token;
      const ordered = [...providers.values()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
      const settled = await Promise.allSettled(ordered.map((p) => Promise.resolve(p.search(q))));
      if (my !== token || !dlg) return;
      results = settled.flatMap((s) => (s.status === 'fulfilled' && Array.isArray(s.value) ? s.value : []))
        .map((r, i) => ({ r, i }))
        .sort((a, b) => (b.r.score ?? 0) - (a.r.score ?? 0) || a.i - b.i)
        .map((x) => x.r)
        .slice(0, MAX);
      paint();
    }

    const runSoon = debounce(run, 90);
    input.addEventListener('input', runSoon);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive(active + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(active - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        choose(active);
      } else if (e.key === 'Escape') {
        // A search input clears itself on the first Esc; a single Esc closes the palette instead.
        e.preventDefault();
        e.stopPropagation();
        close();
        if (opener && document.contains(opener)) opener.focus();
      }
    });
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
      if (opener && document.contains(opener)) opener.focus();
    });
    dlg.addEventListener('click', (e) => {
      if (e.target !== dlg) return;
      close();
      if (opener && document.contains(opener)) opener.focus();
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    input.focus();
    run();
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dlg) close();
      else open();
    }
  });

  return { provider, open, close, isOpen: () => !!dlg, matches, rank };
});
