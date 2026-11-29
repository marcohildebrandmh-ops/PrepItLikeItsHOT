/*
  Section API (implemented by feature modules, discovered at boot via P.all('section:')):

  P.define('section:<id>', (use) => ({
    id: '<id>',                 // one of home, plan, inventory, map, guides, news (settings is core)
    order: 10,                  // sort order, informational only: nav order is fixed by the shell
    titleKey: 'ns.title',       // i18n key of the editorial page title (display serif h1)
    ledeKey: 'ns.lede',         // i18n key of the one or two sentence lede under the title
    tabs: [
      { id: 'overview', labelKey: 'ns.tabs.overview', icon: 'gauge',
        render(panelEl, param) { ... } }   // fill panelEl; param is the optional 3rd hash segment
    ],
  }));

  Routes are #/<section>/<tab>[/<param>]. A missing tab opens the first tab; an unknown tab is
  rewritten to the first tab. Sections with a single tab (home) hide the tablist. render() may
  return a cleanup function, which is called before the panel is rendered again or left.
*/
P.define('router', (use) => {
  const NAV = [
    { id: 'home', icon: 'house' },
    { id: 'plan', icon: 'clipboard-list' },
    { id: 'inventory', icon: 'package' },
    { id: 'map', icon: 'map' },
    { id: 'guides', icon: 'book-open' },
    { id: 'news', icon: 'newspaper' },
  ];
  const EXTRA = ['settings'];
  const sections = new Map();
  let rendered = { section: null, tab: null, param: null, page: null };
  let started = false;

  function register(api) {
    if (!api || typeof api.id !== 'string' || !Array.isArray(api.tabs)) {
      console.error('router: invalid section api', api);
      return;
    }
    sections.set(api.id, api);
  }

  function parse(hash) {
    const raw = String(hash || '').replace(/^#\/?/, '');
    const [section = '', tab = '', ...rest] = raw.split('/');
    const dec = (s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    };
    return { section: dec(section), tab: dec(tab) || null, param: rest.length ? dec(rest.join('/')) : null };
  }

  function href(section, tab, param) {
    let out = `#/${encodeURIComponent(section)}`;
    if (tab) out += `/${encodeURIComponent(tab)}`;
    if (tab && param != null && param !== '') out += `/${encodeURIComponent(param)}`;
    return out;
  }

  const known = (id) => NAV.some((n) => n.id === id) || EXTRA.includes(id) || sections.has(id);

  function withTransition(fn) {
    if (started && typeof document.startViewTransition === 'function' && use('ui').motionOK()) {
      const vt = document.startViewTransition(fn);
      vt.ready.catch(() => {});
      vt.finished.catch(() => {});
    } else {
      fn();
    }
  }

  function resolve() {
    const r = parse(location.hash);
    if (!r.section || !known(r.section)) {
      history.replaceState(null, '', href('home'));
      return parse('#/home');
    }
    const api = sections.get(r.section);
    if (api && api.tabs.length) {
      const valid = api.tabs.some((t) => t.id === r.tab);
      if (r.tab && !valid) {
        const fixed = href(r.section, api.tabs[0].id);
        history.replaceState(null, '', fixed);
        return parse(fixed);
      }
      if (!r.tab) r.tab = api.tabs[0].id;
    }
    return r;
  }

  /* A dialog that belongs to the page being left (consent, editor) must not stay open over
     another page. Cancelling resolves it the same way as Esc ("not now"). */
  function closeStrayDialogs(hash) {
    for (const dlg of document.querySelectorAll('dialog.modal[open]')) {
      /* a dialog opened right after the navigation (go() then open an editor) belongs to the new page */
      if (dlg.dataset.route === hash) continue;
      dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    }
  }

  function render(force = false) {
    const rawHash = location.hash;
    const r = resolve();
    const api = sections.get(r.section) || null;
    const shell = use('shell');
    const moved = rendered.section !== r.section || rendered.tab !== r.tab || rendered.param !== r.param;
    if (started && !force && moved) closeStrayDialogs(rawHash);
    const sameSection = rendered.page && rendered.section === r.section && !force;
    if (sameSection) {
      if (rendered.tab !== r.tab || rendered.param !== r.param) rendered.page.select(r.tab, r.param);
    } else if (force) {
      /* language change or data refresh: redraw in place, keep focus and scroll position */
      rendered.page = shell.page(r.section, api, r.tab, r.param);
    } else {
      const first = !started;
      rendered.page = null;
      withTransition(() => {
        const page = shell.page(r.section, api, r.tab, r.param);
        rendered.page = page;
        if (!first) page.focus();
      });
      if (!first) window.scrollTo({ top: 0, behavior: 'instant' });
    }
    rendered = { ...rendered, section: r.section, tab: r.tab, param: r.param };
    shell.setCurrent(r.section);
    use('events').emit('route:change', current());
  }

  function go(path) {
    let target = String(path || '');
    if (!target.startsWith('#')) target = '#' + (target.startsWith('/') ? target : '/' + target);
    if (target === location.hash) render();
    else location.hash = target;
  }

  function current() {
    return { section: rendered.section, tab: rendered.tab, param: rendered.param };
  }

  function start() {
    window.addEventListener('hashchange', () => render());
    render();
    started = true;
  }

  function refresh() {
    if (started) render(true);
  }

  return {
    NAV,
    register,
    go,
    current,
    start,
    refresh,
    href,
    parse,
    section: (id) => sections.get(id) || null,
    sections: () => [...sections.values()],
  };
});
