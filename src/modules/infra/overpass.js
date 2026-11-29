P.define('overpass', (use) => {
  const { h } = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const store = () => use('store');
  const net = () => use('net');
  const ui = () => use('ui');

  // Ordered default list. The VK mirror is the most reliable in tests but is operated in Russia,
  // so it stays off until the user opts in explicitly.
  const MIRRORS = [
    { id: 'main', host: 'overpass-api.de', url: 'https://overpass-api.de/api/interpreter', apiId: 'overpass_main', defaultOn: true },
    { id: 'coffee', host: 'overpass.private.coffee', url: 'https://overpass.private.coffee/api/interpreter', apiId: 'overpass_private_coffee', defaultOn: true },
    { id: 'vk', host: 'maps.mail.ru', url: 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', apiId: 'overpass_mailru', defaultOn: false, optIn: true },
  ];
  const FAILOVER_STATUS = new Set([408, 429, 500, 502, 503, 504]);
  const RATE_BACKOFF_MS = [2000, 5000];

  let chain = Promise.resolve();
  let lastMirror = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function apiInfo(m) {
    try {
      return use('data').get('apis')?.apis?.[m.apiId] || {};
    } catch {
      return {};
    }
  }

  function prefs() {
    const p = store().get().layers?.overpass;
    return p && typeof p === 'object' ? p : {};
  }

  function isEnabled(m) {
    const v = prefs().enabled?.[m.id];
    return typeof v === 'boolean' ? v : m.defaultOn;
  }

  function preferredId() {
    const id = prefs().preferred;
    return MIRRORS.some((m) => m.id === id) ? id : 'main';
  }

  function ordered() {
    const first = preferredId();
    return [...MIRRORS].sort((a, b) => (a.id === first ? -1 : b.id === first ? 1 : 0));
  }

  function setPref(fn) {
    store().update((s) => {
      if (!s.layers || typeof s.layers !== 'object') s.layers = { enabled: {}, militaryRadiusKm: 25 };
      const cur = s.layers.overpass && typeof s.layers.overpass === 'object' ? s.layers.overpass : {};
      if (!cur.enabled || typeof cur.enabled !== 'object') cur.enabled = {};
      fn(cur);
      s.layers.overpass = cur;
    });
  }

  const consentId = (m) => `overpass:${m.host}`;
  const operator = (m) => t(`infra.mirrors.${m.id}.operator`);

  function makeError(kind, extra = {}) {
    const err = { kind, ...extra };
    err.message = errorText(err);
    return err;
  }

  function errorText(error) {
    if (!error) return '';
    if (error.kind === 'nomirror') return t('infra.errors.nomirror');
    if (error.kind === 'overpass') return t('infra.errors.overpass');
    return net().errorText(error);
  }

  function askConsent(m) {
    return net().consent.ask(consentId(m), {
      provider: `${m.host} – ${operator(m)}`,
      dataSent: t('infra.consent.dataSent'),
    });
  }

  function shouldFailOver(error) {
    if (!error) return false;
    if (['timeout', 'cors', 'ratelimit', 'parse', 'overpass', 'consent'].includes(error.kind)) return true;
    return error.kind === 'http' && FAILOVER_STATUS.has(error.status);
  }

  async function post(m, ql, timeoutMs) {
    const res = await net().fetchJSON(m.url, {
      method: 'POST',
      body: new URLSearchParams({ data: ql }).toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      timeout: timeoutMs,
      useProxy: false,
      cache: 'no-store',
    });
    if (!res.ok) return { error: res.error || makeError('http', { status: 0 }) };
    const d = res.data;
    if (!d || !Array.isArray(d.elements)) return { error: makeError('parse') };
    if (typeof d.remark === 'string' && /runtime error|out of memory|timed out/i.test(d.remark)) {
      return { error: makeError('overpass') };
    }
    return { data: d };
  }

  async function run(ql, opts) {
    const { cacheId, interactive = true, timeoutS = 30, transform } = opts;
    const cached = cacheId ? store().cache.get(cacheId) : null;
    const fallback = (error) => (cached
      ? { ok: false, data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt, error, mirror: cached.data?.mirror || null }
      : { ok: false, data: null, fromCache: false, fetchedAt: null, error, mirror: null });

    if (!net().online()) return fallback(makeError('offline'));
    const mirrors = ordered().filter(isEnabled);
    if (!mirrors.length) return fallback(makeError('nomirror'));

    let lastError = null;
    for (const m of mirrors) {
      if (!net().consent.has(consentId(m))) {
        const granted = interactive ? await askConsent(m) : false;
        if (!granted) {
          lastError = lastError || makeError('consent');
          continue;
        }
      }
      let out = null;
      for (let attempt = 0; attempt <= RATE_BACKOFF_MS.length; attempt += 1) {
        out = await post(m, ql, timeoutS * 1000);
        if (!out.error || out.error.kind !== 'ratelimit' || attempt === RATE_BACKOFF_MS.length) break;
        await sleep(RATE_BACKOFF_MS[attempt]);
      }
      if (!out.error) {
        lastMirror = m.host;
        const meta = { mirror: m.host, osmBase: out.data.osm3s?.timestamp_osm_base || null };
        const payload = transform ? transform(out.data.elements, meta) : { ...meta, elements: out.data.elements };
        let fetchedAt = new Date().toISOString();
        if (cacheId) fetchedAt = (await store().cache.set(cacheId, payload)).fetchedAt;
        return { ok: true, data: payload, fromCache: false, fetchedAt, error: null, mirror: m.host };
      }
      lastError = out.error;
      if (out.error.kind === 'offline' || !shouldFailOver(out.error)) break;
    }
    return fallback(lastError || makeError('consent'));
  }

  // One request at a time across the whole app: public Overpass instances allot a few slots per IP.
  function query(ql, opts = {}) {
    const job = chain.then(() => run(ql, opts));
    chain = job.catch(() => null);
    return job;
  }

  function hasConsentAny() {
    return MIRRORS.some((m) => isEnabled(m) && net().consent.has(consentId(m)));
  }

  function mirrorRow(m, rerender) {
    const id = `ovp-mirror-${m.id}`;
    const consented = net().consent.has(consentId(m));
    const info = apiInfo(m);
    const hintId = `${id}-hint`;
    const control = h('input', {
      id, type: 'checkbox', class: 'switch', role: 'switch', checked: isEnabled(m), 'aria-describedby': hintId,
      on: {
        change: async (e) => {
          const el = e.currentTarget;
          const want = el.checked;
          if (want && m.optIn) {
            const ok = await ui().confirm({
              title: t('infra.mirrors.vk.confirmTitle'),
              text: t('infra.mirrors.vk.note'),
              confirmLabel: t('infra.mirrors.vk.confirmYes'),
            });
            if (!ok) {
              el.checked = false;
              return;
            }
          }
          setPref((p) => {
            p.enabled[m.id] = want;
          });
          rerender();
        },
      },
    });
    return h('div', { class: 'form-row' },
      h('div', { class: 'form-row-text' },
        h('label', { class: 'label', for: id }, m.host),
        h('p', { class: 'hint', id: hintId },
          operator(m),
          m.optIn ? h('span', { class: 'infra-mirror-warn' }, ' ', t('infra.mirrors.vk.note')) : null,
          ' ',
          info.termsUrl ? ui().externalLink(info.termsUrl, t('infra.mirrors.terms')) : null),
        h('p', { class: 'meta-line' },
          consented ? t('infra.mirrors.consented', { date: use('util').fmtDate(store().get().consent[consentId(m)]) }) : t('infra.mirrors.notConsented'),
          consented ? ' ' : null,
          consented ? h('button', {
            type: 'button', class: 'linklike',
            on: {
              click: () => {
                net().consent.revoke(consentId(m));
                rerender();
              },
            },
          }, t('infra.mirrors.revoke')) : null)),
      h('div', { class: 'form-row-control' }, control));
  }

  function renderSettings(el) {
    const root = h('div', { class: 'infra-mirrors' });
    function paint() {
      root.replaceChildren();
      const prefSelect = h('select', {
        id: 'ovp-preferred', class: 'select', 'aria-describedby': 'ovp-preferred-hint',
        on: {
          change: (e) => {
            const v = e.currentTarget.value;
            setPref((p) => {
              p.preferred = v;
            });
            paint();
          },
        },
      }, MIRRORS.filter(isEnabled).map((m) => h('option', { value: m.id, selected: m.id === preferredId() }, m.host)));
      root.append(
        ui().section({ title: t('infra.mirrors.title'), lede: t('infra.mirrors.lede') },
          h('div', { class: 'form-rows' },
            h('div', { class: 'form-row' },
              h('div', { class: 'form-row-text' },
                h('label', { class: 'label', for: 'ovp-preferred' }, t('infra.mirrors.preferred')),
                h('p', { class: 'hint', id: 'ovp-preferred-hint' }, t('infra.mirrors.preferredHint'))),
              h('div', { class: 'form-row-control' }, prefSelect)),
            MIRRORS.map((m) => mirrorRow(m, paint))),
          h('p', { class: 'hint infra-mirrors-foot' }, t('infra.mirrors.privacy'))));
    }
    paint();
    el.appendChild(root);
    return root;
  }

  return {
    query,
    mirrors: () => MIRRORS.map((m) => ({ ...m, enabled: isEnabled(m), consent: net().consent.has(consentId(m)), operator: operator(m) })),
    consentId,
    hasConsent: hasConsentAny,
    lastMirror: () => lastMirror,
    errorText,
    renderSettings,
  };
});
