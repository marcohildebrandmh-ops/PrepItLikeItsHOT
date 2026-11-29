P.define('ai', (use) => {
  const { h, clear, round, fmtDate, fmtAge, todayISO, daysUntil, stripText } = use('util');
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const events = use('events');
  const t = (k, p) => i18n.t(k, p);

  const PROVIDERS = {
    openai: {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-5-mini',
      models: ['gpt-5-mini', 'gpt-5', 'gpt-4.1-mini'],
    },
    anthropic: {
      endpoint: 'https://api.anthropic.com/v1/messages',
      model: 'claude-opus-5-5',
      models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
    },
  };
  const ANTHROPIC_VERSION = '2026-10-21';
  const ANTHROPIC_FALLBACK_BETA = 'server-side-fallback-2026-07-01';
  // Models that accept the server-side refusal fallback; other models would reject the field.
  const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);
  const KEY_ANALYSIS = 'aiKey';
  const KEY_VISION = 'visionKey';
  const TIMEOUT = { analysis: 180000, vision: 120000, test: 45000 };
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const LANG_NAMES = { en: 'English', de: 'German', fr: 'French', es: 'Spanish' };
  const DEFAULT_CATEGORIES = ['water', 'food', 'medical', 'hygiene', 'power', 'light', 'heat', 'cooking', 'tools', 'documents', 'communication', 'other'];
  const REDACT_IDS = ['names', 'coords', 'contacts', 'selfProtection'];
  const NAME_KEYS = new Set(['name', 'firstName', 'lastName', 'fullName', 'displayName']);
  const CONTACT_KEYS = new Set(['phone', 'phones', 'tel', 'email', 'address', 'street']);
  const COORD_KEYS = new Set(['lat', 'lon', 'lng', 'latitude', 'longitude']);
  const REDACTED = '[redacted]';

  /* ---------- configuration ---------- */

  function validEndpoint(u) {
    if (typeof u !== 'string' || !u.trim()) return null;
    try {
      const url = new URL(u.trim());
      return url.protocol === 'https:' && url.hostname ? url.href : null;
    } catch {
      return null;
    }
  }

  function hostOf(u) {
    try {
      return new URL(u).host;
    } catch {
      return '';
    }
  }

  function aiState() {
    return store.get().ai || {};
  }

  function config(which = 'analysis') {
    const ai = aiState();
    const provider = PROVIDERS[ai.provider] ? ai.provider : 'openai';
    const base = {
      which: 'analysis',
      provider,
      endpoint: (ai.endpoint || '').trim() || PROVIDERS[provider].endpoint,
      model: (ai.model || '').trim() || PROVIDERS[provider].model,
      key: store.keys.get(KEY_ANALYSIS),
    };
    if (which !== 'vision') return base;
    const v = ai.vision || {};
    if (v.sameAsAnalysis !== false) return { ...base, which: 'vision', shared: true };
    const vp = PROVIDERS[v.provider] ? v.provider : provider;
    return {
      which: 'vision',
      provider: vp,
      endpoint: (v.endpoint || '').trim() || PROVIDERS[vp].endpoint,
      model: (v.model || '').trim() || PROVIDERS[vp].model,
      key: store.keys.get(KEY_VISION),
      shared: false,
    };
  }

  const ready = (cfg) => !!(cfg.key && validEndpoint(cfg.endpoint) && cfg.model);
  const available = () => ready(config('analysis'));
  const visionAvailable = () => ready(config('vision'));

  function redaction() {
    const r = aiState().redact || {};
    const sp = store.get().selfProtection || {};
    return {
      names: r.names !== false,
      coords: r.coords !== false,
      contacts: r.contacts !== false,
      // Self-protection data leaves the device only when both switches agree.
      selfProtection: r.selfProtection !== false || !sp.includeInAI,
    };
  }

  function setRedaction(id, on) {
    if (!REDACT_IDS.includes(id)) return;
    store.update((s) => {
      s.ai = s.ai || {};
      s.ai.redact = { names: true, coords: true, contacts: true, selfProtection: true, ...(s.ai.redact || {}) };
      s.ai.redact[id] = !!on;
      if (id === 'selfProtection' && s.selfProtection) s.selfProtection.includeInAI = !on;
    });
  }

  /* ---------- payload ---------- */

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function sensitiveStrings(state, redact) {
    const out = new Set();
    const add = (v) => {
      const s = String(v ?? '').trim();
      if (s.length >= 2) out.add(s);
    };
    const plan = state.plan || {};
    if (redact.names) {
      (state.household?.members || []).forEach((m) => add(m.name));
      (plan.contacts || []).forEach((c) => add(c.name));
    }
    if (redact.contacts) {
      (plan.contacts || []).forEach((c) => add(c.phone));
      (plan.meetingPoints || []).forEach((p) => {
        add(p.address);
        add(p.label);
      });
    }
    if (redact.coords) {
      add(state.location?.saved?.label);
      add(state.location?.compare?.label);
    }
    // Stored secrets must never travel in a payload, whatever the redaction settings.
    Object.values(store.keys.all()).forEach((v) => {
      if (String(v).length >= 6) out.add(String(v));
    });
    return [...out].sort((a, b) => b.length - a.length);
  }

  function scrubber(state, redact, allowSelfProtection) {
    const words = sensitiveStrings(state, redact);
    const re = words.length ? new RegExp(words.map(escapeRe).join('|'), 'gi') : null;
    const email = /[^\s@]+@[^\s@]+\.[a-z]{2,}/gi;

    function scrubString(s) {
      let out = re ? s.replace(re, REDACTED) : s;
      if (redact.contacts) out = out.replace(email, REDACTED);
      return out;
    }

    function walk(v) {
      if (typeof v === 'string') return scrubString(v);
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') {
        const out = {};
        for (const [k, val] of Object.entries(v)) {
          if (val === undefined || typeof val === 'function') continue;
          if (k === 'selfProtection' && !allowSelfProtection) continue;
          if (redact.names && NAME_KEYS.has(k)) continue;
          if (redact.contacts && CONTACT_KEYS.has(k)) continue;
          if (COORD_KEYS.has(k) && typeof val === 'number') {
            out[k] = redact.coords ? round(val, 1) : val;
            continue;
          }
          out[k] = walk(val);
        }
        return out;
      }
      return v;
    }
    return walk;
  }

  function engineCtx(state) {
    const loc = state.location?.saved;
    if (P.has('engine') && typeof use('engine').context === 'function') return use('engine').context(state);
    if (!loc || !P.has('resilience')) return { resilience: null };
    try {
      const r = use('resilience');
      return { resilience: r.latest?.() || r.cached?.(loc.lat, loc.lon, state.resilience?.scenario) || null };
    } catch {
      return { resilience: null };
    }
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function fallbackSummary(state, redact) {
    const members = state.household?.members || [];
    const pets = state.household?.pets || [];
    const items = state.inventory?.items || [];
    const plan = state.plan || {};
    const heat = state.heating || {};
    const totals = { waterL: 0, kcal: 0, wh: 0 };
    const byCategory = {};
    let expiring = 0;
    let expired = 0;
    for (const it of items) {
      const q = num(it.quantity);
      totals.waterL += q * num(it.litersPerUnit);
      totals.kcal += q * num(it.kcalPerUnit);
      totals.wh += q * num(it.whPerUnit);
      const cat = it.category || 'other';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
      if (it.expiry) {
        const d = daysUntil(it.expiry);
        if (d != null && d < 0) expired += 1;
        else if (d != null && d <= 30) expiring += 1;
      }
    }
    const kinds = {};
    (plan.meetingPoints || []).forEach((p) => {
      kinds[p.kind || 'near'] = (kinds[p.kind || 'near'] || 0) + 1;
    });
    const contacts = plan.contacts || [];
    const loc = state.location?.saved;
    return {
      note: 'Engine results are not available in this build. Figures are raw inventory totals, not engine coverage days or scores.',
      country: state.settings?.country || null,
      scenario: state.resilience?.scenario || 'general',
      household: {
        persons: members.length,
        members: members.map((m) => ({
          ageGroup: m.ageGroup, activity: m.activity,
          pregnancy: typeof m.pregnancy === 'string' && m.pregnancy !== 'none' ? m.pregnancy : (m.pregnantOrNursing ? 'pregnant_t2' : undefined),
          needs: m.needs ? stripText(m.needs, 200) : undefined,
          name: redact.names ? undefined : m.name,
        })),
        pets: pets.map((p) => ({ kind: p.kind, count: p.count, sizeKg: p.sizeKg })),
      },
      location: loc ? { lat: loc.lat, lon: loc.lon, countryCode: loc.countryCode || null, label: redact.coords ? undefined : loc.label } : null,
      inventory: {
        itemCount: items.length,
        totals: { waterL: round(totals.waterL, 1), kcal: Math.round(totals.kcal), wh: Math.round(totals.wh) },
        itemsByCategory: byCategory,
        expiringWithin30Days: expiring,
        expired,
      },
      heating: {
        fuels: (heat.fuels || []).map((f) => ({ type: f.type, amount: f.amount, unit: f.unit })),
        coDetector: !!heat.coDetector, smokeDetector: !!heat.smokeDetector, extinguisher: !!heat.extinguisher,
        fireBlanket: !!heat.fireBlanket, heatedRooms: heat.heatedRooms, chimneyInspected: heat.chimneyInspected || null,
      },
      plan: {
        checks: plan.checks || {},
        meetingPointsByKind: kinds,
        contacts: redact.contacts
          ? { count: contacts.length, outOfArea: contacts.filter((c) => c.outOfArea).length }
          : contacts.map((c) => ({ name: redact.names ? undefined : c.name, relation: c.relation, phone: c.phone, outOfArea: !!c.outOfArea })),
      },
      community: state.community || {},
      checkedOn: todayISO(),
    };
  }

  function selfProtectionPart(state) {
    const sp = state.selfProtection || {};
    if (!sp.enabled) return { enabled: false };
    return { enabled: true, capable: !!sp.capable, members: num(sp.members) };
  }

  function buildPayload(kind = 'plan', extra = {}) {
    const state = store.get();
    const redact = redaction();
    const allowSP = !redact.selfProtection;
    let summary = null;
    let source = 'raw-state-summary';
    if (P.has('engine')) {
      try {
        const eng = use('engine');
        if (typeof eng.summary === 'function') {
          summary = eng.summary(state, engineCtx(state), { ...redact });
          if (summary) source = 'prepper-engine';
        }
      } catch {
        summary = null;
      }
    }
    if (!summary) summary = fallbackSummary(state, redact);
    const payload = {
      app: 'prepper',
      request: kind === 'news' ? 'news-briefing' : 'preparedness-review',
      replyLanguage: LANG_NAMES[i18n.lang()] || 'English',
      source,
      household: summary,
    };
    if (kind === 'news') {
      payload.news = {
        region: extra.region || null,
        items: (extra.items || []).slice(0, 25).map((it) => ({
          title: stripText(it.title, 220),
          source: it.source || it.provider || undefined,
          at: it.at || it.date || undefined,
          level: it.level || undefined,
          topic: it.tab || it.category || undefined,
        })),
      };
    }
    if (allowSP) payload.selfProtection = selfProtectionPart(state);
    return scrubber(state, redact, allowSP)(payload);
  }

  function finalize(payload) {
    const state = store.get();
    const redact = redaction();
    return scrubber(state, redact, !redact.selfProtection)(payload);
  }

  /* ---------- prompts ---------- */

  function systemPrompt(kind) {
    const lang = LANG_NAMES[i18n.lang()] || 'English';
    const common = [
      'You are a household emergency-preparedness assistant inside the PREPPER app.',
      'Rules:',
      '- Use only the JSON data in the user message. Do not invent facts about the household, its location or current events.',
      '- The deterministic Prepper Engine is the primary source. Cite its numbers explicitly when you use them (for example "water: 4 of 10 days, engine"). Never recalculate, adjust or replace the engine score.',
      '- Where data is missing or unclear, write "unsure" and name the information that would help.',
      '- Never estimate probabilities, odds or likelihoods of survival, death, injury, looting, crime or violence.',
      '- No weapon, self-defence or tactical advice. Stay with water, food, heat, power, health, communication, documents, community and official guidance.',
      '- Follow official civil-protection guidance and refer to local authorities; in an emergency, follow official instructions and call the local emergency number.',
      '- Be concise and practical. Plain text: "## " headings and "- " bullets only, no tables.',
      `- Reply in ${lang}, including the section headings.`,
    ];
    const sections = kind === 'news'
      ? [
        'Treat the news items as unverified headlines; do not speculate beyond them.',
        'Output these sections in order:',
        '## Summary',
        '## Relevance for this household',
        '## Actions now (prioritized, at most 5)',
        '## Scenario notes',
      ]
      : [
        'Output these sections in order:',
        '## Assessment',
        '## Top gaps (most important first, with the engine figure for each)',
        '## 30-day plan (prioritized, Week 1 to Week 4)',
        '## Scenario notes',
      ];
    return [...common, ...sections].join('\n');
  }

  function visionPrompt(categories) {
    const lang = LANG_NAMES[i18n.lang()] || 'English';
    return [
      'List the emergency-supply items that are clearly visible in this photo.',
      `Return only JSON, no prose: {"items":[{"name":string,"category":one of ${JSON.stringify(categories)},"quantity":number,"unit":string,"expiry":"YYYY-MM-DD" or null}]}`,
      'Only include items you can identify with confidence; omit anything unsure. Read an expiry date only if it is legible.',
      `Write item names in ${lang}. If no supplies are visible, return {"items":[]}.`,
    ].join('\n');
  }

  /* ---------- transport ---------- */

  function makeError(kind, extra = {}) {
    return { kind, ...extra };
  }

  function waitText(seconds) {
    if (seconds == null) return null;
    if (seconds < 90) return t('ai.errors.waitSeconds', { count: Math.max(1, Math.round(seconds)) });
    return t('ai.errors.waitMinutes', { count: Math.ceil(seconds / 60) });
  }

  function errorText(error) {
    if (!error) return '';
    const host = error.host || '';
    switch (error.kind) {
      case 'ratelimit': {
        const wait = waitText(error.retryAfter);
        return wait ? t('ai.errors.ratelimitWait', { host, wait }) : t('ai.errors.ratelimit', { host });
      }
      case 'http':
        return t('ai.errors.http', { host, status: error.status ?? '' }) + (error.detail ? ` ${t('ai.errors.providerSaid', { detail: error.detail })}` : '');
      case 'auth':
        return t('ai.errors.auth', { host, status: error.status ?? '' });
      default:
        return i18n.has(`ai.errors.${error.kind}`) ? t(`ai.errors.${error.kind}`, { host }) : t('ai.errors.unknown', { host });
    }
  }

  function errorHint(error) {
    if (!error) return null;
    const key = `ai.errorHints.${error.kind}`;
    return i18n.has(key) ? t(key, { host: error.host || '' }) : null;
  }

  function retryAfterSeconds(v) {
    if (!v) return null;
    const n = Number(v);
    if (Number.isFinite(n)) return Math.max(0, n);
    const at = Date.parse(v);
    return Number.isNaN(at) ? null : Math.max(0, (at - Date.now()) / 1000);
  }

  function providerDetail(text, cfg) {
    let msg = '';
    try {
      const j = JSON.parse(text);
      msg = j?.error?.message || j?.message || (typeof j?.error === 'string' ? j.error : '');
    } catch {
      msg = '';
    }
    if (!msg) return '';
    if (cfg.key) msg = msg.split(cfg.key).join(REDACTED);
    return stripText(msg, 180);
  }

  function tokenBudget(cfg, big) {
    const official = ['api.openai.com', 'api.anthropic.com'].includes(hostOf(cfg.endpoint));
    if (!big) return 256;
    return official ? 16000 : 4096;
  }

  function buildRequest(cfg, system, userText, { image, budget } = {}) {
    if (cfg.provider === 'anthropic') {
      const content = image
        ? [{ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } }, { type: 'text', text: userText }]
        : userText;
      const body = { model: cfg.model, max_tokens: budget, system, messages: [{ role: 'user', content }] };
      const headers = {
        'content-type': 'application/json',
        'x-api-key': cfg.key,
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      };
      if (FALLBACK_MODELS.has(cfg.model) && hostOf(cfg.endpoint) === 'api.anthropic.com') {
        body.fallbacks = 'default';
        headers['anthropic-beta'] = ANTHROPIC_FALLBACK_BETA;
      }
      return { headers, body };
    }
    const content = image
      ? [{ type: 'text', text: userText }, { type: 'image_url', image_url: { url: image.dataUrl } }]
      : userText;
    const body = { model: cfg.model, messages: [{ role: 'system', content: system }, { role: 'user', content }] };
    // OpenAI's own API wants max_completion_tokens; most compatible servers still read max_tokens.
    body[hostOf(cfg.endpoint) === 'api.openai.com' ? 'max_completion_tokens' : 'max_tokens'] = budget;
    return { headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` }, body };
  }

  function parseReply(cfg, json) {
    if (cfg.provider === 'anthropic') {
      if (!json || !Array.isArray(json.content)) return null;
      const text = json.content.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim();
      return { text, model: json.model || cfg.model, refusal: json.stop_reason === 'refusal', truncated: json.stop_reason === 'max_tokens' };
    }
    const choice = json?.choices?.[0];
    if (!choice || typeof choice !== 'object') return null;
    let text = choice.message?.content ?? choice.text ?? '';
    if (Array.isArray(text)) text = text.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('\n');
    if (typeof text !== 'string') return null;
    return { text: text.trim(), model: json.model || cfg.model, refusal: choice.finish_reason === 'content_filter' || !!choice.message?.refusal, truncated: choice.finish_reason === 'length' };
  }

  async function send(cfg, system, userText, { image, big = true, timeout = TIMEOUT.analysis } = {}) {
    const host = hostOf(cfg.endpoint);
    if (navigator.onLine === false) return { ok: false, error: makeError('offline', { host }) };
    const { headers, body } = buildRequest(cfg, system, userText, { image, budget: tokenBudget(cfg, big) });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    const started = performance.now();
    try {
      let res;
      try {
        res = await fetch(cfg.endpoint, {
          method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal,
          credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', mode: 'cors',
        });
      } catch (err) {
        if (err?.name === 'AbortError') return { ok: false, error: makeError('timeout', { host }) };
        if (navigator.onLine === false) return { ok: false, error: makeError('offline', { host }) };
        return { ok: false, error: makeError('cors', { host }) };
      }
      let text = '';
      try {
        text = await res.text();
      } catch (err) {
        if (err?.name === 'AbortError') return { ok: false, error: makeError('timeout', { host }) };
        return { ok: false, error: makeError('parse', { host }) };
      }
      if (res.status === 401 || res.status === 403) return { ok: false, error: makeError('auth', { host, status: res.status }) };
      if (res.status === 429) return { ok: false, error: makeError('ratelimit', { host, status: 429, retryAfter: retryAfterSeconds(res.headers.get('retry-after')) }) };
      if (!res.ok) return { ok: false, error: makeError('http', { host, status: res.status, detail: providerDetail(text, cfg) }) };
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        return { ok: false, error: makeError('parse', { host }) };
      }
      const reply = parseReply(cfg, json);
      if (!reply) return { ok: false, error: makeError('parse', { host }) };
      if (reply.refusal) return { ok: false, error: makeError('refusal', { host }) };
      return { ok: true, ...reply, host, ms: Math.round(performance.now() - started) };
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- confirmation ---------- */

  function factsList(rows) {
    return h('dl', { class: 'facts ai-facts' }, rows.map(([k, v, cls]) => h('div', null, h('dt', null, k), h('dd', { class: cls }, v))));
  }

  function providerLabel(p) {
    return t(`ai.providers.${p}`);
  }

  function confirmSend({ cfg, title, intro, payloadText, system, image }) {
    return new Promise((resolve) => {
      let answer = false;
      const host = hostOf(cfg.endpoint);
      ui.modal({
        title,
        size: 'lg',
        lede: intro,
        body: h('div', { class: 'ai-preview', id: 'ai-preview' },
          factsList([
            [t('ai.preview.recipient'), host, 'mono ai-host'],
            [t('ai.preview.provider'), providerLabel(cfg.provider)],
            [t('ai.preview.model'), cfg.model, 'mono'],
          ]),
          image ? h('figure', { class: 'ai-preview-figure' },
            h('img', { src: image.dataUrl, alt: t('ai.vision.previewAlt'), class: 'ai-preview-img' }),
            h('figcaption', { class: 'hint' }, t('ai.vision.previewCaption'))) : null,
          h('h3', { class: 'ai-preview-label' }, t('ai.preview.dataLabel')),
          h('pre', { class: 'ai-preview-json', tabindex: '0', 'aria-label': t('ai.preview.dataLabel') }, payloadText),
          h('details', { class: 'ai-preview-system' },
            h('summary', null, t('ai.preview.systemLabel')),
            h('pre', { class: 'ai-preview-json ai-preview-json-sm' }, system)),
          h('p', { class: 'hint ai-preview-note' }, ui.icon('lock', { size: 16 }), h('span', null, t('ai.preview.keyNote')))),
        actions: [
          { label: t('ai.preview.cancel'), variant: 'ghost', autofocus: true },
          { label: t('ai.preview.send', { host }), icon: 'arrow-up-right', variant: 'primary', onClick: () => { answer = true; } },
        ],
        onClose: () => resolve(answer),
      });
    });
  }

  /* ---------- public actions ---------- */

  function precheck(cfg) {
    const host = hostOf(cfg.endpoint);
    if (!cfg.key) return makeError('nokey', { host });
    if (!validEndpoint(cfg.endpoint)) return makeError('endpoint', { host });
    if (!cfg.model) return makeError('nomodel', { host });
    return null;
  }

  async function analyze(kind = 'plan', payload = null, hooks = {}) {
    const k = kind === 'news' ? 'news' : 'plan';
    const cfg = config('analysis');
    const pre = precheck(cfg);
    if (pre) return { ok: false, text: null, error: pre };
    const data = payload ? finalize(payload) : buildPayload(k);
    const payloadText = JSON.stringify(data, null, 2);
    const system = systemPrompt(k);
    const ok = await confirmSend({
      cfg, payloadText, system,
      title: t('ai.preview.title'),
      intro: t('ai.preview.intro', { host: hostOf(cfg.endpoint) }),
    });
    if (!ok) return { ok: false, text: null, error: makeError('cancelled', { host: hostOf(cfg.endpoint) }) };
    hooks.onConfirmed?.();
    const res = await send(cfg, system, payloadText);
    if (!res.ok) return { ok: false, text: null, error: res.error };
    if (!res.text) return { ok: false, text: null, error: makeError('empty', { host: res.host }) };
    const entry = { at: new Date().toISOString(), kind: k, text: res.text, model: res.model, host: res.host, provider: cfg.provider, truncated: !!res.truncated };
    store.update((s) => {
      s.ai = s.ai || {};
      s.ai.lastAnalysis = entry;
    });
    return { ok: true, text: res.text, error: null, ...entry };
  }

  function categories() {
    if (P.has('inventory')) {
      try {
        const cats = use('inventory').categories;
        if (Array.isArray(cats) && cats.length) return cats.map((c) => c.id).filter(Boolean);
      } catch {
        /* inventory module unavailable: use the built-in list */
      }
    }
    return DEFAULT_CATEGORIES;
  }

  function extractJson(text) {
    const cleaned = String(text || '').replace(/```(?:json)?/gi, '').trim();
    const start = cleaned.search(/[[{]/);
    if (start < 0) return null;
    const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
    if (end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }

  function cleanItems(raw, cats) {
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : null;
    if (!list) return null;
    return list.filter((it) => it && typeof it.name === 'string' && it.name.trim()).slice(0, 50).map((it) => {
      const q = Number(it.quantity);
      return {
        name: stripText(it.name, 80),
        category: cats.includes(it.category) ? it.category : (cats.includes('other') ? 'other' : cats[cats.length - 1]),
        quantity: Number.isFinite(q) && q > 0 ? round(q, 2) : 1,
        unit: typeof it.unit === 'string' && it.unit.trim() ? stripText(it.unit, 16) : 'pcs',
        expiry: typeof it.expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(it.expiry) ? it.expiry : null,
      };
    });
  }

  async function vision(dataUrl) {
    const cfg = config('vision');
    const pre = precheck(cfg);
    if (pre) return { ok: false, items: null, error: pre };
    const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) return { ok: false, items: null, error: makeError('image', { host: hostOf(cfg.endpoint) }) };
    if (m[2].length * 0.75 > MAX_IMAGE_BYTES) return { ok: false, items: null, error: makeError('imageTooLarge', { host: hostOf(cfg.endpoint) }) };
    const cats = categories();
    const prompt = visionPrompt(cats);
    const system = 'You identify household emergency supplies in photos and answer with JSON only.';
    const ok = await confirmSend({
      cfg, system, payloadText: prompt,
      image: { dataUrl, mediaType: m[1], data: m[2] },
      title: t('ai.vision.title'),
      intro: t('ai.vision.intro', { host: hostOf(cfg.endpoint) }),
    });
    if (!ok) return { ok: false, items: null, error: makeError('cancelled', { host: hostOf(cfg.endpoint) }) };
    const res = await send(cfg, system, prompt, { image: { dataUrl, mediaType: m[1], data: m[2] }, timeout: TIMEOUT.vision });
    if (!res.ok) return { ok: false, items: null, error: res.error };
    const items = cleanItems(extractJson(res.text), cats);
    if (!items) return { ok: false, items: null, error: makeError('parse', { host: res.host }) };
    return { ok: true, items, error: null, model: res.model, host: res.host };
  }

  async function testConnection(which = 'analysis') {
    const cfg = config(which);
    const pre = precheck(cfg);
    if (pre) return { ok: false, error: pre };
    const system = 'Connection test. Reply with the single word OK.';
    const payloadText = JSON.stringify({ app: 'prepper', request: 'connection-test', message: 'Reply with OK.' }, null, 2);
    const ok = await confirmSend({
      cfg, system, payloadText,
      title: t('ai.test.confirmTitle'),
      intro: t('ai.test.confirmIntro', { host: hostOf(cfg.endpoint) }),
    });
    if (!ok) return { ok: false, error: makeError('cancelled', { host: hostOf(cfg.endpoint) }) };
    const res = await send(cfg, system, payloadText, { big: false, timeout: TIMEOUT.test });
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, model: res.model, host: res.host, ms: res.ms, error: null };
  }

  /* ---------- rendering ---------- */

  function inline(text) {
    const out = [];
    const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      const tok = m[0];
      out.push(tok.startsWith('**') ? h('strong', null, tok.slice(2, -2)) : h('code', null, tok.slice(1, -1)));
      last = m.index + tok.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  function renderText(text) {
    const root = h('div', { class: 'ai-text' });
    let list = null;
    let para = [];
    const flushPara = () => {
      if (para.length) root.appendChild(h('p', null, inline(para.join(' '))));
      para = [];
    };
    const flushList = () => {
      list = null;
    };
    for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      const line = raw.trim();
      if (!line) {
        flushPara();
        flushList();
        continue;
      }
      let m = /^(#{1,6})\s+(.+)$/.exec(line);
      if (!m) m = /^\*\*([^*]{2,80})\*\*:?$/.exec(line) && [null, '##', line.replace(/^\*\*|\*\*:?$/g, '')];
      if (m) {
        flushPara();
        flushList();
        root.appendChild(h(m[1].length <= 2 ? 'h3' : 'h4', { class: 'ai-text-h' }, inline(m[2].replace(/[#*]+$/, '').trim())));
        continue;
      }
      const bullet = /^[-*•]\s+(.+)$/.exec(line);
      const numbered = /^(\d{1,2})[.)]\s+(.+)$/.exec(line);
      if (bullet || numbered) {
        flushPara();
        const tag = bullet ? 'ul' : 'ol';
        if (!list || list.tagName.toLowerCase() !== tag) {
          list = h(tag, { class: 'ai-text-list' });
          root.appendChild(list);
        }
        list.appendChild(h('li', null, inline(bullet ? bullet[1] : numbered[2])));
        continue;
      }
      if (list && /^\s{2,}/.test(raw) && list.lastElementChild) {
        list.lastElementChild.append(' ', ...inline(line));
        continue;
      }
      flushList();
      para.push(line);
    }
    flushPara();
    return root;
  }

  function resultView(entry, { onDelete } = {}) {
    const at = entry.at;
    return h('article', { class: 'ai-result', tabindex: '-1', 'aria-label': t('ai.label') },
      h('div', { class: 'ai-result-head' },
        ui.status('watch', t('ai.label')),
        h('p', { class: 'meta-line ai-result-meta' },
          h('time', { datetime: at }, fmtDate(at, { dateStyle: 'medium', timeStyle: 'short' })),
          ' · ', h('span', { class: 'ai-age' }, t('ai.result.age', { age: fmtAge(at) })),
          ' · ', h('span', { class: 'mono' }, entry.model || '–'),
          ' · ', h('span', { class: 'mono ai-host' }, entry.host || '–'))),
      renderText(entry.text),
      entry.truncated ? h('p', { class: 'hint' }, t('ai.result.truncated')) : null,
      h('p', { class: 'hint ai-result-foot' }, t('ai.result.foot')),
      onDelete ? h('div', { class: 'actions-row' }, ui.button({ icon: 'trash-2', label: t('ai.result.delete'), variant: 'ghost', size: 'sm', onClick: onDelete })) : null);
  }

  function placeholder(kind) {
    return h('div', { class: 'ai-placeholder' },
      ui.empty({
        icon: 'bot',
        title: t('ai.placeholder.title'),
        text: t(`ai.placeholder.text.${kind}`),
        action: ui.button({ icon: 'settings', label: t('ai.placeholder.action'), href: '#/settings/ai', variant: 'secondary', attrs: { id: `ai-setup-${kind}` } }),
      }),
      h('ul', { class: 'ai-would' },
        ['one', 'two', 'three'].map((n) => h('li', null, ui.icon('check', { size: 16 }), h('span', null, t(`ai.placeholder.would.${n}`))))),
      h('p', { class: 'hint ai-engine-note' }, t('ai.placeholder.engineNote')));
  }

  function redactionToggles(prefix) {
    const r = redaction();
    const sp = store.get().selfProtection || {};
    return h('fieldset', { class: 'ai-redact' },
      h('legend', { class: 'label' }, t('ai.redact.legend')),
      REDACT_IDS.map((id) => ui.field({
        type: 'toggle',
        id: `${prefix}-redact-${id}`,
        label: t(`ai.redact.${id}`),
        hint: id === 'selfProtection' && !sp.enabled ? t('ai.redact.selfProtectionOff') : t(`ai.redact.${id}Hint`),
        value: r[id],
        onInput: (v) => setRedaction(id, v),
      })));
  }

  function panel(el, opts = {}) {
    const kind = opts.kind === 'news' ? 'news' : 'plan';
    const root = h('section', { class: 'block ai-panel', dataset: { kind }, 'aria-labelledby': `ai-title-${kind}` });
    el.appendChild(root);
    let busy = false;
    let lastError = null;

    function render() {
      clear(root);
      const cfg = config('analysis');
      const cached = aiState().lastAnalysis;
      const showCached = cached && cached.kind === kind && cached.text;
      root.append(
        h('p', { class: 'kicker' }, t('ai.panel.kicker')),
        h('h2', { class: 'block-title', id: `ai-title-${kind}` }, t(`ai.panel.title.${kind}`)),
        h('p', { class: 'block-lede' }, t(`ai.panel.lede.${kind}`)),
        h('p', { class: 'ai-primary-note' }, ui.icon('scale', { size: 18 }), h('span', null, t('ai.panel.engineFirst'))));

      if (!available()) {
        root.appendChild(placeholder(kind));
      } else {
        const status = h('p', { class: 'meta-line ai-busy', role: 'status', 'aria-live': 'polite' }, busy ? t('ai.panel.busy', { host: hostOf(cfg.endpoint) }) : '');
        const sendBtn = ui.button({
          icon: 'bot', label: t('ai.panel.send'), variant: 'primary', disabled: busy,
          attrs: { id: `ai-send-${kind}` },
          onClick: () => run(),
        });
        root.append(
          h('p', { class: 'meta-line ai-config' },
            t('ai.panel.target', { provider: providerLabel(cfg.provider) }), ' ',
            h('span', { class: 'mono ai-host' }, hostOf(cfg.endpoint)), ' · ',
            h('span', { class: 'mono' }, cfg.model), ' · ',
            h('a', { href: '#/settings/ai', class: 'link' }, t('ai.panel.change'))),
          redactionToggles(`ai-${kind}`),
          h('div', { class: 'actions-row' }, sendBtn),
          h('p', { class: 'hint' }, t('ai.panel.previewNote')),
          status);
      }

      if (lastError && lastError.kind !== 'cancelled') {
        const hint = errorHint(lastError);
        root.appendChild(h('div', { class: 'ai-error', role: 'alert', tabindex: '-1', dataset: { kind: lastError.kind } },
          ui.status('critical', t('ai.errors.title')),
          h('p', { class: 'ai-error-text' }, errorText(lastError)),
          hint ? h('p', { class: 'hint' }, hint) : null));
      }

      if (showCached) {
        root.appendChild(resultView(cached, {
          onDelete: () => {
            store.update((s) => {
              s.ai.lastAnalysis = null;
            });
            render();
          },
        }));
      }
    }

    async function run() {
      if (busy) return;
      lastError = null;
      const payload = kind === 'news' ? buildPayload('news', { items: opts.items || [], region: opts.region || null }) : null;
      const cfg = config('analysis');
      const res = await analyze(kind, payload, {
        onConfirmed: () => {
          busy = true;
          render();
        },
      });
      busy = false;
      if (!res.ok) lastError = res.error;
      render();
      if (!res.ok && res.error?.kind !== 'cancelled') root.querySelector('.ai-error')?.focus();
      if (res.ok) root.querySelector('.ai-result')?.focus();
      if (res.ok) ui.toast(t('ai.panel.done', { host: hostOf(cfg.endpoint) }), 'ok');
    }

    render();
    const offs = [
      events.on('lang:change', render),
      events.on('state:change', (keys) => {
        if (!busy && Array.isArray(keys) && (keys.includes('selfProtection'))) render();
      }),
    ];
    return () => offs.forEach((off) => typeof off === 'function' && off());
  }

  /* ---------- shared form helper ---------- */

  function secretField({ id, value, placeholder, onSave, describedBy }) {
    const input = h('input', {
      id, type: 'password', class: 'input ai-secret-input', value: value || '', placeholder,
      autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'aria-describedby': describedBy,
      on: { change: (e) => onSave(e.currentTarget.value.trim()) },
    });
    const toggle = h('button', {
      type: 'button', class: 'btn btn-ghost btn-icon ai-secret-toggle', 'aria-pressed': 'false',
      'aria-label': t('ai.keys.show'), title: t('ai.keys.show'), 'aria-controls': id,
      on: {
        click: () => {
          const show = input.type === 'password';
          input.type = show ? 'text' : 'password';
          toggle.setAttribute('aria-pressed', String(show));
          const label = t(show ? 'ai.keys.hide' : 'ai.keys.show');
          toggle.setAttribute('aria-label', label);
          toggle.title = label;
          toggle.replaceChildren(ui.icon(show ? 'eye-off' : 'eye', { size: 18 }));
        },
      },
    }, ui.icon('eye', { size: 18 }));
    return { el: h('div', { class: 'ai-secret' }, input, toggle), input };
  }

  return {
    available, panel, analyze, vision, visionAvailable,
    providers: PROVIDERS, config, redaction, setRedaction, buildPayload, systemPrompt,
    testConnection, errorText, errorHint, validEndpoint, hostOf, secretField, renderText,
    KEY_ANALYSIS, KEY_VISION,
  };
});
