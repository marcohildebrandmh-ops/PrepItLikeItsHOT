P.define('inventory', (use) => {
  const t = (k, p) => use('i18n').t(k, p);
  const util = () => use('util');
  const store = () => use('store');

  // Category ids are a fixed contract: other modules (engine, guides, home) rely on them.
  const CATEGORIES = [
    { id: 'food', icon: 'utensils', defaultUnit: 'can', field: 'kcalPerUnit' },
    { id: 'water', icon: 'droplet', defaultUnit: 'l', field: 'litersPerUnit' },
    { id: 'water_treatment', icon: 'filter', defaultUnit: 'pack', field: null },
    { id: 'batteries', icon: 'battery', defaultUnit: 'pcs', field: 'whPerUnit' },
    { id: 'light', icon: 'flashlight', defaultUnit: 'pcs', field: null },
    { id: 'power', icon: 'battery-charging', defaultUnit: 'pcs', field: 'whPerUnit' },
    { id: 'medical', icon: 'briefcase-medical', defaultUnit: 'pack', field: null },
    { id: 'hygiene', icon: 'spray-can', defaultUnit: 'pcs', field: null },
    { id: 'docs', icon: 'file-text', defaultUnit: 'pcs', field: null },
    { id: 'cash', icon: 'banknote', defaultUnit: 'pcs', field: null },
    { id: 'tools', icon: 'wrench', defaultUnit: 'pcs', field: null },
    { id: 'comms', icon: 'radio', defaultUnit: 'pcs', field: null },
    { id: 'fuel', icon: 'fuel', defaultUnit: 'l', field: null },
    { id: 'pets_baby', icon: 'paw-print', defaultUnit: 'pack', field: 'kcalPerUnit' },
    { id: 'forage', icon: 'sprout', defaultUnit: 'pcs', field: null },
    { id: 'boat', icon: 'sailboat', defaultUnit: 'pcs', field: null },
    { id: 'heating', icon: 'heater', defaultUnit: 'pcs', field: null },
  ].map((c) => ({ ...c, labelKey: `inventory.cat.${c.id}` }));

  const CAT = new Map(CATEGORIES.map((c) => [c.id, c]));
  const UNITS = ['pcs', 'l', 'ml', 'gal', 'kg', 'g', 'lb', 'oz', 'can', 'pack', 'box', 'roll', 'Wh', 'mAh'];
  const LITERS_PER_UNIT = { l: 1, ml: 0.001, gal: 3.78541 };
  // Nominal lithium-ion cell voltage used to turn mAh into Wh when no Wh figure is given.
  const NOMINAL_VOLT = 3.7;
  const LEVEL_DAYS = { critical: 0, warning: 30, watch: 90 };

  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const category = (id) => CAT.get(id) || CAT.get('tools');
  const categoryLabel = (id) => t(category(id).labelKey);
  const unitLabel = (u, count) => t(`inventory.units.${u}`, count == null ? undefined : { count });

  function items(state = store().get()) {
    return Array.isArray(state?.inventory?.items) ? state.inventory.items : [];
  }

  function litersOf(it) {
    const q = num(it.quantity) ?? 0;
    const lpu = num(it.litersPerUnit);
    if (lpu != null) return q * lpu;
    if (it.category === 'water' && LITERS_PER_UNIT[it.unit]) return q * LITERS_PER_UNIT[it.unit];
    return 0;
  }

  function kcalOf(it) {
    const k = num(it.kcalPerUnit);
    return k == null ? 0 : (num(it.quantity) ?? 0) * k;
  }

  function whOf(it) {
    const q = num(it.quantity) ?? 0;
    const w = num(it.whPerUnit);
    if (w != null) return q * w;
    if (it.unit === 'Wh') return q;
    if (it.unit === 'mAh' && (it.category === 'power' || it.category === 'batteries')) return (q * NOMINAL_VOLT) / 1000;
    return 0;
  }

  function levelFor(days) {
    if (days == null) return null;
    if (days < 0) return 'critical';
    if (days <= LEVEL_DAYS.warning) return 'warning';
    if (days <= LEVEL_DAYS.watch) return 'watch';
    return 'ok';
  }

  function expiryInfo(it) {
    if (!it.expiry) return null;
    const days = util().daysUntil(it.expiry);
    if (days == null) return null;
    return { days, level: levelFor(days) };
  }

  function totals(state = store().get()) {
    const byCategory = {};
    for (const c of CATEGORIES) byCategory[c.id] = { count: 0, quantity: 0, kcal: 0, liters: 0, wh: 0 };
    const out = { items: 0, kcal: 0, liters: 0, wh: 0, expired: 0, expiringSoon: 0, byCategory };
    for (const it of items(state)) {
      const bucket = byCategory[it.category] || byCategory.tools;
      const kcal = kcalOf(it);
      const liters = litersOf(it);
      const wh = whOf(it);
      bucket.count += 1;
      bucket.quantity += num(it.quantity) ?? 0;
      bucket.kcal += kcal;
      bucket.liters += liters;
      bucket.wh += wh;
      out.items += 1;
      out.kcal += kcal;
      out.liters += liters;
      out.wh += wh;
      const exp = expiryInfo(it);
      if (exp?.level === 'critical') out.expired += 1;
      else if (exp?.level === 'warning') out.expiringSoon += 1;
    }
    return out;
  }

  function expiring(state = store().get(), days = 30) {
    return items(state)
      .map((it) => ({ item: it, ...(expiryInfo(it) || {}) }))
      .filter((x) => x.days != null && x.days <= days)
      .sort((a, b) => a.days - b.days || String(a.item.name).localeCompare(String(b.item.name)));
  }

  function locations(state = store().get()) {
    const set = new Set();
    for (const it of items(state)) if (it.location && it.location.trim()) set.add(it.location.trim());
    return [...set].sort((a, b) => a.localeCompare(b, use('i18n').locale()));
  }

  function clean(input, prev = {}) {
    const now = new Date().toISOString();
    const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
    const positive = (v) => {
      const n = num(v);
      return n == null || n < 0 ? null : n;
    };
    const cat = CAT.has(input.category) ? input.category : prev.category || 'food';
    const unit = UNITS.includes(input.unit) ? input.unit : category(cat).defaultUnit;
    return {
      id: prev.id || input.id || util().uid('inv-'),
      name: str(input.name, 120) || prev.name || t('inventory.form.unnamed'),
      category: cat,
      quantity: positive(input.quantity) ?? 0,
      unit,
      kcalPerUnit: positive(input.kcalPerUnit),
      litersPerUnit: positive(input.litersPerUnit),
      whPerUnit: positive(input.whPerUnit),
      expiry: typeof input.expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.expiry) ? input.expiry : null,
      location: str(input.location, 80),
      barcode: str(input.barcode, 48) || null,
      notes: String(input.notes ?? '').trim().slice(0, 2000),
      addedAt: prev.addedAt || now,
      updatedAt: now,
    };
  }

  function add(input) {
    const item = clean(input);
    store().update((s) => {
      s.inventory.items.push(item);
    });
    return item;
  }

  function update(id, patch) {
    let out = null;
    store().update((s) => {
      const i = s.inventory.items.findIndex((x) => x.id === id);
      if (i < 0) return;
      out = clean({ ...s.inventory.items[i], ...patch }, s.inventory.items[i]);
      s.inventory.items[i] = out;
    });
    return out;
  }

  function remove(id) {
    store().update((s) => {
      s.inventory.items = s.inventory.items.filter((x) => x.id !== id);
    });
  }

  function adjust(id, delta) {
    const it = items().find((x) => x.id === id);
    if (!it) return null;
    const step = Number(delta) || 0;
    const next = Math.max(0, util().round((num(it.quantity) ?? 0) + step, 3));
    return update(id, { quantity: next });
  }

  function get(id) {
    return items().find((x) => x.id === id) || null;
  }

  function fmtQty(it) {
    const q = num(it.quantity) ?? 0;
    return `${util().fmtNumber(q, { maximumFractionDigits: 2 })} ${unitLabel(it.unit, q)}`;
  }

  function openAdd(prefill = {}, opts = {}) {
    return use('inventory.form').open({ prefill, ...opts });
  }

  function openEdit(id) {
    return use('inventory.form').open({ id });
  }

  function openScan() {
    const router = use('router');
    router.go(router.href('inventory', 'scan'));
  }

  return {
    categories: CATEGORIES,
    units: UNITS,
    category,
    categoryLabel,
    unitLabel,
    items,
    totals,
    expiring,
    expiryInfo,
    levelFor,
    locations,
    kcalOf,
    litersOf,
    whOf,
    add,
    update,
    remove,
    adjust,
    get,
    fmtQty,
    openAdd,
    openEdit,
    openScan,
    LEVEL_DAYS,
  };
});
