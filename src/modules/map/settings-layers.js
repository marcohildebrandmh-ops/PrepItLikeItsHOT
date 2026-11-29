/* Settings > Layers: custom BYO layers, Overpass mirror preference and default fetch radius. */
P.define('settings:layers', (use) => {
  const util = use('util');
  const { h, clear } = util;
  const ui = use('ui');
  const store = use('store');
  const t = (k, p) => use('i18n').t(k, p);
  const RADII = [10, 25, 50, 100, 200];

  function radiusRow(id, labelKey, hintKey, value, onChange) {
    const sel = h('select', { id, class: 'select', 'aria-describedby': `${id}-hint`, on: { change: (e) => onChange(Number(e.currentTarget.value)) } },
      RADII.map((km) => h('option', { value: String(km), selected: km === value }, util.fmtDistance(km))));
    return h('div', { class: 'form-row' },
      h('div', { class: 'form-row-text' }, h('label', { class: 'label', for: id }, t(labelKey)), h('p', { class: 'hint', id: `${id}-hint` }, t(hintKey))),
      h('div', { class: 'form-row-control' }, sel));
  }

  function customList(listEl) {
    clear(listEl);
    const items = store.get().byo?.customLayers || [];
    if (!items.length) {
      listEl.appendChild(h('p', { class: 'meta-line' }, t('map.settings.none')));
      return;
    }
    listEl.appendChild(h('ul', { class: 'cl-list' }, items.map((c) => h('li', { class: 'cl-item' },
      ui.icon('link', { size: 18, cls: 'cl-icon' }),
      h('div', { class: 'cl-text' },
        h('p', { class: 'cl-name' }, c.label || use('layer-custom').host(c.url)),
        h('p', { class: 'meta-line mono cl-url' }, `${c.kind.toUpperCase()} · ${util.stripText(c.url, 90)}${c.layers ? ` · ${c.layers}` : ''}`)),
      ui.button({
        icon: 'trash-2', label: t('map.settings.remove', { name: c.label || c.url }), variant: 'ghost', iconOnly: true, size: 'sm',
        onClick: async () => {
          const ok = await ui.confirm({ title: t('map.settings.removeTitle'), text: t('map.settings.removeText', { name: c.label || c.url }), danger: true, confirmLabel: t('common.actions.delete') });
          if (!ok) return;
          store.update((s) => {
            s.byo.customLayers = s.byo.customLayers.filter((x) => x.id !== c.id);
            if (s.layers?.enabled) delete s.layers.enabled[`custom-${c.id}`];
          });
          customList(listEl);
        },
      })))));
  }

  function addForm(listEl) {
    const draft = { kind: 'wms', url: '', layers: '', label: '', attribution: '' };
    const status = h('p', { class: 'meta-line cl-status', 'aria-live': 'polite' });
    const layersField = ui.field({ label: t('map.settings.layers'), id: 'cl-layers', hint: t('map.settings.layersHint'), onInput: (v) => { draft.layers = v; } });
    const urlHint = h('p', { class: 'hint', id: 'cl-url-hint' }, t('map.settings.urlHint.wms'));
    const urlInput = h('input', { id: 'cl-url', type: 'url', class: 'input', inputmode: 'url', autocomplete: 'off', 'aria-describedby': 'cl-url-hint', placeholder: 'https://', on: { input: (e) => { draft.url = e.currentTarget.value.trim(); } } });
    const kind = ui.field({
      label: t('map.settings.kind'), type: 'select', id: 'cl-kind', value: 'wms',
      options: [['wms', t('map.settings.kinds.wms')], ['xyz', t('map.settings.kinds.xyz')], ['geojson', t('map.settings.kinds.geojson')]],
      onInput: (v) => {
        draft.kind = v;
        layersField.hidden = v !== 'wms';
        urlHint.textContent = t(`map.settings.urlHint.${v}`);
      },
    });

    function show(res) {
      clear(status);
      const text = res.message || t(res.messageKey, res.params);
      status.append(ui.status(res.ok ? 'ok' : 'warning', res.ok ? t('map.settings.testOk') : t('map.settings.testProblem')), ' ', text);
    }

    const form = h('form', {
      class: 'cl-form', novalidate: true,
      on: {
        submit: (e) => {
          e.preventDefault();
          const errors = use('layer-custom').validate(draft);
          if (errors.length) {
            show({ ok: false, messageKey: `map.settings.invalid.${errors[0]}` });
            return;
          }
          const item = { id: util.uid('c'), label: util.stripText(draft.label, 60), kind: draft.kind, url: draft.url, layers: draft.kind === 'wms' ? draft.layers.trim() : '', attribution: util.stripText(draft.attribution, 120) };
          store.update((s) => {
            s.byo.customLayers.push(item);
          });
          ui.toast(t('map.settings.added', { name: item.label || item.url }), 'ok');
          form.reset();
          Object.assign(draft, { kind: 'wms', url: '', layers: '', label: '', attribution: '' });
          layersField.hidden = false;
          clear(status);
          customList(listEl);
        },
      },
    },
    ui.field({ label: t('map.settings.label'), id: 'cl-label', onInput: (v) => { draft.label = v; } }),
    kind,
    h('div', { class: 'field field-url' }, h('label', { class: 'label', for: 'cl-url' }, t('map.settings.url')), urlInput, urlHint),
    layersField,
    ui.field({ label: t('map.settings.attribution'), id: 'cl-attribution', hint: t('map.settings.attributionHint'), onInput: (v) => { draft.attribution = v; } }),
    h('div', { class: 'actions-row' },
      ui.button({
        icon: 'activity', label: t('map.settings.test'), variant: 'secondary', attrs: { id: 'cl-test' },
        onClick: async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          clear(status).appendChild(document.createTextNode(t('map.settings.testing')));
          const res = await use('layer-custom').test(draft);
          btn.disabled = false;
          show(res);
        },
      }),
      ui.button({ icon: 'plus', label: t('map.settings.add'), variant: 'primary', type: 'submit', attrs: { id: 'cl-add' } })),
    status);
    return form;
  }

  function render(el) {
    const s = store.get();
    const listEl = h('div', { class: 'cl-wrap' });
    customList(listEl);

    el.append(
      ui.section({ title: t('map.settings.radiusTitle'), lede: t('map.settings.radiusLede') },
        h('div', { class: 'form-rows' },
          radiusRow('set-layer-radius', 'map.settings.radius', 'map.settings.radiusHint', Number(s.layers?.radiusKm) || 50, (v) => {
            store.update((st) => {
              st.layers.radiusKm = v;
            });
            ui.toast(t('settings.saved'), 'ok', { timeout: 1800 });
          }),
          radiusRow('set-military-radius', 'map.settings.militaryRadius', 'map.settings.militaryRadiusHint', Number(s.layers?.militaryRadiusKm) || 25, (v) => {
            store.update((st) => {
              st.layers.militaryRadiusKm = v;
            });
            ui.toast(t('settings.saved'), 'ok', { timeout: 1800 });
          }))),
      ui.section({ title: t('map.settings.customTitle'), lede: t('map.settings.customLede') }, listEl, addForm(listEl),
        h('p', { class: 'hint' }, t('map.settings.proxyHint'), ' ', h('a', { href: '#/settings/keys', class: 'link' }, t('map.settings.proxyLink')))));

    if (P.has('overpass')) {
      const ov = use('overpass');
      if (typeof ov.renderSettings === 'function') {
        const box = h('div', { class: 'cl-overpass' });
        el.appendChild(ui.section({ title: t('map.settings.overpassTitle'), lede: t('map.settings.overpassLede') }, box));
        try {
          ov.renderSettings(box);
        } catch (err) {
          console.error('settings layers: overpass settings failed', err);
        }
      }
    }
    return null;
  }

  return { render };
});
