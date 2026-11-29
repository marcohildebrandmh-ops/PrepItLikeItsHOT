P.define('guides:sources', (use) => {
  const { h, fmtDate } = use('util');
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const data = use('data');
  const t = (k, p) => i18n.t(k, p);
  const lib = () => use('guides:lib');

  const loc = (obj) => (obj && typeof obj === 'object' ? obj[i18n.lang()] || obj.en || '' : String(obj || ''));
  const typeKey = (type) => (['official', 'official-partner', 'official-recommendation-ngo'].includes(type) ? type.replace(/-([a-z])/g, (m, c) => c.toUpperCase()) : 'official');

  function langName(code) {
    try {
      return new Intl.DisplayNames([i18n.lang()], { type: 'language' }).of(code) || code;
    } catch {
      return code;
    }
  }

  function countryBody(cc) {
    const c = lib().official().countries[cc];
    const sources = Object.entries(c.sources || {});
    return [
      c.authority?.name ? h('p', { class: 'g-authority' }, h('span', { class: 'g-authority-label' }, t('guides.sources.authority')), ' ',
        c.authority.url ? ui.externalLink(c.authority.url, c.authority.name) : c.authority.name) : null,
      c.warningChannels?.length ? h('p', { class: 'g-authority' }, h('span', { class: 'g-authority-label' }, t('guides.sources.warnings')), ' ', lib().channelList(c.warningChannels)) : null,
      h('ul', { class: 'g-source-rows' }, sources.map(([id, s]) => h('li', { class: 'g-source-row' },
        h('span', { class: 'g-source-id mono' }, id),
        h('span', { class: 'g-source-main' },
          ui.externalLink(s.url, s.title, { cls: 'tap-link g-source-title' }),
          h('span', { class: 'g-source-meta' },
            h('span', { class: ['g-type', `g-type-${s.type}`] }, t(`guides.sources.types.${typeKey(s.type)}`)),
            h('span', null, t('guides.sources.retrieved', { date: fmtDate(s.retrieved) })),
            s.lang ? h('span', null, langName(s.lang)) : null))))),
    ];
  }

  function officialBlock() {
    const own = store.get().settings?.country;
    const all = lib().official().countries || {};
    const codes = Object.keys(all).sort((a, b) => {
      if (a === own) return -1;
      if (b === own) return 1;
      if (a === 'INTL') return 1;
      if (b === 'INTL') return -1;
      return lib().countryName(a).localeCompare(lib().countryName(b), i18n.locale());
    });
    const total = codes.reduce((n, cc) => n + Object.keys(all[cc].sources || {}).length, 0);
    return ui.section({
      kicker: t('guides.sources.officialKicker'),
      title: t('guides.sources.officialTitle'),
      lede: t('guides.sources.officialLede', { count: total, countries: codes.length }),
    },
    h('div', { class: 'g-accs' }, codes.map((cc) => ui.accordion({
      id: `g-src-${cc}`,
      title: lib().countryName(cc),
      icon: cc === 'INTL' ? 'globe' : 'landmark',
      badge: cc === own ? t('guides.sources.yourCountry') : t('guides.sources.count', { count: Object.keys(all[cc].sources || {}).length }),
      open: cc === own,
      body: () => countryBody(cc),
    }))));
  }

  function communityBlock() {
    const community = data.get('community') || { lists: [] };
    return ui.section({ kicker: t('guides.sources.communityKicker'), title: t('guides.sources.communityTitle'), cls: 'g-community' },
      h('div', { class: 'g-caution', role: 'note' },
        ui.icon('triangle-alert', { size: 20, cls: 'g-caution-icon' }),
        h('div', null,
          h('p', { class: 'g-caution-title' }, t('guides.sources.communityCautionTitle')),
          h('p', null, t('guides.sources.communityCaution')))),
      h('ul', { class: 'g-community-list' }, (community.lists || []).map((l) => h('li', { class: 'g-community-item' },
        h('p', { class: 'g-community-head' },
          h('span', { class: ['g-type', `g-type-${l.type}`] }, t(`guides.sources.types.${l.type === 'ngo' ? 'ngo' : 'community'}`)),
          ui.externalLink(l.url, l.name, { cls: 'tap-link g-community-name' })),
        h('p', { class: 'g-community-adds' }, loc(l.adds)),
        h('p', { class: 'g-community-caution' }, h('span', { class: 'g-community-caution-label' }, t('guides.sources.caution')), ' ', loc(l.caution)),
        h('p', { class: 'g-source-meta' },
          h('span', null, langName(l.lang)),
          h('span', null, t('guides.sources.retrieved', { date: fmtDate(l.retrieved) })))))));
  }

  function citation(c) {
    const parts = [`${c.authors} (${c.year}).`, ` ${c.title}.`, c.venue ? ` ${c.venue}.` : ''];
    return h('li', { class: 'g-cite' },
      h('span', null, parts.join('')), ' ',
      c.url ? ui.externalLink(c.url, c.doi ? `doi:${c.doi}` : t('guides.sources.link')) : null,
      c.peerReviewed === false ? h('span', { class: 'g-cite-flag' }, t('guides.sources.notPeerReviewed')) : null);
  }

  function researchBlock() {
    const social = data.get('social') || { findings: [], caveats: [] };
    const strengthLevel = { strong: 'ok', moderate: 'watch', mixed: 'unknown', weak: 'warning' };
    return ui.section({ kicker: t('guides.sources.researchKicker'), title: t('guides.sources.researchTitle'), lede: loc(social.summary), cls: 'g-research' },
      h('ol', { class: 'g-findings' }, (social.findings || []).map((f) => h('li', { class: 'g-finding' },
        h('p', { class: 'g-finding-claim' }, loc(f.claim)),
        h('p', { class: 'g-finding-meta' },
          ui.status(strengthLevel[f.strength] || 'unknown', t(`guides.sources.strength.${f.strength}`, {})),
          h('span', { class: 'g-finding-count' }, t('guides.sources.citations', { count: (f.citations || []).length }))),
        ui.accordion({
          id: `g-cite-${f.id}`, title: t('guides.sources.showCitations'), level: 3, cls: 'g-cite-acc',
          body: () => h('ul', { class: 'g-cites' }, (f.citations || []).map(citation)),
        })))),
      social.caveats?.length ? h('div', { class: 'g-caveats' },
        h('h3', { class: 'g-sub-title' }, t('guides.sources.caveats')),
        h('ul', { class: 'g-caveat-list' }, social.caveats.map((c) => h('li', null, loc(c))))) : null);
  }

  function render(panel) {
    panel.append(officialBlock(), communityBlock(), researchBlock());
    return null;
  }

  return { render };
});
