P.define('risk-view:blast', (use) => {
  const util = use('util');
  const { h, clear, fmtDistance, fmtNumber, fmtAge, compassLabel } = util;
  const ui = use('ui');
  const store = use('store');
  const t = (k, p) => use('i18n').t(k, p);
  const c = () => use('risk-common');
  const blast = () => use('blast');

  const STYLE = {
    psi1: { color: '--ink-2', dash: '10 6', weight: 2 },
    thermal3: { color: '--watch', dash: '2 5', weight: 2.5 },
    psi5: { color: '--accent', dash: '7 4', weight: 2.5 },
    psi20: { color: '--warning', dash: null, weight: 2.5 },
    fireball: { color: '--critical', dash: null, weight: 2, fill: 0.25 },
  };
  const FALLOUT_STYLE = [
    { color: '--ink', dash: '4 3' },
    { color: '--ink-2', dash: '6 4' },
    { color: '--ink-3', dash: '8 6' },
  ];
  const ORDER_OUTSIDE_IN = ['psi1', 'thermal3', 'psi5', 'psi20', 'fireball'];
  const WORLD = { center: [25, 10], zoom: 2 };

  // Remembered while the app is open so switching tabs keeps the scenario.
  const mem = { yieldKt: 15, burst: 'airburst', gz: null, wind: null };

  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'currentColor';

  function render(panel) {
    const cm = c();
    let map = null;
    let L = null;
    let group = null;
    let raf = 0;
    let disposed = false;
    let ready = false;
    const legend = h('div', { class: 'risk-legend-wrap', 'aria-live': 'polite' });
    const falloutBox = h('div', { class: 'risk-fallout' });
    const nearbyBox = h('div', { class: 'risk-nearby' });
    const mapEl = h('div', { class: 'risk-map', id: 'risk-blast-map', role: 'region', 'aria-label': t('risk.blast.mapLabel') });
    const schematic = h('div', { class: 'risk-schematic' });
    const gzLine = h('p', { class: 'meta-line risk-gz', role: 'status' });
    const howBox = h('div', { class: 'risk-blast-how' });

    const radiiNow = () => blast().radii(mem.yieldKt, { burst: mem.burst });
    const windNow = () => mem.wind || { speedKmh: blast().REFERENCE_WIND_KMH, fromDeg: 270, level: null, reference: true };

    function setYield(kt) {
      const v = Math.min(blast().MAX_KT, Math.max(blast().MIN_KT, Number(kt) || 0));
      if (!v) return;
      mem.yieldKt = v;
      update();
    }

    function yieldText(kt) {
      return kt >= 1000 ? t('risk.blast.mt', { value: fmtNumber(kt / 1000, { maximumFractionDigits: 2 }) }) : t('risk.blast.kt', { value: fmtNumber(kt, { maximumFractionDigits: 2 }) });
    }

    const customInput = h('input', {
      type: 'number', id: 'risk-yield-custom', class: 'input', min: blast().MIN_KT, max: blast().MAX_KT, step: 'any',
      value: blast().PRESETS.includes(mem.yieldKt) ? '' : mem.yieldKt, placeholder: '50', 'aria-describedby': 'risk-yield-hint',
      on: {
        change: (e) => {
          const v = Number(e.currentTarget.value);
          if (!Number.isFinite(v) || v <= 0) return;
          presetInputs.forEach((i) => { i.checked = false; });
          setYield(v);
        },
      },
    });
    const presetInputs = [];
    const presets = h('fieldset', { class: 'risk-scenarios' },
      h('legend', { class: 'label' }, t('risk.blast.yield')),
      h('div', { class: 'risk-chips' }, blast().PRESETS.map((kt) => {
        const id = `risk-yield-${kt}`;
        const input = h('input', {
          type: 'radio', name: 'risk-yield', id, value: String(kt), class: 'risk-chip-input', checked: mem.yieldKt === kt,
          on: { change: (e) => { if (e.currentTarget.checked) { customInput.value = ''; setYield(kt); } } },
        });
        presetInputs.push(input);
        return h('span', { class: 'risk-chip' }, input, h('label', { for: id, class: 'risk-chip-label' }, h('span', null, yieldText(kt))));
      }),
      h('span', { class: 'risk-custom' }, h('label', { for: 'risk-yield-custom', class: 'risk-custom-label' }, t('risk.blast.custom')), customInput, h('span', { class: 'risk-custom-unit' }, 'kt'))),
      h('p', { class: 'hint', id: 'risk-yield-hint' }, t('risk.blast.yieldHint')));

    const burstSet = h('fieldset', { class: 'risk-scenarios' },
      h('legend', { class: 'label' }, t('risk.blast.burst')),
      h('div', { class: 'risk-chips' }, ['airburst', 'surface'].map((b) => {
        const id = `risk-burst-${b}`;
        return h('span', { class: 'risk-chip' },
          h('input', {
            type: 'radio', name: 'risk-burst', id, value: b, class: 'risk-chip-input', checked: mem.burst === b,
            on: { change: (e) => { if (e.currentTarget.checked) { mem.burst = b; update(); } } },
          }),
          h('label', { for: id, class: 'risk-chip-label' }, h('span', null, t(`risk.blast.${b}`))));
      })),
      h('p', { class: 'hint' }, t('risk.blast.burstHint')));

    function legendView(r) {
      const rows = ORDER_OUTSIDE_IN.slice().reverse().map((id) => {
        const st = STYLE[id];
        const sw = h('svg', { class: 'risk-swatch', width: 36, height: 14, viewBox: '0 0 36 14', 'aria-hidden': 'true' },
          h('line', { x1: 2, y1: 7, x2: 34, y2: 7, stroke: `var(${st.color})`, 'stroke-width': 3, 'stroke-dasharray': st.dash || null, 'stroke-linecap': 'round' }));
        return h('li', { class: 'risk-legend-row', dataset: { effect: id } },
          sw,
          h('span', { class: 'risk-legend-name' }, t(`risk.blast.effects.${id}.name`)),
          h('span', { class: 'risk-legend-km num' }, fmtDistance(r[id])),
          h('span', { class: 'risk-legend-desc' }, t(`risk.blast.effects.${id}.desc`)));
      });
      return h('div', null,
        h('p', { class: 'kicker' }, t('risk.blast.legendKicker', { yield: yieldText(r.yieldKt), burst: t(`risk.blast.${r.burst}`) })),
        h('ul', { class: 'risk-legend' }, rows),
        h('p', { class: 'hint' }, t('risk.blast.legendNote')));
    }

    function falloutView() {
      clear(falloutBox);
      const head = h('h3', { class: 'block-title-sm' }, t('risk.blast.fallout.title'));
      if (mem.burst !== 'surface') {
        falloutBox.append(head, h('p', { class: 'block-lede' }, t('risk.blast.fallout.airburst')));
        return;
      }
      const w = windNow();
      const f = blast().fallout(mem.yieldKt, w.speedKmh);
      const toward = (w.fromDeg + 180) % 360;
      const windText = w.reference
        ? t('risk.blast.fallout.windReference')
        : t('risk.blast.fallout.windLive', {
          from: compassLabel(w.fromDeg), deg: Math.round(w.fromDeg), speed: fmtNumber(w.speedKmh, { maximumFractionDigits: 0 }), level: w.level, age: fmtAge(w.fetchedAt),
        });
      falloutBox.append(...[head,
        h('p', { class: 'block-lede' }, t('risk.blast.fallout.lede')),
        h('p', { class: 'risk-wind' }, ui.icon('wind', { size: 18 }),
          h('span', null, windText, ' ', h('span', { class: 'meta-line' }, t('risk.blast.fallout.drift', { to: compassLabel(toward) })))),
        f.windInRange ? null : cm.note(t('risk.blast.fallout.windOutOfRange')),
        h('div', { class: 'actions-row risk-noprint' }, ui.button({
          icon: 'wind', label: t('risk.blast.fallout.fetchWind'), attrs: { id: 'risk-wind' }, disabled: !mem.gz,
          onClick: (e) => fetchWind(e.currentTarget),
        })),
        mem.gz ? null : h('p', { class: 'hint' }, t('risk.blast.fallout.needGz')),
        h('ul', { class: 'risk-legend' }, f.contours.map((ct, i) => h('li', { class: 'risk-legend-row' },
          h('svg', { class: 'risk-swatch', width: 36, height: 14, viewBox: '0 0 36 14', 'aria-hidden': 'true' },
            h('line', { x1: 2, y1: 7, x2: 34, y2: 7, stroke: `var(${FALLOUT_STYLE[i].color})`, 'stroke-width': 2, 'stroke-dasharray': FALLOUT_STYLE[i].dash })),
          h('span', { class: 'risk-legend-name' }, t(`risk.blast.fallout.zone${i}`)),
          h('span', { class: 'risk-legend-km num' }, t('risk.blast.fallout.dims', { length: fmtDistance(ct.downwindKm), width: fmtDistance(ct.maxWidthKm) })),
          h('span', { class: 'risk-legend-desc' }, t('risk.blast.fallout.rate', { rate: ct.rate }))))),
        h('p', { class: 'hint' }, t('risk.blast.fallout.caveat')),
        map && mem.gz ? h('p', { class: 'hint' }, t('risk.blast.fallout.zoomOut')) : null].filter(Boolean));
    }

    async function fetchWind(btn) {
      if (!mem.gz) return;
      btn.disabled = true;
      try {
        const ok = await use('resilience').askConsent('openmeteo');
        if (!ok) return;
        const la = Math.round(mem.gz[0] * 100) / 100;
        const lo = Math.round(mem.gz[1] * 100) / 100;
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=wind_speed_500hPa,wind_direction_500hPa,wind_speed_850hPa,wind_direction_850hPa&forecast_days=1&timezone=GMT`;
        const r = await use('net').fetchJSON(url, { timeout: 15000 });
        const wind = r.data ? parseWind(r.data) : null;
        if (!wind) {
          ui.toast(r.error ? use('net').errorText(r.error) : t('risk.blast.fallout.windMissing'), 'warning');
          return;
        }
        mem.wind = { ...wind, fetchedAt: r.fetchedAt || new Date().toISOString() };
        update({ animate: false });
      } finally {
        if (!disposed) btn.disabled = false;
      }
    }

    function parseWind(data) {
      const hr = data?.hourly;
      if (!hr || !Array.isArray(hr.time)) return null;
      const now = new Date().toISOString().slice(0, 13);
      let idx = hr.time.findIndex((x) => String(x).slice(0, 13) === now);
      if (idx < 0) idx = Math.min(hr.time.length - 1, new Date().getUTCHours());
      for (const level of ['500', '850']) {
        const sp = hr[`wind_speed_${level}hPa`]?.[idx];
        const dir = hr[`wind_direction_${level}hPa`]?.[idx];
        if (Number.isFinite(sp) && Number.isFinite(dir)) return { speedKmh: sp, fromDeg: dir, level: `${level} hPa` };
      }
      return null;
    }

    function nearbyView() {
      clear(nearbyBox);
      nearbyBox.append(h('h3', { class: 'block-title-sm' }, t('risk.blast.nearby.title')));
      if (!P.has('infra')) {
        nearbyBox.append(h('p', { class: 'hint' }, t('risk.blast.nearby.unavailable')));
        return [];
      }
      const from = mem.gz ? { lat: mem.gz[0], lon: mem.gz[1] } : (store.get().location?.saved || null);
      const found = [];
      const infra = use('infra');
      for (const kind of ['nuclear', 'military']) {
        let item = null;
        try {
          item = from ? infra.nearest(kind, from) : infra.nearest(kind);
        } catch {
          item = null;
        }
        if (item && typeof item.then === 'function') item = null;
        found.push({ kind, item });
      }
      nearbyBox.append(
        h('p', { class: 'hint' }, mem.gz ? t('risk.blast.nearby.fromGz') : t('risk.blast.nearby.fromSaved')),
        h('ul', { class: 'risk-nearby-list' }, found.map(({ kind, item }) => h('li', null,
          ui.icon(kind === 'nuclear' ? 'radiation' : 'shield', { size: 18 }),
          h('span', { class: 'risk-legend-name' }, t(`risk.blast.nearby.${kind}`)),
          h('span', null, item
            ? t('risk.blast.nearby.item', { name: item.name || t('risk.blast.nearby.unnamed'), distance: fmtDistance(item.km), dir: Number.isFinite(item.bearingDeg) ? compassLabel(item.bearingDeg) : '' })
            : t('risk.blast.nearby.none'))))),
        cm.note(t('risk.strategic.caveat')));
      return found.filter((f) => f.item && Number.isFinite(f.item.lat) && Number.isFinite(f.item.lon));
    }

    function howView(r) {
      const ref = blast().REF_1KT[r.burst];
      clear(howBox).append(cm.how({
        id: 'risk-how-blast',
        formula: [
          t('risk.blast.how.scaling'),
          t('risk.blast.how.airburst'),
          t('risk.blast.how.surface'),
          t('risk.blast.how.thermal'),
          t('risk.blast.how.fallout'),
          t('risk.blast.how.limits'),
        ],
        inputs: r.reference.map((x) => [
          t('risk.blast.how.refRow', { effect: t(`risk.blast.effects.${x.id}.name`) }),
          `${fmtNumber(ref[x.id].km, { maximumFractionDigits: 3 })} km × W^${fmtNumber(x.exponent, { maximumFractionDigits: 3 })} · ${ref[x.id].assumption ? t('risk.blast.how.fireballAssumption') : x.note}`,
        ]),
        sources: blast().SOURCES.map((s) => ({ title: s.title, url: s.url })),
      }));
    }

    function drawSchematic(r, animate) {
      const size = 320;
      const cx = size / 2;
      const max = r.psi1 > r.thermal3 ? r.psi1 : r.thermal3;
      const scale = (size / 2 - 12) / max;
      const circles = ORDER_OUTSIDE_IN.map((id, i) => {
        const st = STYLE[id];
        return h('circle', {
          class: ['risk-ring', animate && 'risk-ring-grow'], cx, cy: cx, r: Math.max(1.5, r[id] * scale),
          stroke: `var(${st.color})`, 'stroke-width': st.weight, 'stroke-dasharray': st.dash, fill: id === 'fireball' ? `var(${st.color})` : 'none',
          'fill-opacity': id === 'fireball' ? 0.35 : null, style: { animationDelay: `${i * 90}ms` },
        });
      });
      clear(schematic).append(
        h('svg', { viewBox: `0 0 ${size} ${size}`, class: 'risk-schematic-svg', role: 'img', 'aria-label': t('risk.blast.schematicLabel', { km: fmtDistance(max) }) },
          h('line', { x1: 0, y1: cx, x2: size, y2: cx, class: 'risk-axis' }),
          h('line', { x1: cx, y1: 0, x2: cx, y2: size, class: 'risk-axis' }),
          circles,
          h('circle', { cx, cy: cx, r: 3, class: 'risk-gz-dot' })),
        h('p', { class: 'hint' }, t('risk.blast.schematicNote', { km: fmtDistance(max) })));
    }

    function animateCircles(items) {
      cancelAnimationFrame(raf);
      if (!ui.motionOK()) return;
      const start = performance.now();
      items.forEach(({ layer }) => layer.setRadius(1));
      const step = (now) => {
        if (disposed) return;
        let done = true;
        items.forEach(({ layer, target }, i) => {
          const tt = Math.min(1, Math.max(0, (now - start - i * 90) / 650));
          if (tt < 1) done = false;
          layer.setRadius(Math.max(1, target * (1 - (1 - tt) ** 3)));
        });
        if (!done) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    function drawMap(r, facilities, animate) {
      if (!map || !L) return;
      if (!group) group = L.layerGroup().addTo(map);
      group.clearLayers();
      if (!mem.gz) return;
      const items = [];
      let bounds = null;
      if (mem.burst === 'surface') {
        const w = windNow();
        const f = blast().fallout(mem.yieldKt, w.speedKmh);
        const toward = (w.fromDeg + 180) % 360;
        f.contours.slice().reverse().forEach((ct, ri) => {
          const i = f.contours.length - 1 - ri;
          L.polygon(blast().falloutPolygon(mem.gz[0], mem.gz[1], toward, ct), {
            color: cssVar(FALLOUT_STYLE[i].color), weight: 1.5, dashArray: FALLOUT_STYLE[i].dash, fillOpacity: 0.05, interactive: false, className: 'risk-fallout-shape',
          }).addTo(group);

        });
      }
      ORDER_OUTSIDE_IN.forEach((id) => {
        const st = STYLE[id];
        const target = r[id] * 1000;
        const layer = L.circle(mem.gz, {
          radius: target, color: cssVar(st.color), weight: st.weight, dashArray: st.dash, fillColor: cssVar(st.color),
          fillOpacity: st.fill ?? 0.04, interactive: false, className: `risk-ring-${id}`,
        }).addTo(group);
        items.push({ layer, target });
        if (id === 'psi1' || id === 'thermal3') {
          const b = layer.getBounds();
          bounds = bounds ? bounds.extend(b) : b;
        }
      });
      L.circleMarker(mem.gz, { radius: 5, color: cssVar('--ink'), weight: 2, fillColor: cssVar('--surface'), fillOpacity: 1, interactive: false }).addTo(group);
      for (const f of facilities) {
        L.circleMarker([f.item.lat, f.item.lon], { radius: 6, color: cssVar('--ink'), weight: 2, fillColor: cssVar('--surface-2'), fillOpacity: 1 })
          .bindTooltip(h('span', null, `${t(`risk.blast.nearby.${f.kind}`)}: ${f.item.name || ''}`)).addTo(group);
      }
      if (bounds) map.fitBounds(bounds, { padding: [24, 24], animate: false, maxZoom: 14 });
      if (animate) animateCircles(items.reverse());
    }

    function update({ animate = true } = {}) {
      if (disposed) return;
      const r = radiiNow();
      clear(legend).append(legendView(r));
      falloutView();
      const facilities = nearbyView();
      howView(r);
      gzLine.textContent = mem.gz
        ? t('risk.blast.gzSet', { coords: util.fmtCoords(mem.gz[0], mem.gz[1]) })
        : t('risk.blast.gzNone');
      if (!ready) return;
      if (map) drawMap(r, facilities, animate);
      else drawSchematic(r, animate && ui.motionOK());
      panel.dataset.rings = map ? String(mem.gz ? ORDER_OUTSIDE_IN.length : 0) : 'schematic';
    }

    function setGz(lat, lon) {
      mem.gz = [lat, ((lon + 540) % 360) - 180];
      update();
    }

    const mapTools = h('div', { class: 'actions-row risk-map-tools risk-noprint' },
      ui.button({ icon: 'crosshair', label: t('risk.blast.placeCenter'), attrs: { id: 'risk-gz-center' }, onClick: () => { if (map) { const ctr = map.getCenter(); setGz(ctr.lat, ctr.lng); } } }),
      ui.button({ icon: 'x', label: t('risk.blast.clear'), variant: 'ghost', onClick: () => { mem.gz = null; update(); } }));

    const guide = h('div', { class: 'risk-guide' },
      ui.icon('house', { size: 22 }),
      h('div', null,
        h('p', { class: 'risk-guide-title' }, t('risk.blast.guide.title')),
        h('p', null, t('risk.blast.guide.text')),
        h('a', { href: '#/guides/scenarios/nuclear_detonation', class: 'link tap-link' }, t('risk.blast.guide.link'))));

    const mapHint = h('p', { class: 'risk-map-hint' }, ui.icon('mouse-pointer-click', { size: 18 }), h('span', null, t('risk.blast.mapHint')));

    panel.append(ui.section({ kicker: t('risk.blast.kicker'), title: t('risk.blast.title'), lede: t('risk.blast.lede'), cls: 'risk-blast' },
      cm.note(t('risk.notPrediction'), { strong: true }),
      guide,
      h('div', { class: 'risk-blast-controls risk-noprint' }, presets, burstSet),
      mapHint,
      mapEl,
      mapTools,
      gzLine,
      legend,
      falloutBox,
      nearbyBox,
      howBox));

    (async () => {
      let created = null;
      // Only reuse a tile consent given on the Map tab; asking here would leave a dialog open after leaving the tab.
      if (P.has('map') && use('map').hasTileConsent?.() !== false) {
        const saved = store.get().location?.saved;
        const view = mem.gz ? { center: mem.gz, zoom: 9 } : saved ? { center: [saved.lat, saved.lon], zoom: 9 } : WORLD;
        try {
          created = await use('map').createMap(mapEl, view);
        } catch {
          created = null;
        }
      }
      if (disposed) {
        if (created) created.remove();
        return;
      }
      if (created && window.L) {
        map = created;
        L = window.L;
        map.on('click', (e) => setGz(e.latlng.lat, e.latlng.lng));
      } else {
        mapEl.replaceWith(schematic);
        mapHint.replaceWith(cm.note(t('risk.blast.noMap'), { icon: 'map' }));
        mapTools.remove();
        gzLine.remove();
      }
      ready = true;
      update();
    })();
    update();
    /* ring colours come from theme tokens, so a design switch redraws them */
    const offTheme = use('events').on('theme:change', () => update({ animate: false }));

    return () => {
      disposed = true;
      offTheme();
      cancelAnimationFrame(raf);
      if (map) {
        try {
          map.remove();
        } catch {
          /* the map may already be gone with its panel */
        }
      }
    };
  }

  return { render };
});
