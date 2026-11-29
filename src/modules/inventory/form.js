P.define('inventory.form', (use) => {
  const { h, uid } = use('util');
  const ui = use('ui');
  const t = (k, p) => use('i18n').t(k, p);
  const inv = () => use('inventory');

  const NUM_FIELDS = {
    kcalPerUnit: { max: 100000, step: 'any', unitKey: 'inventory.form.kcalUnit' },
    litersPerUnit: { max: 10000, step: 'any', unitKey: 'inventory.form.litersUnit' },
    whPerUnit: { max: 1000000, step: 'any', unitKey: 'inventory.form.whUnit' },
  };

  function fieldWrap(id, label, control, { hint, required, cls, suffix } = {}) {
    const err = h('p', { class: 'field-error', id: `${id}-err`, hidden: true });
    const hintEl = hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null;
    control.setAttribute('aria-describedby', [hintEl ? `${id}-hint` : null, `${id}-err`].filter(Boolean).join(' '));
    const body = suffix ? h('div', { class: 'inv-input-suffix' }, control, h('span', { class: 'inv-suffix', 'aria-hidden': 'true' }, suffix)) : control;
    const wrap = h('div', { class: ['field', cls] },
      h('label', { class: 'label', for: id }, label, required ? h('span', { class: 'inv-req' }, ` (${t('inventory.form.required')})`) : null),
      body, hintEl, err);
    wrap.setError = (msg) => {
      err.textContent = msg || '';
      err.hidden = !msg;
      if (msg) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    };
    wrap.control = control;
    return wrap;
  }

  function input(id, type, value, attrs = {}) {
    return h('input', { id, name: id, type, class: 'input', value: value ?? '', ...attrs });
  }

  function open({ id, prefill = {}, derivation = null, source = null, focus = null, onSaved } = {}) {
    const api = inv();
    const existing = id ? api.get(id) : null;
    if (id && !existing) {
      ui.toast(t('inventory.form.missing'), 'warning');
      return null;
    }
    const base = existing || {};
    const startCat = api.categories.some((c) => c.id === prefill.category) ? prefill.category : base.category || 'food';
    const model = {
      name: prefill.name ?? base.name ?? '',
      category: startCat,
      quantity: prefill.quantity ?? base.quantity ?? 1,
      unit: prefill.unit ?? base.unit ?? api.category(startCat).defaultUnit,
      kcalPerUnit: prefill.kcalPerUnit ?? base.kcalPerUnit ?? null,
      litersPerUnit: prefill.litersPerUnit ?? base.litersPerUnit ?? null,
      whPerUnit: prefill.whPerUnit ?? base.whPerUnit ?? null,
      expiry: prefill.expiry !== undefined ? prefill.expiry : base.expiry ?? null,
      location: prefill.location ?? base.location ?? '',
      barcode: prefill.barcode ?? base.barcode ?? '',
      notes: prefill.notes ?? base.notes ?? '',
    };
    const fid = uid('invf-');
    const ids = (k) => `${fid}-${k}`;

    const nameField = fieldWrap(ids('name'), t('inventory.form.name'), input(ids('name'), 'text', model.name, { maxlength: 120, autocomplete: 'off', required: true }), { required: true, cls: 'inv-span-2' });
    const catSelect = h('select', { id: ids('category'), name: ids('category'), class: 'select' },
      api.categories.map((c) => h('option', { value: c.id, selected: c.id === model.category }, t(c.labelKey))));
    const catField = fieldWrap(ids('category'), t('inventory.form.category'), catSelect);
    const locList = h('datalist', { id: ids('loclist') }, api.locations().map((l) => h('option', { value: l })));
    const locField = fieldWrap(ids('location'), t('inventory.form.location'), input(ids('location'), 'text', model.location, { maxlength: 80, list: ids('loclist'), autocomplete: 'off', placeholder: t('inventory.form.locationPlaceholder') }));
    const qtyField = fieldWrap(ids('quantity'), t('inventory.form.quantity'), input(ids('quantity'), 'number', model.quantity, { min: 0, step: 'any', inputmode: 'decimal', required: true }), { required: true });
    const unitSelect = h('select', { id: ids('unit'), name: ids('unit'), class: 'select' },
      api.units.map((u) => h('option', { value: u, selected: u === model.unit }, api.unitLabel(u))));
    const unitField = fieldWrap(ids('unit'), t('inventory.form.unit'), unitSelect);

    const numFields = {};
    for (const [key, cfg] of Object.entries(NUM_FIELDS)) {
      numFields[key] = fieldWrap(ids(key), t(`inventory.form.${key}`),
        input(ids(key), 'number', model[key], { min: 0, max: cfg.max, step: cfg.step, inputmode: 'decimal' }),
        { hint: t(`inventory.form.${key}Hint`), cls: 'inv-span-2', suffix: t(cfg.unitKey) });
    }

    const derivationBox = derivation && derivation.length
      ? h('div', { class: 'inv-derivation', role: 'note' },
        h('p', { class: 'inv-derivation-title' }, ui.icon('scale', { size: 16 }), t('inventory.form.derivationTitle')),
        h('ul', null, derivation.map((line) => h('li', { class: 'num' }, line))),
        h('p', { class: 'hint' }, t('inventory.form.derivationCheck')))
      : null;

    const expiryField = fieldWrap(ids('expiry'), t('inventory.form.expiry'), input(ids('expiry'), 'date', model.expiry || '', { min: '1990-01-01', max: '2100-12-31' }), { hint: t('inventory.form.expiryHint') });
    const barcodeField = fieldWrap(ids('barcode'), t('inventory.form.barcode'), input(ids('barcode'), 'text', model.barcode || '', { maxlength: 48, autocomplete: 'off', spellcheck: 'false', inputmode: 'text' }));
    const notesField = fieldWrap(ids('notes'), t('inventory.form.notes'), h('textarea', { id: ids('notes'), name: ids('notes'), class: 'input textarea', rows: 3, maxlength: 2000, value: model.notes || '' }), { cls: 'inv-span-2' });

    const figureSlot = h('div', { class: 'inv-span-2 inv-figure-slot' });

    function paintFigure() {
      const cat = api.category(catSelect.value);
      figureSlot.replaceChildren();
      if (cat.field) {
        figureSlot.appendChild(numFields[cat.field]);
        if (cat.field === 'kcalPerUnit' && derivationBox) figureSlot.appendChild(derivationBox);
      } else {
        figureSlot.appendChild(h('p', { class: 'hint' }, t('inventory.form.noFigure')));
      }
    }

    catSelect.addEventListener('change', () => {
      const cat = api.category(catSelect.value);
      if (!existing && !prefill.unit) unitSelect.value = cat.defaultUnit;
      paintFigure();
    });
    paintFigure();

    const form = h('form', { class: 'inv-form', novalidate: true, on: { submit: (e) => e.preventDefault() } },
      nameField, catField, locField, qtyField, unitField, figureSlot, expiryField, barcodeField, notesField, locList,
      source === 'off' ? h('p', { class: 'inv-attrib inv-span-2' }, ui.icon('info', { size: 16 }), ' ',
        ui.externalLink('https://world.openfoodfacts.org/data', t('inventory.scan.attribution'))) : null);

    const val = (k) => document.getElementById(ids(k))?.value ?? '';

    function validate() {
      const errors = [];
      const set = (field, msg) => {
        field.setError(msg);
        if (msg) errors.push(field);
      };
      const name = val('name').trim();
      set(nameField, name ? null : t('inventory.form.errName'));
      const qtyRaw = val('quantity');
      const qty = Number(qtyRaw);
      set(qtyField, qtyRaw === '' || !Number.isFinite(qty) || qty < 0 || qty > 1e6 ? t('inventory.form.errQuantity') : null);
      const cat = api.category(catSelect.value);
      for (const [key, cfg] of Object.entries(NUM_FIELDS)) {
        if (cat.field !== key) {
          numFields[key].setError(null);
          continue;
        }
        const raw = val(key);
        const n = Number(raw);
        set(numFields[key], raw !== '' && (!Number.isFinite(n) || n < 0 || n > cfg.max) ? t('inventory.form.errNumber', { max: cfg.max }) : null);
      }
      const exp = val('expiry');
      const expOk = !exp || (/^\d{4}-\d{2}-\d{2}$/.test(exp) && exp >= '1990-01-01' && exp <= '2100-12-31');
      set(expiryField, expOk ? null : t('inventory.form.errExpiry'));
      const bc = val('barcode').trim();
      set(barcodeField, !bc || /^[A-Za-z0-9.\- ]{1,48}$/.test(bc) ? null : t('inventory.form.errBarcode'));
      return errors;
    }

    function collect() {
      const cat = api.category(catSelect.value);
      const out = {
        name: val('name'),
        category: cat.id,
        quantity: Number(val('quantity')),
        unit: unitSelect.value,
        expiry: val('expiry') || null,
        location: val('location'),
        barcode: val('barcode').trim() || null,
        notes: val('notes'),
        kcalPerUnit: null,
        litersPerUnit: null,
        whPerUnit: null,
      };
      if (cat.field) out[cat.field] = val(cat.field) === '' ? null : Number(val(cat.field));
      return out;
    }

    function save() {
      const errors = validate();
      if (errors.length) {
        errors[0].control.focus();
        ui.toast(t('inventory.form.errSummary', { count: errors.length }), 'warning');
        return false;
      }
      const data = collect();
      const saved = existing ? api.update(existing.id, data) : api.add(data);
      ui.toast(t(existing ? 'inventory.form.updated' : 'inventory.form.added', { name: saved?.name ?? data.name }), 'ok', { timeout: 2400 });
      onSaved?.(saved);
      return undefined;
    }

    const actions = [];
    if (existing) {
      actions.push({
        label: t('inventory.actions.delete'), icon: 'trash-2', variant: 'ghost',
        onClick: async () => {
          const ok = await confirmDelete(existing);
          return ok ? undefined : false;
        },
      });
    }
    actions.push({ label: t('common.actions.cancel'), variant: 'ghost' });
    actions.push({ label: t(existing ? 'inventory.form.save' : 'inventory.form.add'), icon: existing ? 'save' : 'plus', variant: 'primary', onClick: save });

    const close = ui.modal({
      title: existing ? t('inventory.form.editTitle') : t('inventory.form.addTitle'),
      lede: t('inventory.form.lede'),
      body: form,
      size: 'md',
      actions,
    });
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        if (save() !== false) close();
      }
    });
    const target = document.getElementById(ids(focus || 'name'));
    if (target) requestAnimationFrame(() => target.focus());
    return close;
  }

  async function confirmDelete(item) {
    const ok = await ui.confirm({
      title: t('inventory.confirmDelete.title'),
      text: t('inventory.confirmDelete.text', { name: item.name }),
      confirmLabel: t('inventory.actions.delete'),
      danger: true,
      icon: 'trash-2',
    });
    if (ok) {
      inv().remove(item.id);
      ui.toast(t('inventory.confirmDelete.done', { name: item.name }), 'ok', { timeout: 2400 });
    }
    return ok;
  }

  return { open, confirmDelete };
});
