P.define('shell', (use) => {
  const { h, clear } = use('util');
  const ui = () => use('ui');
  const i18n = () => use('i18n');
  const t = (k, p) => i18n().t(k, p);
  const RAIL_KEY = 'prepper.ui.rail';
  let refs = {};
  let currentSection = null;

  function railState() {
    try {
      return localStorage.getItem(RAIL_KEY) === 'expanded' ? 'expanded' : 'collapsed';
    } catch {
      return 'collapsed';
    }
  }

  function setRail(stateValue) {
    refs.app.dataset.rail = stateValue;
    refs.railToggle.setAttribute('aria-expanded', String(stateValue === 'expanded'));
    try {
      localStorage.setItem(RAIL_KEY, stateValue);
    } catch {
      /* the rail simply starts collapsed next time */
    }
  }

  function emergency() {
    const country = use('store').get().settings.country;
    const official = use('data').get('official');
    const nums = official?.countries?.[country]?.emergencyNumbers;
    const general = nums?.general;
    const first = Array.isArray(general) ? general[0] : general;
    return { country, general: String(first ?? '112'), nums: nums && typeof nums === 'object' ? nums : null };
  }

  function toNumbers(v) {
    if (v == null) return [];
    if (Array.isArray(v)) return v.flatMap(toNumbers);
    if (typeof v === 'object') return toNumbers(v.number ?? v.phone ?? null);
    return [String(v)];
  }

  const telHref = (n) => `tel:${String(n).replace(/[^\d+*#]/g, '')}`;

  function openEmergency() {
    const { country, general, nums } = emergency();
    const rows = [];
    const entries = nums ? Object.entries(nums) : [['general', general]];
    for (const [kind, val] of entries) {
      const list = toNumbers(val).filter((n) => /\d/.test(n));
      if (!list.length) continue;
      const key = `shell.emergency.kinds.${kind}`;
      const label = i18n().has(key) ? t(key) : kind;
      rows.push(h('li', { class: 'sos-row' },
        h('span', { class: 'sos-kind' }, label),
        h('span', { class: 'sos-nums' }, list.map((n) => h('a', { class: 'sos-num', href: telHref(n) }, ui().icon('phone', { size: 18 }), h('span', null, n))))));
    }
    const regionName = country ? regionLabel(country) : null;
    ui().modal({
      title: t('shell.emergency.title'),
      size: 'sm',
      lede: regionName ? t('shell.emergency.forCountry', { country: regionName }) : t('shell.emergency.noCountry'),
      body: h('div', { class: 'sos' },
        h('ul', { class: 'sos-list' }, rows),
        h('p', { class: 'hint' }, t('shell.emergency.note')),
        country ? null : h('p', null, h('a', { href: '#/settings/general', class: 'link' }, t('shell.emergency.setCountry')))),
      actions: [{ label: t('common.actions.close'), variant: 'secondary' }],
    });
  }

  function regionLabel(code) {
    try {
      return new Intl.DisplayNames([i18n().lang()], { type: 'region' }).of(code) || code;
    } catch {
      return code;
    }
  }

  function refreshEmergency() {
    if (!refs.sosNum) return;
    const { general } = emergency();
    refs.sosNum.textContent = general;
    refs.sos.setAttribute('aria-label', t('shell.header.emergencyLabel', { number: general }));
    refs.sos.title = t('shell.header.emergencyLabel', { number: general });
  }

  function refreshOnline() {
    if (refs.offline) refs.offline.hidden = navigator.onLine !== false;
  }

  function langSelect() {
    const id = 'lang-select';
    const sel = h('select', {
      id, class: 'lang-select', 'aria-label': t('shell.header.language'), title: t('shell.header.language'),
      on: { change: (e) => i18n().setLang(e.currentTarget.value) },
    }, i18n().langs.map((l) => h('option', { value: l, selected: l === i18n().lang() }, `${l.toUpperCase()} · ${t(`shell.langNames.${l}`)}`)));
    return h('div', { class: 'lang' },
      ui().icon('languages', { size: 18, cls: 'lang-icon' }),
      h('span', { class: 'lang-code', 'aria-hidden': 'true' }, i18n().lang().toUpperCase()),
      ui().icon('chevron-down', { size: 14, cls: 'lang-chevron' }),
      sel);
  }

  function navList() {
    const router = use('router');
    return h('ul', { class: 'nav-list', id: 'nav-list' }, router.NAV.map((n, i) => h('li', null,
      h('a', { class: 'nav-link', href: router.href(n.id), dataset: { section: n.id } },
        h('span', { class: 'nav-index', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
        ui().icon(n.icon, { size: 22, cls: 'nav-icon' }),
        h('span', { class: 'nav-label' }, t(`shell.nav.${n.id}`)),
        h('span', { class: 'nav-short', 'aria-hidden': 'true' }, t(`shell.navShort.${n.id}`))))));
  }

  function render() {
    const root = document.getElementById('app');
    const build = use('data').build();
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

    refs = {};
    refs.railToggle = h('button', {
      class: 'rail-toggle', type: 'button', 'aria-controls': 'nav-list', 'aria-expanded': 'false',
      'aria-label': t('shell.header.toggleNav'), title: t('shell.header.toggleNav'),
      on: { click: () => setRail(refs.app.dataset.rail === 'expanded' ? 'collapsed' : 'expanded') },
    }, ui().icon('panel-left', { size: 20 }));

    refs.sosNum = h('span', { class: 'sos-trigger-num' });
    refs.sos = h('button', { class: 'sos-trigger', type: 'button', on: { click: openEmergency } },
      ui().icon('phone', { size: 18 }), refs.sosNum);
    refs.offline = h('span', { class: 'offline-pill', hidden: true }, ui().icon('wifi-off', { size: 16 }), h('span', null, t('shell.header.offline')));

    const searchBtn = h('button', {
      class: 'search-trigger', type: 'button', 'aria-label': t('shell.header.search'), 'aria-keyshortcuts': 'Control+K Meta+K',
      on: { click: () => use('search').open() },
    }, ui().icon('search', { size: 18 }), h('span', { class: 'search-trigger-label' }, t('shell.header.searchShort')),
    h('kbd', { class: 'search-trigger-kbd' }, isMac ? '⌘ K' : 'Ctrl K'));

    refs.settings = h('a', {
      class: 'icon-link', href: '#/settings/general', 'aria-label': t('shell.header.settings'), title: t('shell.header.settings'),
    }, ui().icon('settings', { size: 20 }));

    const masthead = h('header', { class: 'masthead' },
      h('a', { class: 'brand', href: '#/home', 'aria-label': t('shell.brandLabel') },
        h('span', { class: 'brand-word' }, 'PREPPER'), h('span', { class: 'brand-dot', 'aria-hidden': 'true' })),
      h('div', { class: 'masthead-tools' }, refs.offline, searchBtn, refs.sos, langSelect(), refs.settings));

    refs.nav = h('nav', { class: 'rail', 'aria-label': t('shell.navLabel') }, refs.railToggle, navList());

    refs.main = h('main', { id: 'main', class: 'main', tabindex: '-1' });
    const footer = h('footer', { class: 'site-foot' },
      h('p', { class: 'foot-note' }, t('shell.footer.note')),
      h('ul', { class: 'foot-links' },
        h('li', null, h('a', { href: '#/settings/about' }, t('shell.footer.disclaimer'))),
        h('li', null, h('a', { href: '#/settings/about/credits' }, t('shell.footer.credits'))),
        h('li', { class: 'foot-version' }, t('shell.footer.version', { version: build.version, build: build.hash }))));

    refs.app = h('div', { class: 'app', dataset: { rail: railState() } },
      h('a', { class: 'skip-link', href: '#main', on: { click: (e) => { e.preventDefault(); refs.main.focus(); } } }, t('shell.skip')),
      masthead,
      refs.nav,
      h('div', { class: 'main-col' },
        h('div', { id: 'alert-slot', class: 'alert-slot' }),
        h('div', { id: 'ticker-slot', class: 'ticker-slot' }),
        refs.main,
        footer));

    clear(root).appendChild(refs.app);
    refs.railToggle.setAttribute('aria-expanded', String(refs.app.dataset.rail === 'expanded'));
    refreshEmergency();
    refreshOnline();
    if (currentSection) setCurrent(currentSection);
  }

  function setCurrent(sectionId) {
    currentSection = sectionId;
    if (!refs.nav) return;
    for (const a of refs.nav.querySelectorAll('.nav-link')) {
      if (a.dataset.section === sectionId) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    if (sectionId === 'settings') refs.settings.setAttribute('aria-current', 'page');
    else refs.settings.removeAttribute('aria-current');
  }

  function page(sectionId, api, tabId, param) {
    const router = use('router');
    const navIndex = router.NAV.findIndex((n) => n.id === sectionId);
    const title = api?.titleKey ? t(api.titleKey) : t(`shell.sections.${sectionId}.title`);
    const lede = api?.ledeKey ? t(api.ledeKey) : t(`shell.sections.${sectionId}.lede`);
    const kickerLabel = navIndex >= 0 ? t(`shell.nav.${sectionId}`) : t('shell.header.settings');
    const heading = h('h1', { class: 'page-title', tabindex: '-1' }, title);
    const head = h('header', { class: 'page-head' },
      h('p', { class: 'kicker' },
        navIndex >= 0 ? h('span', { class: 'kicker-num' }, `${String(navIndex + 1).padStart(2, '0')} / ${String(router.NAV.length).padStart(2, '0')}`) : null,
        h('span', { class: 'kicker-label' }, kickerLabel)),
      heading,
      lede ? h('p', { class: 'lede' }, lede) : null);
    const article = h('article', { class: 'page', dataset: { section: sectionId } }, head);
    document.title = `${title} · PREPPER`;

    let tabsCtl = null;
    let panel;
    let cleanup = null;
    const tabs = api?.tabs || [];

    function renderPanel(id, prm) {
      if (typeof cleanup === 'function') {
        try {
          cleanup();
        } catch (err) {
          console.error('shell: tab cleanup failed', err);
        }
      }
      cleanup = null;
      clear(panel);
      const tab = tabs.find((x) => x.id === id);
      if (!tab) return;
      panel.dataset.tab = tab.id;
      try {
        cleanup = tab.render(panel, prm ?? null);
      } catch (err) {
        console.error(`shell: rendering ${sectionId}/${id} failed`, err);
        clear(panel).appendChild(ui().empty({ icon: 'triangle-alert', title: t('shell.renderError.title'), text: t('shell.renderError.text') }));
      }
    }

    if (!api || !tabs.length) {
      panel = h('div', { class: 'panel' });
      panel.appendChild(ui().empty({
        icon: navIndex >= 0 ? router.NAV[navIndex].icon : 'settings',
        title: t('shell.missing.title'),
        text: t('shell.missing.text', { section: kickerLabel }),
      }));
      article.appendChild(panel);
    } else if (tabs.length === 1) {
      panel = h('div', { class: 'panel panel-single' });
      article.appendChild(panel);
    } else {
      tabsCtl = ui().tabs(article, tabs.map((x) => ({ id: x.id, label: t(x.labelKey), icon: x.icon })), tabId, (id) => router.go(router.href(sectionId, id)));
      panel = tabsCtl.panel;
      panel.classList.add('panel');
    }

    clear(refs.main).appendChild(article);
    if (api && tabs.length) renderPanel(tabId, param);

    return {
      select(id, prm) {
        if (tabsCtl) tabsCtl.select(id);
        renderPanel(id, prm);
      },
      focus() {
        heading.focus({ preventScroll: true });
      },
    };
  }

  return { render, page, setCurrent, refreshEmergency, refreshOnline, openEmergency, emergency };
});
