P.define('heating.view', (use) => {
  const util = use('util');
  const { h, clear, fmtNumber, fmtMass, debounce, uid } = util;
  const ui = use('ui');
  const store = use('store');
  const events = use('events');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const heating = () => use('heating');

  const GROUPS = [
    { id: 'heat', items: ['wood_stove', 'fireplace', 'tiled_stove', 'pellet_stove', 'gas_heater_indoor_rated', 'kerosene_heater'] },
    { id: 'cook', items: ['gas_camping_stove', 'butane_cartridge_stove', 'alcohol_stove', 'rocket_stove', 'fire_pit', 'charcoal_grill', 'solar_cooker'] },
    { id: 'other', items: ['generator', 'none'] },
  ];
  const SAFETY_COUNT = 14;

  const fmtDays = (d) => (d >= heating().MAX_DAYS ? `${heating().MAX_DAYS}+` : fmtNumber(d, { maximumFractionDigits: d < 10 ? 1 : 0 }));

  function officialSource(id) {
    const countries = use('data').get('official')?.countries || {};
    for (const c of Object.values(countries)) {
      const s = c?.sources?.[id];
      if (s?.url) return s;
    }
    return null;
  }

  function sourceLinks(ids) {
    const links = (ids || []).map((id) => officialSource(id)).filter(Boolean);
    if (!links.length) return null;
    return h('span', { class: 'heat-src' }, t('heating.sourcePrefix'), ' ',
      links.map((s, i) => [i ? ', ' : '', ui.externalLink(s.url, s.title)]));
  }

  function update(fn) {
    store.update((s) => {
      if (!s.heating || typeof s.heating !== 'object') s.heating = {};
      fn(s.heating);
    });
  }

  function recommendedDays() {
    if (!P.has('engine')) return 10;
    try {
      return Number(P.use('engine').coverage(store.get(), {})?.recommendedDays) || 10;
    } catch {
      return 10;
    }
  }

  // One status scale everywhere: the engine's ratio thresholds.
  function daysStatus(d, rec) {
    if (d == null) return 'unknown';
    const ratio = Math.min(1, Math.max(0, d) / (rec || 10));
    if (P.has('engine')) return P.use('engine').status(ratio);
    if (ratio >= 0.9) return 'ok';
    if (ratio >= 0.6) return 'watch';
    if (ratio >= 0.3) return 'warning';
    return 'critical';
  }

  // Results

  function renderResults(slot) {
    const H = heating();
    const r = H.days(store.get());
    const rec = recommendedDays();
    const range = (a) => t('heating.range', { lo: fmtDays(a[0]), hi: fmtDays(a[1]) });
    const persons = t(r.personsAssumed ? 'heating.result.personsAssumed' : 'heating.result.persons', { count: r.persons });
    const rooms = t('heating.result.rooms', { count: r.heatedRooms });
    const fig = (icon, label, d, rng, extra) => (d == null
      ? ui.kpi({ icon, label, value: '–', sub: t('heating.result.notRecorded'), status: 'unknown' })
      : ui.kpi({ icon, label, value: `≈ ${fmtDays(d)}`, unit: t('heating.result.days', { count: Math.round(d) }), sub: `${range(rng)} · ${extra}`, status: daysStatus(d, rec) }));
    clear(slot);

    slot.append(
      h('div', { class: 'kpi-list heat-kpis' },
        fig('heater', t('heating.result.heat'), r.heatDays, r.heatRange, rooms),
        fig('cooking-pot', t('heating.result.cook'), r.cookDays, r.cookRange, persons)),
      h('p', { class: 'hint heat-estimate' }, ui.icon('info', { size: 16 }), ' ', t('heating.result.estimate', { rec })));

    if (r.warnings.length) {
      slot.appendChild(h('ul', { class: 'heat-warnings', 'aria-label': t('heating.warningsLabel') }, r.warnings.map((w) => h('li', { class: ['heat-warning', `heat-warning-${w.level}`], dataset: { warn: w.id } },
        ui.status(w.level, t(`heating.level.${w.level}`)),
        h('p', null, w.text, ' ', sourceLinks(w.sources))))));
    }

    const fuelInputs = Object.entries(r.stockKwh).map(([f, kwh]) => [t(`heating.fuel.${f}`), t('heating.how.stock', { mass: fmtMass(r.stockKg[f]), kwh: fmtNumber(kwh, { maximumFractionDigits: 0 }) })]);
    const rateOf = (id) => r.assumptions.find((a) => a.id === id);
    const fmtA = (id) => {
      const a = rateOf(id);
      return a ? H.fmtRate(a.value, a.unit) : '–';
    };
    const usedSources = (ids) => {
      const out = [];
      for (const id of ids) {
        const s = rateOf(id)?.source;
        if (s && !out.some((x) => x.url === s.url)) out.push(s);
      }
      return out;
    };
    const heatRateIds = ['heat_demand', ...r.heatOptions.map((o) => H.appliances.find((a) => a.id === o.id).heat), ...Object.keys(r.stockKwh).map((f) => H.fuels.find((x) => x.id === f).kwh)];
    const cookRateIds = ['cook_demand', ...r.cookOptions.map((o) => H.appliances.find((a) => a.id === o.id).cook), ...Object.keys(r.stockKwh).map((f) => H.fuels.find((x) => x.id === f).kwh)];

    const perPerson = r.cookOptions.map((o) => {
      const fuel = H.fuels.find((f) => f.id === o.fuel);
      const kwhPerKg = rateOf(fuel.kwh)?.value ?? H.rates[fuel.kwh].value;
      const grams = ((rateOf('cook_demand')?.value ?? H.rates.cook_demand.value) / o.eff / kwhPerKg) * 1000;
      return [t(`heating.appliance.${o.id}`), t('heating.how.perPerson', { eff: H.fmtRate(o.eff, '%'), mass: fmtMass(grams / 1000), fuel: t(`heating.fuel.${o.fuel}`) })];
    });

    slot.append(
      ui.howCalculated({
        id: 'heat-how-heat', title: t('heating.how.heatTitle'),
        formula: [t('heating.how.f1'), t('heating.how.f2', { demand: fmtA('heat_demand'), rooms: r.heatedRooms, need: fmtNumber(r.dailyHeatKwh, { maximumFractionDigits: 1 }) }), t('heating.how.f3'), t('heating.how.f4')],
        inputs: [
          ...fuelInputs,
          ...r.heatOptions.map((o) => [t(`heating.appliance.${o.id}`), t('heating.how.eff', { eff: H.fmtRate(o.eff, '%') })]),
          [t('heating.rate.heat_demand'), fmtA('heat_demand')],
          [t('heating.how.roomsLabel'), String(r.heatedRooms)],
        ],
        sources: usedSources(heatRateIds),
      }),
      ui.howCalculated({
        id: 'heat-how-cook', title: t('heating.how.cookTitle'),
        formula: [t('heating.how.c1', { demand: fmtA('cook_demand'), persons: r.persons, need: fmtNumber(r.dailyCookKwh, { maximumFractionDigits: 2 }) }), t('heating.how.c2'), t('heating.how.c3'), t('heating.how.f4')],
        inputs: [...fuelInputs, ...perPerson, [t('heating.how.personsLabel'), String(r.persons)]],
        sources: usedSources(cookRateIds),
      }));
  }

  // Appliances

  function renderAppliances() {
    const H = heating();
    const hs = H.heatingState(store.get());
    const selected = new Set(hs.appliances);
    const boxes = new Map();

    function save() {
      const list = [...boxes.entries()].filter(([, b]) => b.checked).map(([id]) => id);
      update((s) => {
        s.appliances = list;
      });
    }

    const groups = GROUPS.map((g) => h('fieldset', { class: 'heat-group' },
      h('legend', { class: 'heat-legend' }, t(`heating.group.${g.id}`)),
      h('ul', { class: 'heat-apps' }, g.items.map((id) => {
        const a = H.appliances.find((x) => x.id === id);
        const cid = `heat-app-${id}`;
        const box = h('input', {
          type: 'checkbox', class: 'check', id: cid, checked: selected.has(id), value: id,
          on: {
            change: (e) => {
              if (e.currentTarget.checked && id === 'none') for (const [k, b] of boxes) if (k !== 'none') b.checked = false;
              if (e.currentTarget.checked && id !== 'none' && boxes.get('none')) boxes.get('none').checked = false;
              save();
            },
          },
        });
        boxes.set(id, box);
        return h('li', { class: 'heat-app' },
          h('label', { for: cid, class: 'heat-app-label' },
            box,
            ui.icon(a.icon, { size: 18, cls: 'heat-app-icon' }),
            h('span', { class: 'heat-app-text' },
              h('span', { class: 'heat-app-name' }, t(`heating.appliance.${id}`)),
              a.outdoorOnly ? h('span', { class: 'heat-tag heat-tag-out' }, t('heating.tag.outdoor')) : null,
              a.needsPower ? h('span', { class: 'heat-tag' }, t('heating.tag.power')) : null,
              a.ventilate ? h('span', { class: 'heat-tag' }, t('heating.tag.ventilate')) : null)));
      }))));

    return ui.section({ title: t('heating.appliancesTitle'), lede: t('heating.appliancesLede') }, h('div', { class: 'heat-groups' }, groups));
  }

  // Fuels

  function renderFuels() {
    const H = heating();
    const list = h('ul', { class: 'heat-fuels', id: 'heat-fuels' });
    const pending = new Set();
    const placeholder = h('li', { class: 'heat-fuel-empty meta-line' }, t('heating.fuelsEmpty'));

    const patchFuel = (id, patch) => update((s) => {
      const f = (s.fuels || []).find((x) => x.id === id);
      if (f) Object.assign(f, patch);
    });

    function syncPlaceholder() {
      const has = list.querySelector('.heat-fuel');
      if (!has && !placeholder.isConnected) list.appendChild(placeholder);
      if (has && placeholder.isConnected) placeholder.remove();
    }

    function row(entry) {
      const fid = `heat-fuel-${entry.id}`;
      const def = H.fuels.find((f) => f.id === entry.type) || H.fuels[0];
      let queued = null;
      const saveSoon = debounce(() => {
        if (queued) patchFuel(entry.id, queued);
        queued = null;
      }, 250);
      const flush = () => {
        saveSoon.cancel();
        if (queued) patchFuel(entry.id, queued);
        queued = null;
      };
      const queue = (patch) => {
        queued = { ...queued, ...patch };
        saveSoon();
      };
      pending.add(flush);
      const unitSel = h('select', { class: 'select', id: `${fid}-unit` });
      const paintUnits = (fuelDef, current) => {
        clear(unitSel).append(...H.unitsFor(fuelDef, current).map((u) => h('option', { value: u, selected: u === current }, t(`heating.unit.${u}`))));
      };
      paintUnits(def, entry.unit);
      const typeSel = h('select', { class: 'select', id: `${fid}-type` },
        H.fuels.map((f) => h('option', { value: f.id, selected: f.id === entry.type }, t(`heating.fuel.${f.id}`))));
      const amount = h('input', { type: 'number', class: 'input', id: `${fid}-amount`, min: 0, step: 'any', inputmode: 'decimal', value: entry.amount || '' });
      const readAmount = () => (amount.value === '' ? 0 : Math.max(0, Number(amount.value) || 0));
      typeSel.addEventListener('change', () => {
        const nd = H.fuels.find((f) => f.id === typeSel.value);
        const unit = H.unitsFor(nd, null).includes(unitSel.value) ? unitSel.value : H.defaultUnit(nd);
        paintUnits(nd, unit);
        queued = null;
        saveSoon.cancel();
        patchFuel(entry.id, { type: nd.id, unit, amount: readAmount() });
        delBtn.setAttribute('aria-label', t('heating.fuelRemove', { fuel: t(`heating.fuel.${nd.id}`) }));
      });
      unitSel.addEventListener('change', () => {
        queued = null;
        saveSoon.cancel();
        patchFuel(entry.id, { unit: unitSel.value, amount: readAmount() });
      });
      amount.addEventListener('input', () => {
        const v = Number(amount.value);
        if (amount.value === '' || (Number.isFinite(v) && v >= 0)) {
          amount.removeAttribute('aria-invalid');
          queue({ amount: readAmount() });
        } else {
          amount.setAttribute('aria-invalid', 'true');
        }
      });
      const li = h('li', { class: 'heat-fuel', dataset: { id: entry.id } });
      const delBtn = ui.button({
        icon: 'trash-2', label: t('heating.fuelRemove', { fuel: t(`heating.fuel.${entry.type}`) }), iconOnly: true, variant: 'ghost', cls: 'heat-fuel-del',
        onClick: () => {
          queued = null;
          saveSoon.cancel();
          pending.delete(flush);
          update((s) => {
            s.fuels = (s.fuels || []).filter((x) => x.id !== entry.id);
          });
          li.remove();
          syncPlaceholder();
          addBtn.focus();
        },
      });
      li.append(
        h('div', { class: 'field' }, h('label', { class: 'label', for: `${fid}-type` }, t('heating.fuelType')), typeSel),
        h('div', { class: 'field' }, h('label', { class: 'label', for: `${fid}-amount` }, t('heating.fuelAmount')), amount),
        h('div', { class: 'field' }, h('label', { class: 'label', for: `${fid}-unit` }, t('heating.fuelUnit')), unitSel),
        delBtn);
      return li;
    }

    const addBtn = ui.button({
      icon: 'plus', label: t('heating.fuelAdd'), attrs: { id: 'heat-fuel-add' },
      onClick: () => {
        const entry = { id: uid('fuel-'), type: 'wood', amount: 0, unit: H.defaultUnit(H.fuels[0]) };
        update((s) => {
          if (!Array.isArray(s.fuels)) s.fuels = [];
          s.fuels.push(entry);
        });
        list.appendChild(row(entry));
        syncPlaceholder();
        document.getElementById(`heat-fuel-${entry.id}-type`)?.focus();
      },
    });

    list.append(...H.heatingState(store.get()).fuels.map(row));
    syncPlaceholder();
    const block = ui.section({ title: t('heating.fuelsTitle'), lede: t('heating.fuelsLede') }, list, h('div', { class: 'actions-row' }, addBtn));
    const flushAll = () => pending.forEach((f) => f());
    const offHide = events.on('store:beforehide', flushAll);
    block.cleanup = () => {
      offHide();
      flushAll();
    };
    return block;
  }

  // Safety equipment

  function renderSafetyGear() {
    const hs = heating().heatingState(store.get());
    const row = (id, label, hint, control) => h('div', { class: 'form-row' },
      h('div', { class: 'form-row-text' }, h('label', { class: 'label', for: id }, label), hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null),
      h('div', { class: 'form-row-control' }, control));
    const toggle = (key) => h('input', {
      type: 'checkbox', class: 'switch', role: 'switch', id: `heat-${key}`, checked: !!hs[key], 'aria-describedby': `heat-${key}-hint`,
      on: { change: (e) => update((s) => { s[key] = e.currentTarget.checked; }) },
    });
    const chimney = h('input', {
      type: 'date', class: 'input', id: 'heat-chimney', value: hs.chimneyInspected || '', max: util.todayISO(), 'aria-describedby': 'heat-chimney-hint',
      on: { change: (e) => update((s) => { s.chimneyInspected = e.currentTarget.value || null; }) },
    });
    const rooms = h('input', {
      type: 'number', class: 'input heat-rooms', id: 'heat-rooms', min: 0, max: 20, step: 1, inputmode: 'numeric', value: hs.heatedRooms, 'aria-describedby': 'heat-rooms-hint',
      on: {
        input: debounce((e) => {
          const v = Math.round(Number(e.target.value));
          if (Number.isFinite(v) && v >= 0 && v <= 20) update((s) => { s.heatedRooms = v; });
        }, 250),
      },
    });
    return ui.section({ title: t('heating.safetyGearTitle'), lede: t('heating.safetyGearLede') },
      h('div', { class: 'form-rows' },
        row('heat-rooms', t('heating.rooms'), t('heating.roomsHint'), rooms),
        row('heat-chimney', t('heating.chimney'), t('heating.chimneyHint'), chimney),
        row('heat-coDetector', t('heating.coDetector'), t('heating.coDetectorHint'), toggle('coDetector')),
        row('heat-smokeDetector', t('heating.smokeDetector'), t('heating.smokeDetectorHint'), toggle('smokeDetector')),
        row('heat-extinguisher', t('heating.extinguisher'), t('heating.extinguisherHint'), toggle('extinguisher')),
        row('heat-fireBlanket', t('heating.fireBlanket'), t('heating.fireBlanketHint'), toggle('fireBlanket'))));
  }

  // Assumptions editor

  function renderAssumptions(slot) {
    const H = heating();
    const r = H.days(store.get());
    clear(slot);
    const anyOverride = r.assumptions.some((a) => a.overridden);
    const rows = r.assumptions.map((a) => {
      const pct = a.unit === '%';
      const id = `heat-rate-${a.id}`;
      const disp = H.rateDisplay(a.unit);
      const toInput = (v) => (pct ? util.round(v * 100, 1) : util.round(v * disp.factor, 3));
      const input = h('input', {
        type: 'number', class: 'input heat-rate-input', id, step: pct ? 1 : a.step, min: 0, inputmode: 'decimal', value: toInput(a.value),
        'aria-describedby': `${id}-hint`,
      });
      const commit = () => {
        const v = Number(input.value);
        if (input.value === '' || !Number.isFinite(v) || v <= 0) {
          input.setAttribute('aria-invalid', 'true');
          return;
        }
        input.removeAttribute('aria-invalid');
        const stored = pct ? v / 100 : v / disp.factor;
        update((s) => {
          if (!s.rates || typeof s.rates !== 'object') s.rates = {};
          if (Math.abs(stored - a.default) < Math.max(1e-9, Math.abs(a.default) * 1e-3)) delete s.rates[a.id];
          else s.rates[a.id] = stored;
        });
      };
      input.addEventListener('change', commit);
      return h('li', { class: ['heat-rate', a.overridden && 'is-custom'] },
        h('div', { class: 'heat-rate-text' },
          h('label', { class: 'label', for: id }, t(a.labelKey)),
          h('p', { class: 'hint', id: `${id}-hint` },
            t('heating.rateRange', { min: H.fmtRate(a.min, a.unit), max: H.fmtRate(a.max, a.unit), def: H.fmtRate(a.default, a.unit) }), ' ',
            a.source ? ui.externalLink(a.source.url, t('heating.rateSource')) : h('span', { class: 'heat-nosrc' }, t('heating.rateNoSource')))),
        h('div', { class: 'heat-rate-control' }, input, h('span', { class: 'heat-rate-unit' }, pct ? '%' : disp.unit.replace('m3', 'm³')),
          a.overridden ? ui.button({ icon: 'refresh-cw', label: t('heating.rateReset', { label: t(a.labelKey) }), iconOnly: true, size: 'sm', variant: 'ghost', onClick: () => update((s) => { delete s.rates[a.id]; }) }) : null));
    });
    slot.append(
      h('p', { class: 'block-lede' }, t('heating.assumptionsLede')),
      h('ul', { class: 'heat-rates' }, rows),
      h('div', { class: 'actions-row', hidden: !anyOverride }, ui.button({ icon: 'refresh-cw', label: t('heating.ratesResetAll'), variant: 'ghost', onClick: () => update((s) => { s.rates = {}; }) })));
  }

  function renderSafetyNotes() {
    const notes = use('data').get('official')?.heatingSafety || [];
    if (!notes.length) return null;
    const translated = notes.length === SAFETY_COUNT;
    return ui.accordion({
      id: 'heat-safety-notes', title: t('heating.safetyNotesTitle'), icon: 'shield-alert', badge: String(notes.length), open: false,
      body: () => [
        h('p', { class: 'block-lede' }, t('heating.safetyNotesLede')),
        h('ol', { class: 'heat-notes' }, notes.map((n, i) => h('li', null,
          h('span', null, translated ? t(`heating.safety.p${i}`) : n.point), ' ', sourceLinks([n.source])))),
      ],
    });
  }

  function render(el) {
    const results = h('div', { class: 'heat-results', id: 'heat-results', 'aria-live': 'polite' });
    const assumptionsSlot = h('div', { class: 'heat-assumptions' });
    const fuels = renderFuels();
    el.append(
      ui.section({ title: t('heating.resultTitle'), lede: t('heating.resultLede') }, results),
      renderAppliances(),
      fuels,
      renderSafetyGear(),
      ui.section({ title: t('heating.assumptionsTitle') }, ui.accordion({
        id: 'heat-assumptions', title: t('heating.assumptionsToggle'), icon: 'sliders-horizontal', open: false,
        body: () => assumptionsSlot,
      })),
      h('section', { class: 'block heat-safety' }, renderSafetyNotes()));
    renderResults(results);
    renderAssumptions(assumptionsSlot);
    const repaint = debounce(() => {
      const active = document.activeElement;
      const inAssumptions = assumptionsSlot.contains(active);
      renderResults(results);
      if (!inAssumptions) renderAssumptions(assumptionsSlot);
    }, 60);
    const off = events.on('state:change', (keys) => {
      if (!Array.isArray(keys) || keys.includes('heating') || keys.includes('household')) repaint();
    });
    return () => {
      off();
      repaint.cancel();
      fuels.cleanup?.();
    };
  }

  return { render };
});
