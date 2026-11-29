P.define('net', (use) => {
  const events = use('events');
  const store = () => use('store');
  const t = (k, p) => use('i18n').t(k, p);
  const pendingConsent = new Map();

  window.addEventListener('online', () => events.emit('online:change', true));
  window.addEventListener('offline', () => events.emit('online:change', false));

  const isOnline = () => navigator.onLine !== false;

  function proxied(url) {
    const tpl = store().keys.get('corsProxy');
    if (!tpl || !tpl.includes('{url}')) return null;
    return tpl.replace('{url}', encodeURIComponent(url));
  }

  function proxyHost() {
    const tpl = store().keys.get('corsProxy');
    if (!tpl || !tpl.includes('{url}')) return null;
    try {
      return new URL(tpl.replace('{url}', 'x')).host || null;
    } catch {
      return null;
    }
  }

  function makeError(kind, extra = {}) {
    return { kind, message: t(`common.net.${kind}`, extra), ...extra };
  }

  async function attempt(url, opts, parse) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 15000);
    try {
      const res = await fetch(url, {
        method: opts.method || 'GET',
        headers: opts.headers,
        body: opts.body,
        signal: ctrl.signal,
        credentials: 'omit',
        referrerPolicy: opts.referrerPolicy || 'no-referrer',
        cache: opts.cache || 'default',
      });
      if (res.status === 429) return { error: makeError('ratelimit', { status: 429, retryAfter: Number(res.headers.get('retry-after')) || null }) };
      if (!res.ok) return { error: makeError('http', { status: res.status }) };
      const text = await res.text();
      try {
        return { data: parse(text) };
      } catch {
        return { error: makeError('parse') };
      }
    } catch (err) {
      if (err?.name === 'AbortError') return { error: makeError('timeout') };
      if (!isOnline()) return { error: makeError('offline') };
      return { error: makeError('cors'), network: true };
    } finally {
      clearTimeout(timer);
    }
  }

  async function request(url, opts = {}, parse) {
    const { useProxy = 'auto', cacheId, layerId } = opts;
    const cached = cacheId ? store().cache.get(cacheId) : null;
    const fallback = (error) => (cached
      ? { ok: false, data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt, error }
      : { ok: false, data: null, fromCache: false, fetchedAt: null, error });

    if (layerId && !consent.has(layerId)) return fallback(makeError('consent'));
    if (!isOnline()) return fallback(makeError('offline'));

    const viaProxy = useProxy === true ? proxied(url) : null;
    let out = await attempt(viaProxy || url, opts, parse);
    if (out.network && useProxy === 'auto') {
      const p = proxied(url);
      if (p) out = await attempt(p, opts, parse);
    }
    if (out.error) return fallback(out.error);

    let fetchedAt = new Date().toISOString();
    if (cacheId) fetchedAt = (await store().cache.set(cacheId, out.data)).fetchedAt;
    return { ok: true, data: out.data, fromCache: false, fetchedAt, error: null };
  }

  const fetchJSON = (url, opts) => request(url, opts, (txt) => JSON.parse(txt));
  const fetchText = (url, opts) => request(url, opts, (txt) => txt);

  function errorText(error) {
    if (!error) return '';
    return t(`common.net.${error.kind}`, { status: error.status ?? '' });
  }

  const consent = {
    has(id) {
      return !!store().get().consent?.[id];
    },
    revoke(id) {
      store().update((s) => {
        delete s.consent[id];
      });
    },
    ask(id, { provider, dataSent, privacyUrl, useProxy = true } = {}) {
      if (consent.has(id)) return Promise.resolve(true);
      if (pendingConsent.has(id)) return pendingConsent.get(id);
      const { h } = use('util');
      const ui = use('ui');
      const viaProxy = useProxy !== false ? proxyHost() : null;
      const p = new Promise((resolve) => {
        let granted = false;
        ui.modal({
          title: t('common.consent.title', { provider: provider || id }),
          size: 'sm',
          body: h('div', { class: 'consent' },
            h('p', null, t('common.consent.intro', { provider: provider || id })),
            h('dl', { class: 'consent-facts' },
              h('dt', null, t('common.consent.provider')), h('dd', null, provider || id),
              h('dt', null, t('common.consent.dataSent')), h('dd', null, dataSent || t('common.consent.dataDefault'))),
            viaProxy ? h('p', { class: 'consent-proxy' }, t('common.consent.proxyNote', { host: viaProxy })) : null,
            privacyUrl ? h('p', null, ui.externalLink(privacyUrl, t('common.consent.privacy'))) : null,
            h('p', { class: 'hint' }, t('common.consent.revokeHint'))),
          actions: [
            { label: t('common.consent.deny'), variant: 'ghost', autofocus: true },
            {
              label: t('common.consent.allow'), variant: 'primary',
              onClick: () => {
                granted = true;
              },
            },
          ],
          onClose: () => {
            pendingConsent.delete(id);
            if (granted) {
              store().update((s) => {
                s.consent[id] = new Date().toISOString();
              });
            }
            resolve(granted);
          },
        });
      });
      pendingConsent.set(id, p);
      return p;
    },
  };

  return { fetchJSON, fetchText, errorText, consent, online: isOnline, proxyHost };
});
