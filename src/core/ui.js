P.define('ui', (use) => {
  const { h, clear, uid } = use('util');
  const t = (k, p) => use('i18n').t(k, p);
  const ACC_KEY = 'prepper.ui.acc';
  const STATUS_ICON = { ok: 'circle-check', watch: 'eye', warning: 'triangle-alert', critical: 'octagon-alert', unknown: 'circle-help' };
  const LEVELS = Object.keys(STATUS_ICON);

  function motionOK() {
    const pref = use('store').get().settings.motion;
    if (pref === 'reduce') return false;
    if (pref === 'full') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function icon(name, { label, size = 20, cls } = {}) {
    const attrs = { class: ['icon', cls], width: size, height: size, viewBox: '0 0 24 24' };
    if (label) Object.assign(attrs, { role: 'img', 'aria-label': label });
    else Object.assign(attrs, { 'aria-hidden': 'true', focusable: 'false' });
    return h('svg', attrs, label ? h('title', null, label) : null, h('use', { href: `#i-${name}` }));
  }

  function button({ icon: ic, label, variant = 'secondary', iconOnly = false, onClick, href, type = 'button', size, cls, attrs = {}, disabled } = {}) {
    const classes = ['btn', `btn-${variant}`, iconOnly && 'btn-icon', size && `btn-${size}`, cls];
    const base = { class: classes, ...attrs };
    if (iconOnly) Object.assign(base, { 'aria-label': label, title: label });
    const kids = [ic ? icon(ic, { size: size === 'sm' ? 16 : 18 }) : null, iconOnly ? null : h('span', { class: 'btn-label' }, label)];
    if (href) return h('a', { ...base, href, on: onClick ? { click: onClick } : null }, kids);
    return h('button', { ...base, type, disabled, on: onClick ? { click: onClick } : null }, kids);
  }

  function tabs(container, items, activeId, onChange, { labelledBy, label } = {}) {
    const id = uid('tabs-');
    const indicator = h('span', { class: 'tabs-indicator', 'aria-hidden': 'true' });
    const list = h('div', { class: 'tablist', role: 'tablist', 'aria-labelledby': labelledBy || null, 'aria-label': labelledBy ? null : label || null });
    const scroller = h('div', { class: 'tablist-scroll' }, list);
    const panel = h('div', { class: 'tabpanel', role: 'tabpanel', tabindex: '0' });
    const buttons = new Map();
    let active = activeId;

    function moveIndicator() {
      const btn = buttons.get(active);
      if (!btn || !btn.offsetWidth) return;
      indicator.style.width = `${btn.offsetWidth}px`;
      indicator.style.transform = `translateX(${btn.offsetLeft}px)`;
    }

    function select(tabId, { focus = false } = {}) {
      if (!buttons.has(tabId)) return;
      active = tabId;
      for (const [k, b] of buttons) {
        const on = k === tabId;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      }
      const btn = buttons.get(tabId);
      panel.setAttribute('aria-labelledby', btn.id);
      if (focus) btn.focus({ preventScroll: true });
      reveal(btn);
      moveIndicator();
    }

    /* Keep the selected tab inside the visible part of a scrolling strip. */
    function reveal(btn) {
      if (!btn || !scroller.clientWidth || scroller.scrollWidth <= scroller.clientWidth) return;
      const pad = 32;
      const left = btn.offsetLeft;
      const right = left + btn.offsetWidth;
      if (left - pad < scroller.scrollLeft) scroller.scrollLeft = Math.max(0, left - pad);
      else if (right + pad > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right + pad - scroller.clientWidth;
      fade();
    }

    function fade() {
      const max = scroller.scrollWidth - scroller.clientWidth;
      scroller.classList.toggle('is-clipped-start', max > 1 && scroller.scrollLeft > 1);
      scroller.classList.toggle('is-clipped-end', max > 1 && scroller.scrollLeft < max - 1);
    }

    function activate(tabId) {
      if (tabId === active) return;
      select(tabId, { focus: true });
      onChange?.(tabId, panel);
    }

    items.forEach((it) => {
      const b = h('button', {
        class: 'tab', role: 'tab', type: 'button', id: `${id}-${it.id}`, 'aria-controls': `${id}-panel`,
        dataset: { tab: it.id },
        on: { click: () => activate(it.id) },
      }, it.icon ? icon(it.icon, { size: 18 }) : null, h('span', null, it.label));
      buttons.set(it.id, b);
      list.appendChild(b);
    });
    list.appendChild(indicator);
    panel.id = `${id}-panel`;

    list.addEventListener('keydown', (e) => {
      const ids = items.map((i) => i.id);
      const i = ids.indexOf(active);
      let next = null;
      if (e.key === 'ArrowRight') next = ids[(i + 1) % ids.length];
      else if (e.key === 'ArrowLeft') next = ids[(i - 1 + ids.length) % ids.length];
      else if (e.key === 'Home') next = ids[0];
      else if (e.key === 'End') next = ids[ids.length - 1];
      if (next) {
        e.preventDefault();
        activate(next);
      }
    });

    const wrap = h('div', { class: 'tabs' }, h('div', { class: 'tablist-bar' }, scroller), panel);
    container.appendChild(wrap);
    scroller.addEventListener('scroll', fade, { passive: true });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => {
        moveIndicator();
        fade();
      });
      ro.observe(scroller);
      ro.observe(list);
    }
    select(activeId);
    requestAnimationFrame(() => {
      reveal(buttons.get(active));
      moveIndicator();
      fade();
      list.classList.add('is-ready');
    });
    return { el: wrap, list, panel, select: (tabId) => select(tabId), active: () => active };
  }

  function accState() {
    try {
      return JSON.parse(localStorage.getItem(ACC_KEY)) || {};
    } catch {
      return {};
    }
  }

  function rememberAcc(id, open) {
    if (!id) return;
    try {
      const s = accState();
      s[id] = open;
      localStorage.setItem(ACC_KEY, JSON.stringify(s));
    } catch {
      /* remembering is optional */
    }
  }

  function accordion({ id, title, icon: ic, badge, body, open = false, level = 3, cls } = {}) {
    const key = id || uid('acc-');
    const remembered = id ? accState()[id] : undefined;
    let isOpen = remembered ?? open;
    let built = false;
    const btnId = `${key}-btn`;
    const inner = h('div', { class: 'acc-inner' });
    const panel = h('div', { class: 'acc-panel', id: `${key}-panel`, role: 'region', 'aria-labelledby': btnId, hidden: !isOpen });
    panel.appendChild(inner);
    const badgeEl = badge == null ? null : h('span', { class: 'acc-badge' }, badge);
    const btn = h('button', {
      class: 'acc-btn', type: 'button', id: btnId, 'aria-expanded': String(isOpen), 'aria-controls': panel.id,
      on: { click: () => toggle() },
    }, ic ? icon(ic, { size: 20, cls: 'acc-icon' }) : null, h('span', { class: 'acc-title' }, title), badgeEl, icon('chevron-down', { size: 18, cls: 'acc-chevron' }));
    const heading = h(`h${level}`, { class: 'acc-h' }, btn);
    const root = h('div', { class: ['acc', cls], dataset: { open: String(isOpen) } }, heading, panel);

    function build() {
      if (built) return;
      built = true;
      const content = typeof body === 'function' ? body() : body;
      if (content != null) inner.append(...(Array.isArray(content) ? content.flat(Infinity) : [content]).filter((c) => c != null && c !== false && c !== true));
    }

    function toggle(force) {
      const next = force ?? !isOpen;
      if (next === isOpen) return;
      isOpen = next;
      btn.setAttribute('aria-expanded', String(next));
      root.dataset.open = String(next);
      rememberAcc(id, next);
      const anim = motionOK() && typeof panel.animate === 'function';
      const opts = { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' };
      if (next) {
        build();
        panel.hidden = false;
        if (anim) panel.animate([{ height: '0px', opacity: 0 }, { height: `${panel.scrollHeight}px`, opacity: 1 }], opts);
      } else if (anim) {
        const a = panel.animate([{ height: `${panel.scrollHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], opts);
        a.onfinish = () => {
          if (!isOpen) panel.hidden = true;
        };
      } else {
        panel.hidden = true;
      }
    }

    if (isOpen) build();
    root.toggle = toggle;
    return root;
  }

  function modal({ title, body, actions = [], size = 'md', onClose, lede } = {}) {
    const titleId = uid('dlg-');
    const opener = document.activeElement;
    const dlg = h('dialog', { class: ['modal', `modal-${size}`], 'aria-labelledby': titleId, dataset: { route: location.hash } });
    let closed = false;

    function close(result) {
      if (closed) return;
      closed = true;
      if (dlg.open) dlg.close();
      dlg.remove();
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
      onClose?.(result);
    }

    const closeBtn = button({ icon: 'x', label: t('common.actions.close'), variant: 'ghost', iconOnly: true, onClick: () => close(), cls: 'modal-close' });
    const content = typeof body === 'function' ? body(close) : body;
    const footer = actions.length
      ? h('div', { class: 'modal-actions' }, actions.map((a) => {
        const b = button({
          icon: a.icon, label: a.label, variant: a.variant || 'secondary',
          onClick: async () => {
            const keep = a.onClick ? await a.onClick(close) : undefined;
            if (keep !== false) close(a.value);
          },
        });
        if (a.autofocus) b.setAttribute('autofocus', '');
        return b;
      }))
      : null;

    dlg.append(...[
      h('div', { class: 'modal-head' }, h('h2', { class: 'modal-title', id: titleId }, title), closeBtn),
      lede ? h('p', { class: 'modal-lede' }, lede) : null,
      h('div', { class: 'modal-body' }, content),
      footer,
    ].filter(Boolean));
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) close();
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    const auto = dlg.querySelector('[autofocus]');
    if (auto) auto.focus();
    return close;
  }

  function confirm({ title, text, confirmLabel, cancelLabel, danger = false, icon: ic } = {}) {
    return new Promise((resolve) => {
      let answer = false;
      modal({
        title,
        body: h('p', { class: 'modal-text' }, text),
        size: 'sm',
        actions: [
          { label: cancelLabel || t('common.actions.cancel'), variant: 'ghost' },
          { label: confirmLabel || t('common.actions.confirm'), icon: ic, variant: danger ? 'danger' : 'primary', autofocus: !danger, onClick: () => { answer = true; } },
        ],
        onClose: () => resolve(answer),
      });
    });
  }

  function toastRegion() {
    let r = document.getElementById('toasts');
    if (!r) {
      r = h('div', { id: 'toasts', class: 'toasts', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(r);
    }
    return r;
  }

  const liveToasts = new Map();

  function toast(msg, level = 'ok', { timeout = 4200, action } = {}) {
    const lvl = LEVELS.includes(level) ? level : 'unknown';
    const dedupeKey = typeof msg === 'string' && !action ? `${lvl}|${msg}` : null;
    const existing = dedupeKey ? liveToasts.get(dedupeKey) : null;
    if (existing) {
      existing.restart();
      return existing.dismiss;
    }
    let timer = null;
    const el = h('div', { class: ['toast', `toast-${lvl}`] },
      icon(STATUS_ICON[lvl], { size: 18 }),
      h('span', { class: 'toast-msg' }, msg),
      action ? button({ label: action.label, variant: 'ghost', size: 'sm', onClick: () => { action.onClick(); dismiss(); } }) : null,
      button({ icon: 'x', label: t('common.actions.dismiss'), variant: 'ghost', iconOnly: true, size: 'sm', onClick: () => dismiss() }));
    function dismiss() {
      clearTimeout(timer);
      if (dedupeKey && liveToasts.get(dedupeKey)?.dismiss === dismiss) liveToasts.delete(dedupeKey);
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), motionOK() ? 200 : 0);
    }
    function restart() {
      clearTimeout(timer);
      if (timeout) timer = setTimeout(dismiss, timeout);
    }
    toastRegion().appendChild(el);
    if (dedupeKey) liveToasts.set(dedupeKey, { dismiss, restart });
    restart();
    return dismiss;
  }

  function status(level, label) {
    const lvl = LEVELS.includes(level) ? level : 'unknown';
    return h('span', { class: ['status', `status-${lvl}`] }, icon(STATUS_ICON[lvl], { size: 16 }), h('span', null, label ?? t(`common.status.${lvl}`)));
  }

  function ring(el, value, { label = '', size = 128, stroke = 10, status: lvl, sub } = {}) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const gid = uid('rg-');
    const track = h('circle', { class: 'ring-track', cx: size / 2, cy: size / 2, r, 'stroke-width': stroke, stroke: `url(#${gid})` });
    const arc = h('circle', {
      class: 'ring-arc', cx: size / 2, cy: size / 2, r, 'stroke-width': stroke,
      'stroke-dasharray': c.toFixed(2), 'stroke-dashoffset': c.toFixed(2), transform: `rotate(-90 ${size / 2} ${size / 2})`,
    });
    const defs = h('defs', null, h('linearGradient', { id: gid, x1: '0', y1: '0', x2: '1', y2: '1' },
      h('stop', { offset: '0', 'stop-color': 'var(--surface-2)' }),
      h('stop', { offset: '1', 'stop-color': 'var(--line)' })));
    const valueEl = h('span', { class: 'ring-value' });
    const wrap = h('div', { class: ['ring', lvl && `ring-${lvl}`], role: 'img', style: { '--ring-size': `${size}px` } },
      h('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, defs, track, arc),
      h('div', { class: 'ring-center' }, valueEl, label ? h('span', { class: 'ring-label' }, label) : null, sub ? h('span', { class: 'ring-sub' }, sub) : null));
    clear(el).appendChild(wrap);

    function update(v, newStatus) {
      const known = v != null && !Number.isNaN(Number(v));
      const pct = known ? Math.max(0, Math.min(100, Number(v))) : 0;
      valueEl.textContent = known ? String(Math.round(pct)) : '–';
      wrap.setAttribute('aria-label', `${label ? label + ': ' : ''}${known ? Math.round(pct) + ' / 100' : t('common.status.unknown')}`);
      if (newStatus) wrap.className = `ring ring-${newStatus}`;
      const offset = (c * (1 - pct / 100)).toFixed(2);
      if (motionOK()) requestAnimationFrame(() => requestAnimationFrame(() => arc.setAttribute('stroke-dashoffset', offset)));
      else arc.setAttribute('stroke-dashoffset', offset);
    }
    update(value);
    return { el: wrap, update };
  }

  function kpi({ icon: ic, label, value, unit, sub, status: lvl, href, onClick } = {}) {
    const tag = href ? 'a' : onClick ? 'button' : 'div';
    const attrs = { class: ['kpi', (href || onClick) && 'kpi-link', lvl && `kpi-${lvl}`] };
    if (href) attrs.href = href;
    if (onClick) Object.assign(attrs, { type: 'button', on: { click: onClick } });
    return h(tag, attrs,
      h('span', { class: 'kpi-head' }, ic ? icon(ic, { size: 18, cls: 'kpi-icon' }) : null, h('span', { class: 'kpi-label' }, label)),
      h('span', { class: 'kpi-figure' }, h('span', { class: 'kpi-value' }, value ?? '–'), unit ? h('span', { class: 'kpi-unit' }, unit) : null),
      sub ? h('span', { class: 'kpi-sub' }, sub) : null,
      lvl ? status(lvl) : null,
      href || onClick ? icon('arrow-right', { size: 18, cls: 'kpi-go' }) : null);
  }

  /* level: heading level of the title; 2 when the empty state stands directly under the page title. */
  function empty({ icon: ic = 'circle-dot', title, text, action, level = 3 } = {}) {
    let act = null;
    if (action instanceof Node) act = action;
    else if (action) act = button({ variant: 'secondary', ...action });
    return h('div', { class: 'empty' },
      h('span', { class: 'empty-icon' }, icon(ic, { size: 28 })),
      h('div', { class: 'empty-body' },
        title ? h(`h${level}`, { class: 'empty-title' }, title) : null,
        text ? h('p', { class: 'empty-text' }, text) : null,
        act ? h('div', { class: 'empty-action' }, act) : null));
  }

  function field({ label, type = 'text', value, options = [], onInput, hint, id, name, min, max, step, placeholder, required, autocomplete, attrs = {} } = {}) {
    const fid = id || uid('f-');
    const hintId = hint ? `${fid}-hint` : null;
    const common = { id: fid, name: name || fid, 'aria-describedby': hintId, required, ...attrs };
    let control;
    const emit = (e) => {
      if (!onInput) return;
      const el = e.currentTarget;
      let v = el.value;
      if (type === 'checkbox' || type === 'toggle') v = el.checked;
      else if ((type === 'number' || type === 'range') && v !== '') v = Number(v);
      else if (type === 'number' && v === '') v = null;
      onInput(v, e);
    };
    if (type === 'select') {
      control = h('select', { ...common, class: 'select', on: { change: emit } },
        options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o.value, o.label];
          return h('option', { value: v ?? '', selected: String(v ?? '') === String(value ?? '') }, l);
        }));
    } else if (type === 'textarea') {
      control = h('textarea', { ...common, class: 'input textarea', placeholder, rows: attrs.rows || 4, value: value ?? '', on: { input: emit } });
    } else if (type === 'checkbox' || type === 'toggle') {
      control = h('input', { ...common, type: 'checkbox', class: type === 'toggle' ? 'switch' : 'check', role: type === 'toggle' ? 'switch' : null, checked: !!value, on: { change: emit } });
      return h('div', { class: ['field', 'field-inline', `field-${type}`] },
        control, h('label', { for: fid }, label), hint ? h('p', { class: 'hint', id: hintId }, hint) : null);
    } else {
      control = h('input', { ...common, type, class: type === 'range' ? 'range' : 'input', value: value ?? '', min, max, step, placeholder, autocomplete, on: { input: emit } });
    }
    const wrap = h('div', { class: ['field', `field-${type}`] }, h('label', { for: fid, class: 'label' }, label), control, hint ? h('p', { class: 'hint', id: hintId }, hint) : null);
    return wrap;
  }

  function externalLink(url, label, { cls } = {}) {
    const safe = use('util').sanitizeUrl(url);
    if (!safe) return h('span', { class: cls }, label);
    return h('a', { class: ['ext', cls], href: safe, target: '_blank', rel: 'noopener noreferrer' }, label, icon('arrow-up-right', { size: 14, cls: 'ext-icon' }));
  }

  function howContent({ formula = [], inputs = [], sources = [] } = {}) {
    return [
      formula.length ? h('div', { class: 'how-block' }, h('p', { class: 'how-label' }, t('common.how.formula')), h('ol', { class: 'how-formula' }, formula.map((f) => h('li', null, f)))) : null,
      inputs.length ? h('div', { class: 'how-block' }, h('p', { class: 'how-label' }, t('common.how.inputs')),
        h('table', { class: 'how-inputs' }, h('tbody', null, inputs.map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', null, v)))))) : null,
      sources.length ? h('div', { class: 'how-block' }, h('p', { class: 'how-label' }, t('common.how.sources')),
        h('ul', { class: 'how-sources' }, sources.map((s) => h('li', null, externalLink(s.url, s.title))))) : null,
    ].filter(Boolean);
  }

  /* Level 3 by default: a block title is h2, so an h3 never skips a level (axe heading-order). */
  function howCalculated({ formula = [], inputs = [], sources = [], title, id, level = 3 } = {}) {
    return accordion({
      id, title: title || t('common.howCalculated'), icon: 'scale', cls: 'how', level,
      body: () => howContent({ formula, inputs, sources }),
    });
  }

  /* Static variant for use inside an accordion (nesting depth stays at two). */
  function howBlock({ formula = [], inputs = [], sources = [], title, id } = {}) {
    const kids = howContent({ formula, inputs, sources });
    const kid = uid('how-');
    return h('section', { class: 'how-static', id: id || null, 'aria-labelledby': kid },
      h('p', { class: 'how-static-kicker', id: kid }, icon('scale', { size: 16, cls: 'how-static-icon' }), h('span', null, title || t('common.howCalculated'))),
      kids);
  }

  function sourceLine({ source, url, fetchedAt } = {}) {
    const util = use('util');
    return h('p', { class: 'source-line' },
      h('span', { class: 'source-label' }, t('common.source')), ' ',
      url ? externalLink(url, source) : h('span', null, source),
      fetchedAt ? h('span', { class: 'source-age' }, ' · ', t('common.time.updated', { age: util.fmtAge(fetchedAt) })) : null);
  }

  function section({ title, lede, kicker, cls } = {}, ...children) {
    return h('section', { class: ['block', cls] },
      kicker ? h('p', { class: 'kicker' }, kicker) : null,
      title ? h('h2', { class: 'block-title' }, title) : null,
      lede ? h('p', { class: 'block-lede' }, lede) : null,
      children);
  }

  return {
    icon, button, tabs, accordion, modal, confirm, toast, status, ring, kpi, empty, field,
    howCalculated, howBlock, sourceLine, externalLink, section, motionOK, STATUS_ICON,
  };
});
