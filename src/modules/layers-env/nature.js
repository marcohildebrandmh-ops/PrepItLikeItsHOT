/* Nature: recorded observations from GBIF and iNaturalist (never population estimates). */

function licenseShort(l) {
  const s = String(l || '').toLowerCase();
  if (!s) return null;
  if (s.includes('cc0') || s.includes('publicdomain/zero')) return 'CC0';
  if (s.includes('by-nc') || s.includes('by_nc')) return 'CC BY-NC';
  if (s.includes('by-sa') || s.includes('by_sa')) return 'CC BY-SA';
  if (s.includes('by')) return 'CC BY';
  return l;
}

// CC BY and similar licences require crediting the creator; CC0 does not.
function credit(t, r) {
  if (!r.license) return t('layers.nature.allRights');
  if (r.license === 'CC0' || !r.creator) return t('layers.nature.license', { license: r.license });
  return t('layers.nature.credit', { creator: r.creator, license: r.license });
}

P.define('layer:gbif', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const tpl = kit.api('gbif_occurrence')?.urlTemplate || 'https://api.gbif.org/v1/occurrence/search?decimalLatitude={minLat},{maxLat}&decimalLongitude={minLon},{maxLon}&limit=50';
  return {
    id: 'gbif', order: 90, group: 'nature', icon: 'leaf',
    labelKey: 'layers.gbif.name', noteKey: 'layers.gbif.note',
    provider: kit.provider('gbif_occurrence', { url: 'https://www.gbif.org/' }),
    sendsCoords: true, ttlMin: 1440, radiusKm: 10,
    fetch(ctx) {
      const url = kit.fill(tpl, ctx.bbox).replace(/%2C/g, ',');
      return kit.load('gbif', { url, timeout: 25000 }, (raw) => {
        if (!Array.isArray(raw.results)) throw new Error('shape');
        const items = raw.results.map((r) => ({
          key: r.key ?? r.gbifID, name: r.vernacularName || r.species || r.scientificName || '', sci: r.scientificName || '',
          date: r.eventDate ? String(r.eventDate).slice(0, 10) : null, license: licenseShort(r.license),
          creator: util.stripText(String(r.rightsHolder || r.recordedBy || ''), 80) || null, dataset: util.stripText(String(r.datasetName || ''), 100) || null,
          lat: kit.num(r.decimalLatitude), lon: kit.num(r.decimalLongitude), url: r.key ? `https://www.gbif.org/occurrence/${r.key}` : null,
        })).filter((r) => r.lat != null && (r.license === 'CC0' || r.license === 'CC BY'));
        return { items, total: kit.num(raw.count) };
      }, { ctx });
    },
    status: (d) => ({ level: 'ok', labelKey: 'layers.nature.status', params: { count: (d.items || []).length } }),
    summary: (d) => t('layers.gbif.summary', { shown: (d.items || []).length, total: util.fmtNumber(d.total ?? 0) }),
    list: (d, from) => kit.rows(d.items, from, (r) => ({ title: r.name, sub: [r.name !== r.sci ? r.sci : null, r.date, credit(t, r), r.dataset].filter(Boolean).join(' · '), icon: 'leaf', zoom: 14 })),
    render: (L, map, d) => kit.group(L, d.items, (r) => kit.point(L, r.lat, r.lon, {
      level: 'info', size: 5, cls: 'lyr-nature', title: r.name, lines: [r.sci !== r.name ? r.sci : null, r.date, credit(t, r), r.dataset],
      link: r.url ? { url: r.url, label: 'GBIF' } : null,
    })),
  };
});

P.define('layer:inat', (use) => {
  const kit = use('layerkit');
  const util = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const tpl = kit.api('inat_observations')?.urlTemplate || 'https://api.inaturalist.org/v1/observations?lat={lat}&lng={lon}&radius={radiusKm}&per_page=30&order_by=observed_on&quality_grade=research';
  return {
    id: 'inat', order: 92, group: 'nature', icon: 'bird',
    labelKey: 'layers.inat.name', noteKey: 'layers.inat.note',
    provider: kit.provider('inat_observations', { url: 'https://www.inaturalist.org/' }),
    sendsCoords: true, ttlMin: 1440, radiusKm: 10,
    fetch(ctx) {
      const url = kit.fill(tpl, { lat: ctx.lat, lon: ctx.lon, radiusKm: ctx.radiusKm });
      return kit.load('inat', { url, timeout: 25000 }, (raw) => {
        if (!Array.isArray(raw.results)) throw new Error('shape');
        return {
          items: raw.results.map((r) => {
            const [la, lo] = String(r.location || '').split(',').map(Number);
            return {
              key: r.id, name: r.taxon?.preferred_common_name || r.species_guess || r.taxon?.name || '', sci: r.taxon?.name || '',
              date: r.observed_on || null, license: licenseShort(r.license_code), creator: util.stripText(String(r.user?.login || r.user?.name || ''), 80) || null, obscured: !!(r.obscured || r.geoprivacy === 'obscured'),
              lat: Number.isFinite(la) ? la : null, lon: Number.isFinite(lo) ? lo : null, url: r.id ? `https://www.inaturalist.org/observations/${r.id}` : null,
            };
          }).filter((r) => r.lat != null),
          total: kit.num(raw.total_results),
        };
      }, { ctx });
    },
    status: (d) => ({ level: 'ok', labelKey: 'layers.nature.status', params: { count: (d.items || []).length } }),
    list: (d, from) => kit.rows(d.items, from, (r) => ({
      title: r.name, sub: [r.sci !== r.name ? r.sci : null, r.date, credit(t, r), r.obscured ? t('layers.inat.obscured') : null].filter(Boolean).join(' · '),
      icon: 'bird', zoom: 14,
    })),
    render: (L, map, d) => kit.group(L, d.items, (r) => kit.point(L, r.lat, r.lon, {
      level: 'info', size: 5, cls: 'lyr-nature', title: r.name,
      lines: [r.sci !== r.name ? r.sci : null, r.date, credit(t, r)],
      link: r.url ? { url: r.url, label: 'iNaturalist' } : null,
    })),
  };
});
