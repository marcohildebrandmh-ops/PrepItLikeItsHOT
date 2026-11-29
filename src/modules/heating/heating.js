P.define('heating', (use) => {
  const t = (k, p) => use('i18n').t(k, p);
  const MAX_DAYS = 730;

  const SOURCES = {
    hsy: { title: 'HSY: Acquiring firewood (energy content at 20 % moisture)', url: 'https://hsy.fi/en/burn-wood-cleanly/acquiring-firewood' },
    sintef: { title: 'SINTEF: Everything you need to know about wood logs', url: 'https://blog.sintef.com/energy/everything-you-need-to-know-about-wood-logs-and-wood-briquettes/' },
    epa: { title: 'US EPA Burn Wise: Choosing the right fireplace', url: 'https://www.epa.gov/burnwise/choosing-right-fireplace' },
    greet: { title: 'Biomass Energy Data Book, App. A: heating values (GREET, Argonne)', url: 'https://courses.grainger.illinois.edu/npre470/sp2018/web/Lower_and_Higher_Heating_Values_of_Gas_Liquid_and_Solid_Fuels.pdf' },
  };

  // heat/cook: efficiency rate id used when the appliance serves that purpose.
  const APPLIANCES = [
    { id: 'wood_stove', icon: 'flame', fuel: 'wood', heat: 'eff_wood_stove', cook: 'cook_wood_stove', combustion: true, chimney: true },
    { id: 'fireplace', icon: 'flame-kindling', fuel: 'wood', heat: 'eff_fireplace', combustion: true, chimney: true },
    { id: 'tiled_stove', icon: 'heater', fuel: 'wood', heat: 'eff_tiled_stove', combustion: true, chimney: true },
    { id: 'pellet_stove', icon: 'heater', fuel: 'pellets', heat: 'eff_pellet_stove', combustion: true, chimney: true, needsPower: true },
    { id: 'gas_heater_indoor_rated', icon: 'heater', fuel: 'gas', heat: 'eff_gas_heater', combustion: true, ventilate: true },
    { id: 'kerosene_heater', icon: 'heater', fuel: 'kerosene', heat: 'eff_kerosene_heater', combustion: true, ventilate: true },
    { id: 'gas_camping_stove', icon: 'cooking-pot', fuel: 'gas', cook: 'cook_gas_stove', combustion: true, outdoorOnly: true },
    { id: 'butane_cartridge_stove', icon: 'cooking-pot', fuel: 'gas', cook: 'cook_gas_stove', combustion: true, outdoorOnly: true },
    { id: 'alcohol_stove', icon: 'cooking-pot', fuel: 'alcohol', cook: 'cook_alcohol_stove', combustion: true, ventilate: true },
    { id: 'rocket_stove', icon: 'flame-kindling', fuel: 'wood', cook: 'cook_rocket_stove', combustion: true, outdoorOnly: true },
    { id: 'fire_pit', icon: 'tent', fuel: 'wood', cook: 'cook_fire_pit', combustion: true, outdoorOnly: true },
    { id: 'charcoal_grill', icon: 'utensils', fuel: 'charcoal', cook: 'cook_charcoal_grill', combustion: true, outdoorOnly: true },
    { id: 'solar_cooker', icon: 'sun', fuel: null, solar: true },
    { id: 'generator', icon: 'zap', fuel: null, combustion: true, outdoorOnly: true, generator: true },
    { id: 'none', icon: 'x', fuel: null },
  ];
  const APP = new Map(APPLIANCES.map((a) => [a.id, a]));

  // Stock units; lb and gal are the imperial display units for kg and l (converted on read).
  const FUELS = [
    { id: 'wood', units: ['kg', 'lb', 'm3'], kwh: 'kwh_wood' },
    { id: 'pellets', units: ['kg', 'lb', 'm3'], kwh: 'kwh_pellets' },
    { id: 'charcoal', units: ['kg', 'lb'], kwh: 'kwh_charcoal' },
    { id: 'gas', units: ['cartridge', 'bottle', 'kg', 'lb', 'l', 'gal'], kwh: 'kwh_gas' },
    { id: 'kerosene', units: ['l', 'gal', 'kg', 'lb'], kwh: 'kwh_kerosene' },
    { id: 'alcohol', units: ['l', 'gal', 'kg', 'lb'], kwh: 'kwh_alcohol' },
    { id: 'other', units: ['kg', 'lb', 'l', 'gal', 'cartridge', 'bottle', 'm3'], kwh: null },
  ];
  const KG_PER_LB = 0.45359237;
  const L_PER_GAL = 3.785411784;
  const METRIC_ONLY = ['kg', 'l'];
  const IMPERIAL_ONLY = ['lb', 'gal'];
  const FUEL = new Map(FUELS.map((f) => [f.id, f]));

  // Every number used by the model. Ranges feed the low/high estimate; group drives the editor.
  const RATES = {
    heat_demand: { value: 15, min: 8, max: 30, step: 1, unit: 'kWh', group: 'demand' },
    // Cooking assumptions are rules of thumb without a single citable source (shown as such in the UI).
    cook_demand: { value: 0.3, min: 0.2, max: 0.6, step: 0.05, unit: 'kWh', group: 'demand' },
    eff_wood_stove: { value: 0.65, min: 0.5, max: 0.8, step: 0.05, unit: '%', group: 'heat', source: 'sintef' },
    eff_fireplace: { value: 0.1, min: 0.05, max: 0.2, step: 0.05, unit: '%', group: 'heat', source: 'epa' },
    eff_tiled_stove: { value: 0.8, min: 0.7, max: 0.9, step: 0.05, unit: '%', group: 'heat', source: 'sintef' },
    eff_pellet_stove: { value: 0.8, min: 0.7, max: 0.9, step: 0.05, unit: '%', group: 'heat' },
    eff_gas_heater: { value: 0.9, min: 0.85, max: 0.95, step: 0.05, unit: '%', group: 'heat' },
    eff_kerosene_heater: { value: 0.9, min: 0.85, max: 0.95, step: 0.05, unit: '%', group: 'heat' },
    cook_wood_stove: { value: 0.15, min: 0.1, max: 0.3, step: 0.05, unit: '%', group: 'cook' },
    cook_gas_stove: { value: 0.4, min: 0.25, max: 0.55, step: 0.05, unit: '%', group: 'cook' },
    cook_alcohol_stove: { value: 0.3, min: 0.2, max: 0.4, step: 0.05, unit: '%', group: 'cook' },
    cook_rocket_stove: { value: 0.25, min: 0.15, max: 0.35, step: 0.05, unit: '%', group: 'cook' },
    cook_fire_pit: { value: 0.1, min: 0.05, max: 0.15, step: 0.05, unit: '%', group: 'cook' },
    cook_charcoal_grill: { value: 0.15, min: 0.1, max: 0.25, step: 0.05, unit: '%', group: 'cook' },
    kwh_wood: { value: 4.1, min: 3.5, max: 4.5, step: 0.1, unit: 'kWh/kg', group: 'fuel', source: 'hsy' },
    kg_per_m3_wood: { value: 370, min: 320, max: 410, step: 10, unit: 'kg/m3', group: 'fuel', source: 'hsy' },
    kwh_pellets: { value: 4.7, min: 4.6, max: 5.0, step: 0.1, unit: 'kWh/kg', group: 'fuel' },
    kg_per_m3_pellets: { value: 650, min: 600, max: 700, step: 10, unit: 'kg/m3', group: 'fuel' },
    kwh_charcoal: { value: 8.0, min: 7.2, max: 8.6, step: 0.1, unit: 'kWh/kg', group: 'fuel' },
    kwh_gas: { value: 12.8, min: 12.4, max: 13.0, step: 0.1, unit: 'kWh/kg', group: 'fuel', source: 'greet' },
    kg_per_cartridge: { value: 0.227, min: 0.1, max: 0.45, step: 0.001, unit: 'kg', group: 'fuel' },
    kg_per_bottle: { value: 11, min: 5, max: 33, step: 0.5, unit: 'kg', group: 'fuel' },
    kg_per_l_gas: { value: 0.51, min: 0.5, max: 0.58, step: 0.01, unit: 'kg/l', group: 'fuel', source: 'greet' },
    kwh_kerosene: { value: 11.9, min: 11.6, max: 12.0, step: 0.1, unit: 'kWh/kg', group: 'fuel', source: 'greet' },
    kg_per_l_kerosene: { value: 0.8, min: 0.78, max: 0.82, step: 0.01, unit: 'kg/l', group: 'fuel' },
    kwh_alcohol: { value: 7.5, min: 7.0, max: 7.5, step: 0.1, unit: 'kWh/kg', group: 'fuel', source: 'greet' },
    kg_per_l_alcohol: { value: 0.79, min: 0.78, max: 0.8, step: 0.01, unit: 'kg/l', group: 'fuel', source: 'greet' },
  };

  const PESSIMISTIC = (id, r) => (id.endsWith('_demand') ? r.max : r.min);
  const OPTIMISTIC = (id, r) => (id.endsWith('_demand') ? r.min : r.max);

  function heatingState(state) {
    const hs = state?.heating || {};
    return {
      appliances: Array.isArray(hs.appliances) ? hs.appliances.filter((a) => APP.has(a)) : [],
      fuels: Array.isArray(hs.fuels) ? hs.fuels : [],
      chimneyInspected: hs.chimneyInspected || null,
      coDetector: !!hs.coDetector,
      smokeDetector: !!hs.smokeDetector,
      extinguisher: !!hs.extinguisher,
      fireBlanket: !!hs.fireBlanket,
      heatedRooms: Math.max(0, Math.min(20, Number(hs.heatedRooms ?? 1) || 0)),
      rates: hs.rates && typeof hs.rates === 'object' ? hs.rates : {},
    };
  }

  function overrides(hs) {
    const out = {};
    for (const [id, r] of Object.entries(RATES)) {
      const v = Number(hs.rates[id]);
      if (hs.rates[id] != null && hs.rates[id] !== '' && Number.isFinite(v) && v > 0) out[id] = Math.min(Math.max(v, r.min / 4), r.max * 4);
    }
    return out;
  }

  function resolveRates(hs, pick) {
    const ov = overrides(hs);
    const out = {};
    for (const [id, r] of Object.entries(RATES)) out[id] = ov[id] ?? (pick ? pick(id, r) : r.value);
    return { rates: out, overridden: ov };
  }

  function persons(state) {
    const n = Array.isArray(state?.household?.members) ? state.household.members.length : 0;
    return { count: Math.max(1, n), assumed: n === 0 };
  }

  function fuelKg(entry, R) {
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const f = entry.type;
    if (entry.unit === 'lb') return fuelKg({ ...entry, unit: 'kg', amount: amount * KG_PER_LB }, R);
    if (entry.unit === 'gal') return fuelKg({ ...entry, unit: 'l', amount: amount * L_PER_GAL }, R);
    switch (entry.unit) {
      case 'kg': return amount;
      case 'm3':
        if (f === 'wood') return amount * R.kg_per_m3_wood;
        if (f === 'pellets') return amount * R.kg_per_m3_pellets;
        return 0;
      case 'cartridge': return f === 'gas' ? amount * R.kg_per_cartridge : 0;
      case 'bottle': return f === 'gas' ? amount * R.kg_per_bottle : 0;
      case 'l':
        if (f === 'gas') return amount * R.kg_per_l_gas;
        if (f === 'kerosene') return amount * R.kg_per_l_kerosene;
        if (f === 'alcohol') return amount * R.kg_per_l_alcohol;
        return 0;
      default: return 0;
    }
  }

  function stockKwh(hs, R) {
    const kwh = {};
    const kg = {};
    const unconvertible = [];
    for (const entry of hs.fuels) {
      const def = FUEL.get(entry.type);
      if (!def || !def.kwh) {
        if (Number(entry.amount) > 0) unconvertible.push(entry);
        continue;
      }
      const m = fuelKg(entry, R);
      if (m <= 0) {
        if (Number(entry.amount) > 0) unconvertible.push(entry);
        continue;
      }
      kg[entry.type] = (kg[entry.type] || 0) + m;
      kwh[entry.type] = (kwh[entry.type] || 0) + m * R[def.kwh];
    }
    return { kwh, kg, unconvertible };
  }

  function options(hs, R) {
    const selected = hs.appliances.filter((a) => a !== 'none').map((a) => APP.get(a));
    const heat = selected.filter((a) => a.heat).map((a) => ({ id: a.id, fuel: a.fuel, eff: R[a.heat] }))
      .sort((a, b) => b.eff - a.eff);
    const heatFuels = new Set(heat.map((x) => x.fuel));
    // Cooking prefers fuels that heating does not need, then the most efficient appliance.
    const cook = selected.filter((a) => a.cook).map((a) => ({ id: a.id, fuel: a.fuel, eff: R[a.cook] }))
      .sort((a, b) => Number(heatFuels.has(a.fuel)) - Number(heatFuels.has(b.fuel)) || b.eff - a.eff);
    return { heat, cook };
  }

  function draw(stock, opts, need) {
    let rest = need;
    for (const o of opts) {
      if (rest <= 1e-9) break;
      const avail = stock[o.fuel] || 0;
      if (avail <= 0 || o.eff <= 0) continue;
      const take = Math.min(avail, rest / o.eff);
      stock[o.fuel] = avail - take;
      rest -= take * o.eff;
    }
    return need > 0 ? Math.max(0, 1 - rest / need) : 0;
  }

  // Heating and cooking draw from one shared stock at the same time, one day at a time.
  function simulate(hs, R, people) {
    const { kwh } = stockKwh(hs, R);
    const stock = { ...kwh };
    const opts = options(hs, R);
    const heatNeed = R.heat_demand * hs.heatedRooms;
    const cookNeed = R.cook_demand * people;
    let heatDays = 0;
    let cookDays = 0;
    let heatOn = opts.heat.length > 0 && heatNeed > 0;
    let cookOn = opts.cook.length > 0 && cookNeed > 0;
    let day = 0;
    while ((heatOn || cookOn) && day < MAX_DAYS) {
      if (heatOn) {
        const met = draw(stock, opts.heat, heatNeed);
        heatDays += met;
        if (met < 1) heatOn = false;
      }
      if (cookOn) {
        const met = draw(stock, opts.cook, cookNeed);
        cookDays += met;
        if (met < 1) cookOn = false;
      }
      day += 1;
    }
    const round = (d) => Math.round(d * 10) / 10;
    return { heatDays: round(heatDays), cookDays: round(cookDays), capped: day >= MAX_DAYS, heatNeed, cookNeed, opts };
  }

  function monthsSince(iso) {
    if (!iso) return null;
    const util = use('util');
    const d = util.parseDate(iso);
    if (!d) return null;
    const now = new Date();
    return (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth()) - (now.getDate() < d.getDate() ? 1 : 0);
  }

  function applianceLabel(id) {
    return t(`heating.appliance.${id}`);
  }

  function warningsFor(hs, sim, stock) {
    const list = [];
    const add = (id, level, params = {}, sources = []) => list.push({ id, level, key: `heating.warn.${id}`, params, sources, text: t(`heating.warn.${id}`, params) });
    const sel = hs.appliances.filter((a) => a !== 'none').map((a) => APP.get(a));
    const combustion = sel.filter((a) => a.combustion);
    const indoorCombustion = combustion.filter((a) => !a.outdoorOnly);
    const outdoor = sel.filter((a) => a.outdoorOnly);

    if (combustion.length && !hs.coDetector) add('noCo', 'critical', {}, ['intl4', 'de2']);
    if (outdoor.length) add('outdoorOnly', 'critical', { list: outdoor.map((a) => applianceLabel(a.id)).join(', ') }, ['intl5', 'de2']);
    if (sel.some((a) => a.generator)) add('generator', 'warning', {}, ['us4']);
    if (sel.some((a) => a.chimney)) {
      const m = monthsSince(hs.chimneyInspected);
      if (m == null) add('chimneyUnknown', 'warning', {}, ['intl4', 'no4']);
      else if (m > 12) add('chimneyOld', 'warning', { count: m }, ['intl4', 'no4']);
    }
    if (sel.some((a) => a.ventilate)) add('ventilate', 'warning', {}, ['se4', 'no4']);
    if (indoorCombustion.length && !hs.smokeDetector) add('noSmoke', 'warning', {}, ['no4']);
    if (indoorCombustion.length && !hs.extinguisher && !hs.fireBlanket) add('noExtinguisher', 'watch', {}, ['no4']);
    if (sel.some((a) => a.needsPower)) add('pelletPower', 'watch');
    if (!sel.length) add('noAppliance', 'watch');
    const usable = new Set(sel.map((a) => a.fuel).filter(Boolean));
    for (const f of Object.keys(stock.kwh)) if (!usable.has(f) && sel.length) add('fuelNoAppliance', 'watch', { fuel: t(`heating.fuel.${f}`) });
    for (const a of sel) if (a.fuel && !(stock.kwh[a.fuel] > 0)) add('applianceNoFuel', 'watch', { appliance: applianceLabel(a.id), fuel: t(`heating.fuel.${a.fuel}`) });
    if (stock.unconvertible.length) add('unconvertible', 'unknown', { count: stock.unconvertible.length });
    if (sel.some((a) => a.solar)) add('solar', 'unknown');
    if (sim.capped) add('capped', 'unknown', { days: MAX_DAYS });
    const order = { critical: 0, warning: 1, watch: 2, unknown: 3 };
    return list.sort((a, b) => order[a.level] - order[b.level]);
  }

  function relevantRates(hs) {
    const sel = hs.appliances.filter((a) => a !== 'none').map((a) => APP.get(a));
    const ids = new Set(['heat_demand', 'cook_demand']);
    for (const a of sel) {
      if (a.heat) ids.add(a.heat);
      if (a.cook) ids.add(a.cook);
    }
    for (const f of hs.fuels) {
      const def = FUEL.get(f.type);
      if (!def?.kwh) continue;
      ids.add(def.kwh);
      if (f.unit === 'm3') ids.add(`kg_per_m3_${f.type}`);
      if (f.type === 'gas' && f.unit === 'cartridge') ids.add('kg_per_cartridge');
      if (f.type === 'gas' && f.unit === 'bottle') ids.add('kg_per_bottle');
      if ((f.unit === 'l' || f.unit === 'gal') && ['gas', 'kerosene', 'alcohol'].includes(f.type)) ids.add(`kg_per_l_${f.type}`);
    }
    return Object.keys(RATES).filter((id) => ids.has(id) && RATES[id]);
  }

  // Nothing recorded: no appliance chosen (not even "none") and no fuel stock entered.
  function recorded(hs) {
    return hs.appliances.length > 0 || hs.fuels.some((f) => Number(f?.amount) > 0);
  }

  function days(state) {
    const hs = heatingState(state);
    const people = persons(state);
    const { rates: R, overridden } = resolveRates(hs);
    const isRecorded = recorded(hs);
    const sim = simulate(hs, R, people.count);
    const lo = simulate(hs, resolveRates(hs, PESSIMISTIC).rates, people.count);
    const hi = simulate(hs, resolveRates(hs, OPTIMISTIC).rates, people.count);
    const stock = stockKwh(hs, R);
    const warnings = warningsFor(hs, sim, stock);
    const assumptions = relevantRates(hs).map((id) => {
      const r = RATES[id];
      const value = R[id];
      return {
        id,
        labelKey: `heating.rate.${id}`,
        value,
        default: r.value,
        min: r.min,
        max: r.max,
        step: r.step,
        unit: r.unit,
        overridden: id in overridden,
        source: r.source ? SOURCES[r.source] : null,
        text: t('heating.rateText', { label: t(`heating.rate.${id}`), value: fmtRate(value, r.unit), min: fmtRate(r.min, r.unit), max: fmtRate(r.max, r.unit) }),
      };
    });
    return {
      recorded: isRecorded,
      heatDays: isRecorded ? sim.heatDays : null,
      cookDays: isRecorded ? sim.cookDays : null,
      heatRange: isRecorded ? [Math.min(lo.heatDays, sim.heatDays), Math.max(hi.heatDays, sim.heatDays)] : null,
      cookRange: isRecorded ? [Math.min(lo.cookDays, sim.cookDays), Math.max(hi.cookDays, sim.cookDays)] : null,
      capped: sim.capped,
      maxDays: MAX_DAYS,
      persons: people.count,
      personsAssumed: people.assumed,
      heatedRooms: hs.heatedRooms,
      dailyHeatKwh: sim.heatNeed,
      dailyCookKwh: sim.cookNeed,
      heatOptions: sim.opts.heat,
      cookOptions: sim.opts.cook,
      stockKwh: stock.kwh,
      stockKg: stock.kg,
      assumptions,
      warnings,
    };
  }

  const imperial = () => use('store').get()?.settings?.units === 'imperial';

  // Rates with a plain mass unit (cartridge and bottle mass) follow the units setting.
  function rateDisplay(unit) {
    if (unit === 'kg' && imperial()) return { unit: 'lb', factor: 1 / KG_PER_LB };
    return { unit, factor: 1 };
  }

  function unitsFor(fuelDef, current) {
    const hide = imperial() ? METRIC_ONLY : IMPERIAL_ONLY;
    return fuelDef.units.filter((u) => u === current || !hide.includes(u));
  }

  function defaultUnit(fuelDef) {
    return unitsFor(fuelDef, null)[0];
  }

  function fmtRate(v, unit) {
    const util = use('util');
    if (unit === '%') return `${util.fmtNumber(v * 100, { maximumFractionDigits: 0 })} %`;
    if (unit === 'kg') return util.fmtMass(v);
    return `${util.fmtNumber(v, { maximumFractionDigits: 3 })} ${unit.replace('m3', 'm³')}`;
  }

  function render(el) {
    return use('heating.view').render(el);
  }

  return {
    appliances: APPLIANCES,
    fuels: FUELS,
    rates: RATES,
    sources: SOURCES,
    days,
    render,
    fmtRate,
    rateDisplay,
    unitsFor,
    defaultUnit,
    heatingState,
    MAX_DAYS,
  };
});
