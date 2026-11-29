P.define('settings:ai', (use) => {
  const { h, clear } = use('util');
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const ai = () => use('ai');

  const saved = () => ui.toast(t('ai.settings.saved'), 'ok', { timeout: 1600 });

  function row(id, label, hint, control) {
    return h('div', { class: 'form-row' },
      h('div', { class: 'form-row-text' },
        h('label', { class: 'label', for: id }, label),
        hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null),
      h('div', { class: 'form-row-control ai-control' }, control));
  }

  function selectEl(id, options, value, onChange) {
    return h('select', {
      id, class: 'select', 'aria-describedby': `${id}-hint`,
      on: { change: (e) => onChange(e.currentTarget.value) },
    }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  }

  function updateAi(fn) {
    store.update((s) => {
      s.ai = s.ai || {};
      fn(s.ai);
    });
  }

  // Provider, endpoint, model and key controls for either the analysis or the vision configuration.
  function providerRows(which, rerender) {
    const api = ai();
    const P_ = api.providers;
    const st = store.get().ai || {};
    const src = which === 'vision' ? (st.vision || {}) : st;
    const provider = P_[src.provider] ? src.provider : (which === 'vision' && P_[st.provider] ? st.provider : 'openai');
    const prefix = which === 'vision' ? 'ai-vision' : 'ai';
    const keyName = which === 'vision' ? api.KEY_VISION : api.KEY_ANALYSIS;
    const write = (fn) => updateAi((a) => {
      if (which === 'vision') {
        a.vision = { sameAsAnalysis: true, ...(a.vision || {}) };
        fn(a.vision);
      } else {
        fn(a);
      }
    });

    const endpointErr = h('p', { class: 'ai-field-error', id: `${prefix}-endpoint-err`, role: 'alert', hidden: true });
    const endpoint = h('input', {
      id: `${prefix}-endpoint`, type: 'url', class: 'input', inputmode: 'url', spellcheck: 'false', autocomplete: 'off',
      value: src.endpoint || P_[provider].endpoint, placeholder: P_[provider].endpoint,
      'aria-describedby': `${prefix}-endpoint-hint ${prefix}-endpoint-err`,
      on: {
        change: (e) => {
          const v = e.currentTarget.value.trim();
          if (v && !api.validEndpoint(v)) {
            endpointErr.textContent = t('ai.settings.endpointInvalid');
            endpointErr.hidden = false;
            e.currentTarget.setAttribute('aria-invalid', 'true');
            return;
          }
          endpointErr.hidden = true;
          e.currentTarget.removeAttribute('aria-invalid');
          write((a) => {
            a.endpoint = v && v !== P_[provider].endpoint ? api.validEndpoint(v) : '';
          });
          if (!v) e.currentTarget.value = P_[provider].endpoint;
          saved();
        },
      },
    });

    const listId = `${prefix}-models`;
    const model = h('input', {
      id: `${prefix}-model`, type: 'text', class: 'input mono-input', list: listId, spellcheck: 'false', autocomplete: 'off',
      value: src.model || P_[provider].model, placeholder: P_[provider].model, 'aria-describedby': `${prefix}-model-hint`,
      on: {
        change: (e) => {
          const v = e.currentTarget.value.trim().slice(0, 120);
          write((a) => {
            a.model = v && v !== P_[provider].model ? v : '';
          });
          if (!v) e.currentTarget.value = P_[provider].model;
          saved();
        },
      },
    });
    const datalist = h('datalist', { id: listId }, P_[provider].models.map((m) => h('option', { value: m })));

    const keyStatus = h('p', { class: 'meta-line ai-key-status', id: `${prefix}-key-status`, 'aria-live': 'polite' });
    const paintStatus = () => {
      const has = !!store.keys.get(keyName);
      keyStatus.replaceChildren(ui.status(has ? 'ok' : 'unknown', t(has ? 'ai.settings.keyStored' : 'ai.settings.keyMissing')));
    };
    paintStatus();
    const secret = api.secretField({
      id: `${prefix}-key`,
      value: store.keys.get(keyName),
      placeholder: t(provider === 'anthropic' ? 'ai.settings.keyPlaceholderAnthropic' : 'ai.settings.keyPlaceholderOpenai'),
      describedBy: `${prefix}-key-hint ${prefix}-key-status`,
      onSave: (v) => {
        store.keys.set(keyName, v || null);
        paintStatus();
        saved();
      },
    });

    return [
      row(`${prefix}-provider`, t('ai.settings.provider'), t('ai.settings.providerHint'),
        selectEl(`${prefix}-provider`, Object.keys(P_).map((p) => [p, t(`ai.providers.${p}`)]), provider, (v) => {
          write((a) => {
            const old = P_[a.provider] ? a.provider : provider;
            a.provider = v;
            if (!a.endpoint || a.endpoint === P_[old].endpoint) a.endpoint = '';
            if (!a.model || a.model === P_[old].model) a.model = '';
          });
          saved();
          rerender();
        })),
      row(`${prefix}-endpoint`, t('ai.settings.endpoint'), t('ai.settings.endpointHint'), h('div', { class: 'ai-stack' }, endpoint, endpointErr)),
      row(`${prefix}-model`, t('ai.settings.model'), t('ai.settings.modelHint', { model: P_[provider].model }), h('div', { class: 'ai-stack' }, model, datalist)),
      row(`${prefix}-key`, t('ai.settings.key'), t('ai.settings.keyHint'), h('div', { class: 'ai-stack' }, secret.el, keyStatus,
        h('div', { class: 'ai-inline-actions' }, ui.button({
          icon: 'trash-2', label: t('ai.settings.clearKey'), variant: 'ghost', size: 'sm', attrs: { id: `${prefix}-clear-key` },
          onClick: () => {
            store.keys.set(keyName, null);
            secret.input.value = '';
            paintStatus();
            ui.toast(t('ai.settings.keyCleared'), 'ok');
          },
        })))),
    ];
  }

  function testBlock(which) {
    const out = h('div', { class: 'ai-test-result', id: `ai-test-result-${which}`, 'aria-live': 'polite' });
    const btn = ui.button({
      icon: 'plug', label: t('ai.test.button'), variant: 'secondary', attrs: { id: `ai-test-${which}` },
      onClick: async () => {
        btn.disabled = true;
        out.replaceChildren(h('p', { class: 'meta-line' }, t('ai.test.running')));
        const res = await ai().testConnection(which);
        btn.disabled = false;
        if (res.ok) {
          out.replaceChildren(ui.status('ok', t('ai.test.ok', { host: res.host, model: res.model, ms: res.ms })));
        } else if (res.error?.kind === 'cancelled') {
          out.replaceChildren(h('p', { class: 'meta-line' }, t('ai.test.cancelled')));
        } else {
          const hint = ai().errorHint(res.error);
          out.replaceChildren(ui.status('critical', t('ai.test.failed')),
            h('p', { class: 'ai-error-text' }, ai().errorText(res.error)),
            hint ? h('p', { class: 'hint' }, hint) : null);
        }
      },
    });
    return h('div', { class: 'ai-test' }, h('div', { class: 'actions-row' }, btn), out);
  }

  function render(el) {
    const draw = () => {
      clear(el);
      const st = store.get().ai || {};
      const r = ai().redaction();
      const sp = store.get().selfProtection || {};
      const sameVision = st.vision?.sameAsAnalysis !== false;

      const intro = ui.section({ kicker: t('ai.settings.kicker'), title: t('ai.settings.title'), lede: t('ai.settings.lede') },
        h('ul', { class: 'ai-principles' }, ['engine', 'label', 'preview', 'never'].map((k) => h('li', null,
          ui.icon(k === 'never' ? 'shield-check' : k === 'preview' ? 'eye' : k === 'label' ? 'info' : 'scale', { size: 18 }),
          h('span', null, t(`ai.settings.principles.${k}`))))));

      const conn = ui.section({ title: t('ai.settings.connTitle'), lede: t('ai.settings.connLede') },
        h('div', { class: 'form-rows' }, providerRows('analysis', draw)),
        h('p', { class: 'ai-storage-warning' }, ui.icon('triangle-alert', { size: 18 }), h('span', null, t('ai.keys.storageWarning'))),
        testBlock('analysis'));

      const privacy = ui.section({ title: t('ai.settings.privacyTitle'), lede: t('ai.settings.privacyLede') },
        h('div', { class: 'form-rows' }, ['names', 'coords', 'contacts', 'selfProtection'].map((id) => {
          const cid = `ai-default-redact-${id}`;
          return row(cid, t(`ai.redact.${id}`),
            id === 'selfProtection' && !sp.enabled ? t('ai.redact.selfProtectionOff') : t(`ai.redact.${id}Hint`),
            h('input', {
              id: cid, type: 'checkbox', class: 'switch', role: 'switch', checked: r[id], 'aria-describedby': `${cid}-hint`,
              on: { change: (e) => { ai().setRedaction(id, e.currentTarget.checked); saved(); } },
            }));
        })));

      const visionRows = [row('ai-vision-same', t('ai.settings.visionSame'), t('ai.settings.visionSameHint'),
        h('input', {
          id: 'ai-vision-same', type: 'checkbox', class: 'switch', role: 'switch', checked: sameVision, 'aria-describedby': 'ai-vision-same-hint',
          on: {
            change: (e) => {
              const on = e.currentTarget.checked;
              updateAi((a) => {
                a.vision = { ...(a.vision || {}), sameAsAnalysis: on };
              });
              saved();
              draw();
            },
          },
        }))];
      if (!sameVision) visionRows.push(...providerRows('vision', draw));
      const vision = ui.section({ title: t('ai.settings.visionTitle'), lede: t('ai.settings.visionLede') },
        h('div', { class: 'form-rows' }, visionRows),
        sameVision ? null : testBlock('vision'));

      const cached = st.lastAnalysis;
      const cache = ui.section({ title: t('ai.settings.cacheTitle'), lede: t('ai.settings.cacheLede') },
        h('div', { class: 'actions-row' }, ui.button({
          icon: 'trash-2', label: t('ai.settings.cacheClear'), variant: 'ghost', disabled: !cached, attrs: { id: 'ai-cache-clear' },
          onClick: () => {
            updateAi((a) => {
              a.lastAnalysis = null;
            });
            ui.toast(t('ai.settings.cacheCleared'), 'ok');
            draw();
          },
        })));

      el.append(intro, conn, privacy, vision, cache);
    };
    draw();
    return null;
  }

  return { render };
});
