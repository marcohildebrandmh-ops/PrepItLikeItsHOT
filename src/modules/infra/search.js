P.define('boot:infra', (use) => ({
  order: 60,
  run() {
    if (!P.has('search')) return;
    const search = use('search');
    const infra = use('infra');
    const router = use('router');
    const t = (k, p) => use('i18n').t(k, p);
    const { fmtDistance, fmtAge, compassLabel } = use('util');
    // Deep links into the Layers tab: the military list has its own section with an inline load button.
    const listHref = (id) => router.href('map', 'layers', id === 'military' ? 'military' : 'infra');

    search.provider({
      id: 'infra',
      order: 40,
      search(q) {
        if (!q || q.trim().length < 2) return [];
        const out = [];
        const kinds = [...infra.KINDS.map((k) => k.id), 'military'];
        for (const id of kinds) {
          const title = t(`infra.search.titles.${id}`);
          if (!search.matches(q, title, t(`infra.search.keywords.${id}`))) continue;
          const n = infra.nearest(id);
          const icon = id === 'military' ? 'flag' : infra.kind(id).icon;
          if (n) {
            out.push({
              title: `${title}: ${n.name || t('infra.unnamed')}`,
              sub: `${fmtDistance(n.km)} ${compassLabel(n.bearingDeg)} · ${t('infra.fetchedAgo', { age: fmtAge(n.fetchedAt) })}`,
              icon,
              score: search.rank(q, title) + 0.5,
              go: () => {
                if (P.has('map')) {
                  router.go('#/map/map');
                  P.use('map').focus(n.lat, n.lon, 15);
                } else {
                  router.go(listHref(id));
                }
              },
            });
          } else {
            out.push({ title, sub: t('infra.search.notLoaded'), icon, score: search.rank(q, title), go: listHref(id) });
          }
        }
        return out;
      },
    });
  },
}));
