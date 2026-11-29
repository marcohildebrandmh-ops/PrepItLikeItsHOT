P.define('section:inventory', (use) => {
  const views = () => use('inventory.views');
  return {
    id: 'inventory',
    order: 30,
    titleKey: 'inventory.title',
    ledeKey: 'inventory.lede',
    tabs: [
      { id: 'overview', labelKey: 'inventory.tabs.overview', icon: 'layout-list', render: (el) => views().renderOverview(el) },
      { id: 'items', labelKey: 'inventory.tabs.items', icon: 'package', render: (el, param) => views().renderItems(el, param) },
      { id: 'scan', labelKey: 'inventory.tabs.scan', icon: 'scan-barcode', render: (el) => use('inventory.scan').render(el) },
      { id: 'heating', labelKey: 'inventory.tabs.heating', icon: 'heater', render: (el) => use('heating').render(el) },
      { id: 'expiry', labelKey: 'inventory.tabs.expiry', icon: 'calendar-clock', render: (el) => views().renderExpiry(el) },
    ],
  };
});

P.define('boot:inventory', (use) => ({
  order: 40,
  run() {
    const search = use('search');
    const t = (k, p) => use('i18n').t(k, p);
    search.provider({
      id: 'inventory-items',
      order: 30,
      search(q) {
        const query = String(q || '').trim();
        if (!query) return [];
        const inv = use('inventory');
        const router = use('router');
        return inv.items()
          .filter((it) => search.matches(query, it.name, it.location, it.notes, it.barcode, inv.categoryLabel(it.category)))
          .slice(0, 12)
          .map((it) => ({
            title: it.name,
            sub: [t('inventory.search.sub'), inv.categoryLabel(it.category), inv.fmtQty(it), it.location].filter(Boolean).join(' · '),
            icon: inv.category(it.category).icon,
            score: search.rank(query, it.name),
            go: () => {
              router.go(router.href('inventory', 'items'));
              inv.openEdit(it.id);
            },
          }));
      },
    });
  },
}));
