P.define('settings:keys', (use) => {
  const { h, clear } = use('util');
  const ui = use('ui');
  const store = use('store');
  const net = use('net');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const ai = () => use('ai');

  const RESERVED = new Set(['aiKey', 'visionKey', 'corsProxy', 'firmsKey', 'donkiKey']);
  const NAME_RE = /^[A-Za-z][A-Za-z0-9._-]{1,39}$/;

  const KNOWN = [
    {
      id: 'firmsKey',
      icon: 'flame',
      getUrl: 'https://firms.modaps.eosdis.nasa.gov/api/map_key/',
      // A 0.2 degree box over a city keeps the reply tiny; the CSV header proves the key works.
      test: async (key) => {
        const res = await net.fetchText(`https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(key)}/VIIRS_SNPP_NRT/13.3,52.4,13.5,52.6/1`, { timeout: 20000, cache: 'no-store' });
        if (res.ok) return /^\s*latitude/i.test(res.data) ? { ok: true } : { ok: false, reason: 'unexpected' };
        return { ok: false, error: res.error };
      },
    },
    {
      id: 'donkiKey',
      icon: 'sun',
      getUrl: 'https://api.nasa.gov/',
      test: async (key) => {
        const res = await net.fetchJSON(`https://api.nasa.gov/DONKI/notifications?type=all&api_key=${encodeURIComponent(key)}`, { timeout: 20000, cache: 'no-store' });
        if (res.ok) return Array.isArray(res.data) ? { ok: true } : { ok: false, reason: 'unexpected' };
        return { ok: false, error: res.error };
      },
    },
  ];

  const saved = () => ui.toast(t('ai.settings.saved'), 'ok', { timeout: 1600 });

  function testErrorText(res) {
    if (res.reason === 'unexpected') return t('ai.keys.testUnexpected');
    const e = res.error || {};
    if (e.kind === 'http' && (e.status === 400 || e.status === 401 || e.status === 403)) return t('ai.keys.testRejected', { status: e.status });
    if (e.kind === 'cors') return t('ai.keys.testCors');
    return net.errorText(e);
  }

  function keyRow(def) {
    const id = `keys-${def.id}`;
    const result = h('div', { class: 'ai-test-result', id: `${id}-result`, 'aria-live': 'polite' });
    const secret = ai().secretField({
      id,
      value: store.keys.get(def.id),
      placeholder: t('ai.keys.placeholder'),
      describedBy: `${id}-hint`,
      onSave: (v) => {
        store.keys.set(def.id, v || null);
        result.replaceChildren();
        saved();
      },
    });
    const testBtn = ui.button({
      icon: 'plug', label: t('ai.keys.test'), variant: 'secondary', size: 'sm', attrs: { id: `${id}-test` },
      onClick: async () => {
        const key = store.keys.get(def.id);
        if (!key) {
          result.replaceChildren(ui.status('unknown', t('ai.keys.testNoKey')));
          return;
        }
        testBtn.disabled = true;
        result.replaceChildren(h('p', { class: 'meta-line' }, t('ai.test.running')));
        const res = await def.test(key);
        testBtn.disabled = false;
        result.replaceChildren(res.ok
          ? ui.status('ok', t('ai.keys.testOk'))
          : h('div', null, ui.status('critical', t('ai.test.failed')), h('p', { class: 'ai-error-text' }, testErrorText(res))));
      },
    });
    const clearBtn = ui.button({
      icon: 'trash-2', label: t('ai.keys.clear'), variant: 'ghost', size: 'sm',
      onClick: () => {
        store.keys.set(def.id, null);
        secret.input.value = '';
        result.replaceChildren();
        ui.toast(t('ai.keys.cleared'), 'ok');
      },
    });
    return h('div', { class: 'form-row ai-key-row' },
      h('div', { class: 'form-row-text' },
        h('label', { class: 'label ai-key-label', for: id }, ui.icon(def.icon, { size: 18 }), h('span', null, t(`ai.keys.${def.id}.label`))),
        h('p', { class: 'hint', id: `${id}-hint` }, t(`ai.keys.${def.id}.hint`), ' ', ui.externalLink(def.getUrl, t('ai.keys.getKey')))),
      h('div', { class: 'form-row-control ai-control' },
        h('div', { class: 'ai-stack' }, secret.el, h('div', { class: 'ai-inline-actions' }, testBtn, clearBtn), result)));
  }

  function proxyBlock() {
    const err = h('p', { class: 'ai-field-error', id: 'keys-proxy-err', role: 'alert', hidden: true });
    const input = h('input', {
      id: 'keys-proxy', type: 'url', class: 'input', inputmode: 'url', spellcheck: 'false', autocomplete: 'off',
      value: store.keys.get('corsProxy') || '', placeholder: 'https://proxy.example/?url={url}',
      'aria-describedby': 'keys-proxy-hint keys-proxy-err',
      on: {
        change: (e) => {
          const v = e.currentTarget.value.trim();
          if (v && (!v.includes('{url}') || !ai().validEndpoint(v.replace('{url}', 'x')))) {
            err.textContent = t('ai.keys.proxyInvalid');
            err.hidden = false;
            e.currentTarget.setAttribute('aria-invalid', 'true');
            return;
          }
          err.hidden = true;
          e.currentTarget.removeAttribute('aria-invalid');
          store.keys.set('corsProxy', v || null);
          saved();
        },
      },
    });
    return ui.section({ title: t('ai.keys.proxyTitle'), lede: t('ai.keys.proxyLede') },
      h('div', { class: 'form-rows' },
        h('div', { class: 'form-row' },
          h('div', { class: 'form-row-text' },
            h('label', { class: 'label', for: 'keys-proxy' }, t('ai.keys.proxyLabel')),
            h('p', { class: 'hint', id: 'keys-proxy-hint' }, t('ai.keys.proxyHint'))),
          h('div', { class: 'form-row-control ai-control' },
            h('div', { class: 'ai-stack' }, input, err,
              h('div', { class: 'ai-inline-actions' }, ui.button({
                icon: 'trash-2', label: t('ai.keys.clear'), variant: 'ghost', size: 'sm',
                onClick: () => {
                  store.keys.set('corsProxy', null);
                  input.value = '';
                  err.hidden = true;
                  ui.toast(t('ai.keys.cleared'), 'ok');
                },
              })))))));
  }

  function customBlock(redraw) {
    const all = store.keys.all();
    const names = Object.keys(all).filter((k) => !RESERVED.has(k)).sort();
    const list = names.length
      ? h('ul', { class: 'ai-custom-list', id: 'keys-custom-list' }, names.map((name) => {
        const secret = ai().secretField({
          id: `keys-custom-${name}`,
          value: all[name],
          describedBy: null,
          onSave: (v) => {
            store.keys.set(name, v || null);
            saved();
            if (!v) redraw();
          },
        });
        secret.input.setAttribute('aria-label', t('ai.keys.customValueFor', { name }));
        return h('li', { class: 'ai-custom-item' },
          h('span', { class: 'mono ai-custom-name' }, name),
          secret.el,
          ui.button({
            icon: 'trash-2', label: t('ai.keys.removeNamed', { name }), variant: 'ghost', iconOnly: true, size: 'sm',
            onClick: () => {
              store.keys.set(name, null);
              ui.toast(t('ai.keys.cleared'), 'ok');
              redraw();
            },
          }));
      }))
      : h('p', { class: 'meta-line', id: 'keys-custom-empty' }, t('ai.keys.customEmpty'));

    const err = h('p', { class: 'ai-field-error', id: 'keys-custom-err', role: 'alert', hidden: true });
    const nameIn = h('input', { id: 'keys-custom-name', type: 'text', class: 'input mono-input', spellcheck: 'false', autocomplete: 'off', placeholder: 'myServiceKey', maxlength: '40' });
    const valueField = ai().secretField({ id: 'keys-custom-value', placeholder: t('ai.keys.placeholder'), onSave: () => {} });
    const add = (e) => {
      e.preventDefault();
      const name = nameIn.value.trim();
      const value = valueField.input.value.trim();
      let msg = null;
      if (!NAME_RE.test(name)) msg = t('ai.keys.customNameInvalid');
      else if (RESERVED.has(name)) msg = t('ai.keys.customReserved');
      else if (!value) msg = t('ai.keys.customValueMissing');
      if (msg) {
        err.textContent = msg;
        err.hidden = false;
        return;
      }
      store.keys.set(name, value);
      ui.toast(t('ai.keys.customAdded', { name }), 'ok');
      redraw();
    };
    const form = h('form', { class: 'ai-custom-add', novalidate: true, on: { submit: add } },
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'keys-custom-name' }, t('ai.keys.customName')), nameIn),
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'keys-custom-value' }, t('ai.keys.customValue')), valueField.el),
      h('div', { class: 'ai-custom-submit' }, ui.button({ icon: 'plus', label: t('ai.keys.customAdd'), type: 'submit', attrs: { id: 'keys-custom-add' } })),
      err);
    return ui.section({ title: t('ai.keys.customTitle'), lede: t('ai.keys.customLede') }, list, form);
  }

  function render(el) {
    const draw = () => {
      clear(el);
      el.append(
        h('section', { class: 'block ai-keys-warning', role: 'note' },
          ui.status('warning', t('ai.keys.warningLabel')),
          h('p', { class: 'ai-keys-warning-text' }, t('ai.keys.storageWarning')),
          h('p', { class: 'hint' }, t('ai.keys.warningMore'))),
        proxyBlock(),
        ui.section({ title: t('ai.keys.nasaTitle'), lede: t('ai.keys.nasaLede') },
          h('div', { class: 'form-rows' }, KNOWN.map(keyRow))),
        ui.section({ title: t('ai.keys.aiTitle'), lede: t('ai.keys.aiLede') },
          h('div', { class: 'actions-row' }, ui.button({ icon: 'bot', label: t('ai.keys.aiLink'), href: '#/settings/ai', variant: 'secondary' }))),
        customBlock(draw));
    };
    draw();
    return null;
  }

  return { render };
});
