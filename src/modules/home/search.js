/*
  Quick-jump entries for the command palette: common tasks that live one level deeper
  than a tab (actions, accordions, settings). Keywords are translated, so search works
  in every UI language.
*/
P.define('boot:home', (use) => ({
  order: 40,
  run() {
    if (!P.has('search')) return;
    const search = use('search');
    const t = (k, p) => use('i18n').t(k, p);
    const model = use('home');

    const ENTRIES = [
      { id: 'add', icon: 'plus', go: () => model.openAdd() },
      { id: 'scan', icon: 'scan-barcode', go: () => model.openScan() },
      { id: 'expiry', icon: 'calendar-clock', go: '#/inventory/expiry' },
      { id: 'backup', icon: 'download', go: () => model.backup() },
      { id: 'restore', icon: 'upload', go: '#/settings/data' },
      { id: 'emergency', icon: 'phone', go: () => use('shell').openEmergency() },
      { id: 'language', icon: 'languages', go: '#/settings/general' },
      { id: 'country', icon: 'flag', go: '#/settings/general' },
      { id: 'location', icon: 'map-pin', go: () => model.setLocation() },
      { id: 'military', icon: 'flag', go: '#/map/layers/military' },
      { id: 'hospital', icon: 'hospital', go: '#/map/layers/infra' },
      { id: 'space', icon: 'orbit', go: '#/news/space' },
      { id: 'printCard', icon: 'printer', go: '#/guides/printables' },
      { id: 'proxy', icon: 'key-round', go: '#/settings/keys' },
      { id: 'household', icon: 'users', go: '#/plan/household' },
      { id: 'disclaimer', icon: 'info', go: '#/settings/about' },
      { id: 'restart', icon: 'refresh-cw', go: () => P.has('onboarding') && P.use('onboarding').start() },
    ];

    search.provider({
      id: 'home-tasks',
      order: 20,
      search(q) {
        if (!q || !q.trim()) return [];
        const out = [];
        for (const e of ENTRIES) {
          if (e.id === 'restart' && !P.has('onboarding')) continue;
          const title = t(`home.search.${e.id}.title`);
          const keywords = t(`home.search.${e.id}.keywords`);
          if (!search.matches(q, title, keywords)) continue;
          out.push({ title, sub: t('home.search.sub'), icon: e.icon, go: e.go, score: search.rank(q, title) });
        }
        return out;
      },
    });
  },
}));
