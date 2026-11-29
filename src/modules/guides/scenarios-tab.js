P.define('guides:scenarios', (use) => {
  const { h, clear, fmtDate } = use('util');
  const ui = use('ui');
  const store = use('store');
  const router = use('router');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const api = () => use('scenarios');
  const lib = () => use('guides:lib');

  const GROUP_ORDER = ['power', 'weather', 'geo', 'hazmat', 'health', 'supply', 'space'];
  let lastParam;

  function progressText(p) {
    return t('guides.scenarios.progress', { done: p.done, total: p.total });
  }

  function bar(done, total, cls) {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return h('span', { class: ['g-bar', cls], 'aria-hidden': 'true' }, h('span', { class: 'g-bar-fill', style: { width: `${pct}%` } }));
  }

  function picker(selected, currentId) {
    const groups = new Map();
    for (const s of api().list()) {
      if (!groups.has(s.hazardGroup)) groups.set(s.hazardGroup, []);
      groups.get(s.hazardGroup).push(s);
    }
    const ordered = [...groups.keys()].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b));
    const state = store.get();
    return h('nav', { class: 'g-picker', 'aria-label': t('guides.scenarios.pickerLabel') },
      ordered.map((g) => h('div', { class: 'g-picker-group' },
        h('p', { class: 'g-picker-head', id: `g-grp-${g}` }, lib().groupLabel(g)),
        h('ul', { class: 'g-picker-list', 'aria-labelledby': `g-grp-${g}` }, groups.get(g).map((s) => {
          const p = api().progress(s.id, state);
          const isCurrent = currentId && api().resilienceId(s.id) === currentId;
          return h('li', null, h('a', {
            class: 'g-pick', href: router.href('guides', 'scenarios', s.id), dataset: { id: s.id },
            'aria-current': s.id === selected ? 'page' : null,
          },
          ui.icon(s.icon, { size: 20, cls: 'g-pick-icon' }),
          h('span', { class: 'g-pick-title' }, t(s.labelKey)),
          isCurrent ? h('span', { class: 'g-pick-badge' }, t('guides.scenarios.currentBadge')) : null,
          h('span', { class: 'g-pick-meta num', dataset: { progress: s.id } }, p.done ? `${p.done}/${p.total}` : String(p.total))));
        })))));
  }

  function intro(currentId) {
    const suggested = api().fromResilience(currentId);
    const sc = suggested ? api().get(suggested) : null;
    return h('div', { class: 'g-intro' },
      ui.section({ kicker: t('guides.scenarios.introKicker'), title: t('guides.scenarios.introTitle'), lede: t('guides.scenarios.introLede') },
        h('ol', { class: 'g-phase-legend' }, api().PHASES.map((p) => h('li', null,
          h('span', { class: 'g-phase-dot', 'aria-hidden': 'true' }),
          h('span', { class: 'g-phase-legend-label' }, lib().phaseLabel(p)),
          h('span', { class: 'g-phase-legend-text' }, t(`guides.phaseHints.${p}`))))),
        sc ? h('div', { class: 'actions-row' }, ui.button({
          icon: sc.icon, variant: 'primary', label: t('guides.scenarios.openCurrent', { title: t(sc.labelKey) }),
          href: router.href('guides', 'scenarios', sc.id),
        })) : null,
        h('p', { class: 'hint g-authority-hint' }, t('guides.scenarios.authorityHint'))));
  }

  function sourceList(sources, id) {
    return h('ul', { class: 'g-src-list', id }, sources.map((src) => lib().sourceItem(src, { h, ui, fmtDate })));
  }

  function stepRow(sc, step, checks, onToggle) {
    const cid = `g-step-${sc.id}-${step.id}`;
    const srcId = `${cid}-src`;
    const done = !!checks[step.id];
    const list = sourceList(step.sources, srcId);
    list.hidden = true;
    const toggle = h('button', {
      type: 'button', class: 'g-src-toggle', 'aria-expanded': 'false', 'aria-controls': srcId,
      on: {
        click: (e) => {
          const open = e.currentTarget.getAttribute('aria-expanded') !== 'true';
          e.currentTarget.setAttribute('aria-expanded', String(open));
          list.hidden = !open;
        },
      },
    }, ui.icon('book-open', { size: 14 }), h('span', null, t('guides.scenarios.sources', { count: step.sources.length })), ui.icon('chevron-down', { size: 14, cls: 'g-src-chev' }));
    const box = h('input', {
      type: 'checkbox', class: 'check g-step-check', id: cid, checked: done, dataset: { step: step.id },
      on: { change: (e) => onToggle(step, e.currentTarget.checked) },
    });
    return h('li', { class: 'g-step', dataset: { done: String(done), step: step.id } },
      box,
      h('div', { class: 'g-step-body' },
        h('label', { class: 'g-step-title', for: cid }, t(step.titleKey)),
        h('p', { class: 'g-step-detail' }, t(step.detailKey)),
        step.sources.length ? toggle : null,
        list));
  }

  function phaseBlock(sc, phase, checks, onToggle) {
    const steps = sc.steps.filter((s) => s.phase === phase);
    const done = steps.filter((s) => checks[s.id]).length;
    const prog = h('span', { class: 'g-phase-prog num', dataset: { phaseProgress: phase } }, steps.length ? t('guides.scenarios.phaseProgress', { done, total: steps.length }) : '');
    return h('li', { class: ['g-phase', !steps.length && 'is-empty', steps.length && done === steps.length && 'is-complete'], dataset: { phase } },
      h('div', { class: 'g-phase-head' },
        h('span', { class: 'g-phase-marker', 'aria-hidden': 'true' }),
        h('h3', { class: 'g-phase-title' }, lib().phaseLabel(phase)),
        prog,
        steps.length ? bar(done, steps.length, 'g-phase-bar') : null),
      steps.length
        ? h('ul', { class: 'g-steps' }, steps.map((st) => stepRow(sc, st, checks, onToggle)))
        : h('p', { class: 'g-phase-empty hint' }, t(phase === 'prepare' ? 'guides.scenarios.emptyPrepare' : 'guides.scenarios.emptyPhase')));
  }

  function currentControl(sc, refresh) {
    const rid = sc.resilience;
    if (!rid) return h('p', { class: 'hint g-current-hint' }, t('guides.scenarios.notInIndex'));
    const isCurrent = store.get().resilience?.scenario === rid;
    if (isCurrent) {
      return h('span', { class: 'g-current' }, ui.icon('circle-check', { size: 18 }), h('span', null, t('guides.scenarios.isCurrent')));
    }
    return ui.button({
      icon: 'target', variant: 'primary', label: t('guides.scenarios.setCurrent'), attrs: { id: 'g-set-current' },
      onClick: () => {
        store.update((s) => {
          s.resilience.scenario = rid;
        });
        ui.toast(t('guides.scenarios.setCurrentDone', { title: t(sc.labelKey) }), 'ok');
        refresh();
      },
    });
  }

  function detail(sc, refreshAll) {
    const checks = lib().checks(store.get(), sc.id);
    const prog = api().progress(sc.id);
    const overall = h('span', { class: 'g-overall-text num' }, progressText(prog));
    const overallBar = bar(prog.done, prog.total, 'g-overall-bar');
    const timeline = h('ol', { class: 'g-timeline' });
    const actions = h('div', { class: 'actions-row g-actions' });

    function paintActions() {
      clear(actions).append(
        currentControl(sc, paintActions),
        ui.button({
          icon: 'rotate-ccw', variant: 'ghost', label: t('guides.scenarios.reset'), attrs: { id: 'g-reset' },
          onClick: async () => {
            const ok = await ui.confirm({ title: t('guides.scenarios.resetTitle'), text: t('guides.scenarios.resetText', { title: t(sc.labelKey) }), confirmLabel: t('guides.scenarios.reset'), danger: true, icon: 'rotate-ccw' });
            if (!ok) return;
            lib().clearChecks(sc.id);
            refreshAll();
          },
        }));
    }

    function onToggle(step, value) {
      lib().setCheck(sc.id, step.id, value);
      const state = store.get();
      const p = api().progress(sc.id, state);
      const row = timeline.querySelector(`.g-step[data-step="${step.id}"]`);
      if (row) row.dataset.done = String(value);
      const ph = p.byPhase[step.phase];
      const block = timeline.querySelector(`.g-phase[data-phase="${step.phase}"]`);
      if (block) {
        block.querySelector('.g-phase-prog').textContent = t('guides.scenarios.phaseProgress', { done: ph.done, total: ph.total });
        block.querySelector('.g-phase-bar .g-bar-fill').style.width = `${Math.round((ph.done / ph.total) * 100)}%`;
        block.classList.toggle('is-complete', ph.done === ph.total);
      }
      overall.textContent = progressText(p);
      overallBar.firstChild.style.width = `${p.total ? Math.round((p.done / p.total) * 100) : 0}%`;
      const meta = document.querySelector(`.g-pick-meta[data-progress="${sc.id}"]`);
      if (meta) meta.textContent = p.done ? `${p.done}/${p.total}` : String(p.total);
    }

    for (const phase of api().PHASES) {
      if (phase === 'prepare' && !sc.phases.prepare.length) continue;
      timeline.appendChild(phaseBlock(sc, phase, checks, onToggle));
    }
    paintActions();

    const related = sc.related.map((id) => api().get(id)).filter(Boolean);
    const kitLabels = sc.kit.map((k) => t(`guides.kit.${k}`));

    return h('article', { class: 'g-article', 'aria-labelledby': 'g-scenario-title', dataset: { scenario: sc.id } },
      h('a', { class: 'g-back', href: router.href('guides', 'scenarios') }, ui.icon('chevron-left', { size: 18 }), h('span', null, t('guides.scenarios.back'))),
      h('header', { class: 'g-head' },
        h('p', { class: 'kicker g-kicker' }, ui.icon(sc.icon, { size: 16 }), h('span', null, lib().groupLabel(sc.hazardGroup))),
        h('h2', { class: 'g-title', id: 'g-scenario-title', tabindex: '-1' }, t(sc.labelKey)),
        h('p', { class: 'g-summary' }, t(sc.summaryKey)),
        h('div', { class: 'g-overall' }, overall, overallBar),
        actions,
        h('p', { class: 'hint g-authority-hint' }, ui.icon('info', { size: 16 }), h('span', null, t('guides.scenarios.authorityHint')))),
      sc.noteKey ? h('aside', { class: 'g-note' },
        h('p', { class: 'g-note-label' }, t('guides.scenarios.noteLabel')),
        h('p', { class: 'g-note-text' }, t(sc.noteKey)),
        sc.noteSources.length ? sourceList(sc.noteSources) : null) : null,
      timeline,
      related.length ? h('section', { class: 'g-related', 'aria-labelledby': 'g-related-title' },
        h('h3', { class: 'g-sub-title', id: 'g-related-title' }, t('guides.scenarios.related')),
        h('ul', { class: 'g-related-list' }, related.map((r) => h('li', null, h('a', { class: 'g-related-link', href: router.href('guides', 'scenarios', r.id) },
          ui.icon(r.icon, { size: 18 }), h('span', null, t(r.labelKey)), ui.icon('arrow-right', { size: 16, cls: 'g-related-go' })))))) : null,
      kitLabels.length ? h('section', { class: 'g-kitlist', 'aria-labelledby': 'g-kit-title' },
        h('h3', { class: 'g-sub-title', id: 'g-kit-title' }, t('guides.scenarios.kit')),
        h('p', { class: 'g-kit-items' }, kitLabels.join(' · ')),
        h('a', { class: 'link g-kit-link', href: router.href('guides', 'checklists') }, t('guides.scenarios.kitLink'))) : null,
      sc.summarySources.length ? h('section', { class: 'g-basis' },
        h('h3', { class: 'g-sub-title' }, t('guides.scenarios.basis')),
        sourceList(sc.summarySources)) : null);
  }

  function render(panel, param) {
    const state = store.get();
    const currentId = state.resilience?.scenario || 'general';
    const sc = param ? api().get(param) : null;
    const root = h('div', { class: 'g-scn', dataset: { selected: sc ? 'true' : 'false' } });

    function paint() {
      clear(root);
      const fresh = store.get().resilience?.scenario || 'general';
      const scenario = sc ? api().get(sc.id) : null;
      root.append(picker(scenario?.id, fresh), h('div', { class: 'g-detail' }, scenario ? detail(scenario, paint) : intro(fresh)));
    }

    if (param && !sc) {
      panel.appendChild(ui.empty({ icon: 'circle-help', title: t('guides.scenarios.unknownTitle'), text: t('guides.scenarios.unknownText'), action: { label: t('guides.scenarios.back'), href: router.href('guides', 'scenarios') } }));
    }
    root.append(picker(sc?.id, currentId), h('div', { class: 'g-detail' }, sc ? detail(sc, paint) : intro(currentId)));
    panel.appendChild(h('div', { class: 'g-scn-wrap' }, root));
    const navigated = lastParam !== undefined && lastParam !== (param || null);
    lastParam = param || null;
    if (sc) {
      document.title = `${t(sc.labelKey)} · PREPPER`;
      const title = root.querySelector('#g-scenario-title');
      if (navigated && title) {
        const top = title.getBoundingClientRect().top;
        if (top < 0 || top > window.innerHeight * 0.6) title.scrollIntoView({ block: 'start', behavior: ui.motionOK() ? 'smooth' : 'auto' });
        title.focus({ preventScroll: true });
      }
    }
    return null;
  }

  return { render };
});
