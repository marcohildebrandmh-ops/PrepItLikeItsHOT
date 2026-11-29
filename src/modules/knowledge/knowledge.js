P.define('knowledge', (use) => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  /* Diagrams are our own data, but they are still rebuilt from a whitelist so a bad edit can never inject script or styles. */
  const SVG_ELEMENTS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'text', 'tspan']);
  const SVG_ATTRS = new Set([
    'viewBox', 'class', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points',
    'transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'text-anchor',
    'font-size', 'font-weight', 'opacity', 'fill-rule',
  ]);
  const PD = /^(public domain|pd|cc0)/i;
  let model = null;
  let mediaStore = null;
  const svgCache = new Map();

  const i18n = () => use('i18n');
  const t = (k, p) => i18n().t(k, p);

  function data() {
    if (!model) {
      const raw = use('data').get('knowledge') || {};
      model = {
        categories: Array.isArray(raw.categories) ? raw.categories : [],
        articles: Array.isArray(raw.articles) ? raw.articles : [],
        sources: raw.sources && typeof raw.sources === 'object' ? raw.sources : {},
      };
    }
    return model;
  }

  function media() {
    if (!mediaStore) mediaStore = use('data').get('knowledge-media') || {};
    return mediaStore;
  }

  const key = (id, part) => `knowledge.a.${id}.${part}`;

  function categories() {
    return data().categories.map((c) => ({
      id: c.id, icon: c.icon, labelKey: `knowledge.cats.${c.id}`,
      count: data().articles.filter((a) => a.cat === c.id).length,
    }));
  }

  function shape(a) {
    return {
      id: a.id, cat: a.cat, icon: a.icon,
      titleKey: key(a.id, 't'), introKey: key(a.id, 'i'),
      stepKeys: Array.from({ length: a.steps || 0 }, (_, i) => key(a.id, `s.${i + 1}`)),
      warnings: (a.warnings || []).map((level, i) => ({ level, textKey: key(a.id, `w.${i + 1}`) })),
      media: (a.media || []).filter((m) => media()[m]),
      sources: (a.sources || []).map((s) => ({ id: s, ...data().sources[s] })).filter((s) => s.url),
      related: (a.related || []).filter((r) => data().articles.some((x) => x.id === r)),
    };
  }

  function list(cat) {
    return data().articles.filter((a) => !cat || a.cat === cat).map(shape);
  }

  function get(id) {
    const a = data().articles.find((x) => x.id === id);
    return a ? shape(a) : null;
  }

  function alt(m, lang = i18n().lang()) {
    return m?.alt?.[lang] || m?.alt?.en || '';
  }

  function licenseLabel(license) {
    if (!license) return '';
    if (PD.test(license)) return license.toLowerCase() === 'cc0' ? 'CC0' : t('knowledge.lic.public-domain');
    return license;
  }

  function scrub(el) {
    for (const attr of [...el.attributes]) {
      if (!SVG_ATTRS.has(attr.name)) el.removeAttribute(attr.name);
    }
    for (const child of [...el.children]) {
      if (child.namespaceURI !== SVG_NS || !SVG_ELEMENTS.has(child.localName)) child.remove();
      else scrub(child);
    }
  }

  function parseSvg(id, markup) {
    if (!svgCache.has(id)) {
      let node = null;
      try {
        const doc = new DOMParser().parseFromString(String(markup || ''), 'image/svg+xml');
        const root = doc.documentElement;
        if (root && root.namespaceURI === SVG_NS && root.localName === 'svg' && !doc.getElementsByTagName('parsererror').length) {
          scrub(root);
          node = root;
        }
      } catch {
        node = null;
      }
      svgCache.set(id, node);
    }
    const src = svgCache.get(id);
    return src ? document.importNode(src, true) : null;
  }

  /* Visual element for one media entry: an <img> for photos, an inline, theme-aware <svg> for diagrams. */
  function visual(id) {
    const { h } = use('util');
    const m = media()[id];
    if (!m) return null;
    const label = alt(m);
    if (m.kind === 'webp') {
      return h('img', {
        class: 'k-photo', src: `data:image/webp;base64,${m.data}`, alt: label,
        width: m.w || null, height: m.h || null, loading: 'lazy', decoding: 'async',
      });
    }
    const svg = parseSvg(id, m.data);
    if (!svg) return null;
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('class', 'k-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    svg.setAttribute('focusable', 'false');
    return svg;
  }

  function link(url, label) {
    const { h, sanitizeUrl } = use('util');
    const safe = sanitizeUrl(url);
    return safe ? h('a', { href: safe, target: '_blank', rel: 'noopener noreferrer' }, label) : label;
  }

  function creditLine(id) {
    const m = media()[id];
    if (!m) return null;
    if (!m.credit) return [t('knowledge.ownIllustration')];
    const c = m.credit;
    return [
      `${t('knowledge.photo')}: ${c.author}, `,
      c.licenseUrl ? link(c.licenseUrl, licenseLabel(c.license)) : licenseLabel(c.license),
      ', ',
      link(c.sourceUrl, c.site || 'Wikimedia Commons'),
    ];
  }

  function figure(id) {
    const { h } = use('util');
    const m = media()[id];
    const el = visual(id);
    if (!m || !el) return null;
    return h('figure', { class: ['k-fig', `k-fig-${m.kind}`], dataset: { media: id } },
      h('div', { class: 'k-fig-frame' }, el),
      h('figcaption', { class: 'k-cap' }, creditLine(id)));
  }

  /* Aggregated credits: every photo with its author and licence, every source with the articles that use it. */
  function credits() {
    const images = [];
    let own = 0;
    for (const a of data().articles) {
      for (const id of a.media || []) {
        const m = media()[id];
        if (!m) continue;
        if (!m.credit) {
          own += 1;
          continue;
        }
        const found = images.find((x) => x.id === id);
        if (found) found.articles.push(a.id);
        else images.push({ id, kind: m.kind, ...m.credit, articles: [a.id] });
      }
    }
    const sources = Object.entries(data().sources).map(([id, s]) => ({
      id, ...s, articles: data().articles.filter((a) => (a.sources || []).includes(id)).map((a) => a.id),
    })).filter((s) => s.articles.length);
    return { images, own, sources };
  }

  return { categories, list, get, alt, figure, visual, creditLine, credits, licenseLabel, link };
});

P.define('guides:knowledge', (use) => {
  const { h, clear, fmtDate } = use('util');
  const ui = use('ui');
  const router = use('router');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const kb = () => use('knowledge');
  let filter = 'all';

  function warning(w) {
    return h('div', { class: ['k-warn', `k-warn-${w.level}`], role: 'note' },
      ui.status(w.level, t(`knowledge.levels.${w.level}`)),
      h('p', { class: 'k-warn-text' }, t(w.textKey)));
  }

  function sourceLine(a) {
    return h('div', { class: 'k-sources' },
      h('h4', { class: 'k-label' }, t('knowledge.sourcesLabel')),
      h('p', { class: 'k-src-note' }, t('knowledge.textNote')),
      h('ul', { class: 'k-src-list' }, a.sources.map((s) => h('li', { class: 'k-src' },
        kb().link(s.url, `${s.publisher}: ${s.title}`),
        h('span', { class: 'k-src-meta' }, ` · ${t(`knowledge.lic.${s.license}`)} · ${t('knowledge.retrieved', { date: fmtDate(s.retrieved) })}`)))));
  }

  function articleBody(a, { printable = true } = {}) {
    const figs = a.media.map((m) => kb().figure(m)).filter(Boolean);
    const related = a.related.map((id) => kb().get(id)).filter(Boolean);
    return [
      h('p', { class: 'k-intro' }, t(a.introKey)),
      figs.length ? h('div', { class: ['k-figs', figs.length > 1 && 'k-figs-2'] }, figs) : null,
      h('h4', { class: 'k-label' }, t('knowledge.stepsLabel')),
      h('ol', { class: 'k-steps' }, a.stepKeys.map((k) => h('li', { class: 'k-step' }, t(k)))),
      a.warnings.length ? h('div', { class: 'k-warns', 'aria-label': t('knowledge.safetyLabel'), role: 'group' }, a.warnings.map(warning)) : null,
      related.length && printable ? h('p', { class: 'k-related' },
        h('span', { class: 'k-related-label' }, `${t('knowledge.related')}: `),
        related.map((r, i) => [i ? ', ' : '', h('a', { href: router.href('guides', 'knowledge', r.id), class: 'k-related-link' }, t(r.titleKey))])) : null,
      sourceLine(a),
      printable ? h('div', { class: 'actions-row k-actions' }, ui.button({
        icon: 'printer', variant: 'ghost', size: 'sm', label: t('knowledge.print'),
        attrs: { 'data-print': a.id }, onClick: () => print(a),
      })) : null,
    ];
  }

  function print(a) {
    const panel = document.querySelector('.k-root');
    if (!panel) return;
    const sheet = h('div', { class: 'k-print-sheet' },
      h('p', { class: 'k-print-brand' }, 'PREPPER'),
      h('h2', { class: 'k-print-title' }, t(a.titleKey)),
      articleBody(a, { printable: false }),
      h('p', { class: 'k-print-foot' }, t('knowledge.disclaimer')));
    panel.appendChild(sheet);
    const body = document.body;
    body.classList.add('g-print', 'print-knowledge');
    const done = () => {
      body.classList.remove('g-print', 'print-knowledge');
      sheet.remove();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  function articleAcc(a) {
    const acc = ui.accordion({
      id: `k-${a.id}`, title: t(a.titleKey), icon: a.icon, level: 3, cls: 'k-acc',
      body: () => articleBody(a),
    });
    acc.dataset.article = a.id;
    acc.querySelector('.acc-btn')?.addEventListener('click', () => {
      const open = acc.dataset.open === 'true';
      const target = router.href('guides', 'knowledge', open ? a.id : null);
      if (location.hash !== target) history.replaceState(null, '', target);
    });
    return acc;
  }

  function topicBar(cats, onPick) {
    const btn = (id, label, count) => h('button', {
      type: 'button', class: 'k-chip', 'aria-pressed': String(filter === id), dataset: { cat: id },
      on: { click: () => onPick(id) },
    }, h('span', null, label), count != null ? h('span', { class: 'k-chip-count num' }, String(count)) : null);
    return h('div', { class: 'k-topics', role: 'group', 'aria-label': t('knowledge.filterLabel') },
      btn('all', t('knowledge.all')),
      cats.map((c) => btn(c.id, t(c.labelKey), c.count)));
  }

  function creditsBlock() {
    const c = kb().credits();
    const titleOf = (id) => t(`knowledge.a.${id}.t`);
    return ui.accordion({
      id: 'k-credits', title: t('knowledge.credits.title'), icon: 'library', level: 2, cls: 'k-credits',
      body: () => [
        h('p', { class: 'k-credits-lede' }, t('knowledge.credits.lede')),
        h('h3', { class: 'k-label' }, t('knowledge.credits.images')),
        h('ul', { class: 'k-credit-list' },
          c.images.map((img) => h('li', { class: 'k-credit', dataset: { media: img.id } },
            h('span', { class: 'k-credit-main' }, kb().creditLine(img.id)),
            h('span', { class: 'k-credit-meta' }, t('knowledge.credits.usedIn', { list: img.articles.map(titleOf).join(', ') })))),
          h('li', { class: 'k-credit' }, h('span', { class: 'k-credit-main' }, t('knowledge.credits.own', { count: c.own })))),
        h('h3', { class: 'k-label' }, t('knowledge.credits.sources')),
        h('ul', { class: 'k-credit-list' }, c.sources.map((s) => h('li', { class: 'k-credit' },
          h('span', { class: 'k-credit-main' }, kb().link(s.url, `${s.publisher}: ${s.title}`)),
          h('span', { class: 'k-credit-meta' }, `${t(`knowledge.lic.${s.license}`)} · ${t('knowledge.retrieved', { date: fmtDate(s.retrieved) })} · ${t('knowledge.credits.usedIn', { list: s.articles.map(titleOf).join(', ') })}`)))),
      ],
    });
  }

  function render(panel, param) {
    const cats = kb().categories().filter((c) => c.count);
    const target = param ? kb().get(param) : null;
    if (target) filter = 'all';
    if (filter !== 'all' && !cats.some((c) => c.id === filter)) filter = 'all';
    const root = h('div', { class: 'k-root' });
    const groups = h('div', { class: 'k-groups' });
    const accs = new Map();

    function paint() {
      clear(groups);
      for (const c of cats) {
        if (filter !== 'all' && c.id !== filter) continue;
        const items = kb().list(c.id).map((a) => {
          const acc = articleAcc(a);
          accs.set(a.id, acc);
          return acc;
        });
        groups.appendChild(h('section', { class: 'k-cat', dataset: { cat: c.id }, 'aria-labelledby': `k-cat-${c.id}` },
          h('h2', { class: 'k-cat-title', id: `k-cat-${c.id}` }, ui.icon(c.icon, { size: 20, cls: 'k-cat-icon' }), h('span', null, t(c.labelKey)),
            h('span', { class: 'k-cat-count' }, t('knowledge.count', { count: c.count }))),
          h('div', { class: 'k-accs' }, items)));
      }
    }

    let bar = topicBar(cats, pick);
    function pick(id) {
      filter = id;
      const fresh = topicBar(cats, pick);
      bar.replaceWith(fresh);
      bar = fresh;
      paint();
      bar.querySelector(`[data-cat="${id}"]`)?.focus();
    }

    root.append(
      ui.section({ kicker: t('knowledge.kicker'), title: t('knowledge.title'), lede: t('knowledge.lede'), cls: 'k-head' },
        h('p', { class: 'k-disclaimer' }, ui.icon('info', { size: 16 }), h('span', null, t('knowledge.disclaimer')))),
      bar, groups, creditsBlock());
    paint();
    panel.appendChild(root);

    if (target) {
      const acc = accs.get(target.id);
      if (acc) {
        acc.toggle(true);
        requestAnimationFrame(() => {
          acc.scrollIntoView({ block: 'start' });
          acc.querySelector('.acc-btn')?.focus({ preventScroll: true });
        });
      }
    }
    return null;
  }

  return { render };
});

P.define('boot:knowledge', (use) => ({
  order: 61,
  run() {
    if (!P.has('search')) return;
    const search = use('search');
    const router = use('router');
    const kb = use('knowledge');
    const t = (k, p) => use('i18n').t(k, p);
    search.provider({
      id: 'knowledge-articles',
      order: 42,
      search(q) {
        if (q.trim().length < 2) return [];
        return kb.list().filter((a) => search.matches(q, t(a.titleKey), t(a.introKey), t(`knowledge.cats.${a.cat}`)))
          .map((a) => ({
            title: t(a.titleKey), sub: `${t('knowledge.search.article')} · ${t(`knowledge.cats.${a.cat}`)}`, icon: a.icon,
            go: router.href('guides', 'knowledge', a.id), score: search.rank(q, t(a.titleKey)) + 0.5,
          }))
          .slice(0, 12);
      },
    });
  },
}));
