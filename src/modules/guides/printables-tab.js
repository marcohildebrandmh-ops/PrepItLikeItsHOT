P.define('guides:printables', (use) => {
  const { h, clear, fmtDate, todayISO } = use('util');
  const ui = use('ui');
  const store = use('store');
  const router = use('router');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);
  const lib = () => use('guides:lib');
  const api = () => use('scenarios');
  const SHEETS = ['card', 'checklist', 'plan'];
  let checklistScenario = null;

  function doPrint(kind) {
    const body = document.body;
    SHEETS.forEach((s) => body.classList.remove(`print-${s}`));
    body.classList.add('g-print', `print-${kind}`);
    const done = () => {
      body.classList.remove('g-print', `print-${kind}`);
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  const lines = (n, cls = 'g-line') => Array.from({ length: n }, () => h('span', { class: cls, 'aria-hidden': 'true' }));
  const box = () => h('span', { class: 'g-box', 'aria-hidden': 'true' });

  function sheetHead(title, sub) {
    return h('header', { class: 'g-sheet-head' },
      h('p', { class: 'g-sheet-brand' }, 'PREPPER'),
      h('h3', { class: 'g-sheet-title' }, title),
      sub ? h('p', { class: 'g-sheet-sub' }, sub) : null);
  }

  function field(label, value, n = 1) {
    return h('div', { class: 'g-field' },
      h('p', { class: 'g-field-label' }, label),
      value ? h('p', { class: 'g-field-value' }, value) : h('div', { class: 'g-field-lines' }, lines(n)));
  }

  function numbersBlock(state) {
    const em = lib().emergencyRows(state);
    const rows = em.rows.length ? em.rows : [{ number: '112', label: t('guides.print.numbersFallback') }];
    return h('div', { class: 'g-card-sec g-card-numbers' },
      h('p', { class: 'g-card-label' }, em.country ? t('guides.print.numbersFor', { country: lib().countryName(em.country) }) : t('guides.print.numbers')),
      h('table', { class: 'g-card-table' }, h('tbody', null, rows.map((r) => h('tr', null,
        h('td', { class: 'g-card-num num' }, r.number),
        h('td', null, r.label))))),
      em.known ? null : h('p', { class: 'g-card-note' }, t('guides.print.numbersNote')));
  }

  const kindLabel = (k) => t(`guides.print.pointKinds.${k}`);

  function cardSheet(state) {
    const members = (state.household?.members || []).filter((m) => (m.name || '').trim());
    const needs = (state.household?.members || []).filter((m) => (m.needs || '').trim());
    const points = state.plan?.meetingPoints || [];
    const contacts = state.plan?.contacts || [];
    const outside = contacts.filter((c) => c.outOfArea);
    const local = contacts.filter((c) => !c.outOfArea);
    const contactRows = (list) => list.map((c) => h('tr', null,
      h('td', null, c.name || '', c.relation ? h('span', { class: 'g-card-rel' }, ` (${c.relation})`) : null),
      h('td', { class: 'num' }, c.phone || '')));

    return h('div', { class: 'g-sheet g-sheet-card', dataset: { sheet: 'card' } },
      h('div', { class: 'g-card' },
        sheetHead(t('guides.print.cardTitle'), members.length ? members.map((m) => m.name.trim()).join(', ') : null),
        numbersBlock(state),
        h('div', { class: 'g-card-sec' },
          h('p', { class: 'g-card-label' }, t('guides.print.meetingPoints')),
          points.length
            ? h('ul', { class: 'g-card-list' }, points.map((p) => h('li', null, h('strong', null, `${kindLabel(p.kind || 'near')}: `), [p.label, p.address].filter(Boolean).join(', '))))
            : h('div', { class: 'g-card-blank' },
              ['near', 'outside', 'out-of-area'].map((k) => h('p', { class: 'g-card-fill' }, h('strong', null, `${kindLabel(k)}: `), h('span', { class: 'g-line g-line-inline', 'aria-hidden': 'true' }))))),
        h('div', { class: 'g-card-sec' },
          h('p', { class: 'g-card-label' }, t('guides.print.contacts')),
          local.length ? h('table', { class: 'g-card-table' }, h('tbody', null, contactRows(local))) : h('div', { class: 'g-field-lines' }, lines(2))),
        h('div', { class: 'g-card-sec' },
          h('p', { class: 'g-card-label' }, t('guides.print.outOfArea')),
          outside.length ? h('table', { class: 'g-card-table' }, h('tbody', null, contactRows(outside))) : h('div', { class: 'g-field-lines' }, lines(1))),
        h('div', { class: 'g-card-sec' },
          h('p', { class: 'g-card-label' }, t('guides.print.medical')),
          needs.length
            ? h('ul', { class: 'g-card-list' }, needs.map((m) => h('li', null, m.name?.trim() ? h('strong', null, `${m.name.trim()}: `) : null, m.needs.trim())))
            : h('div', { class: 'g-field-lines' }, lines(2))),
        h('p', { class: 'g-card-foot' }, t('guides.print.updated', { date: fmtDate(todayISO()) }))));
  }

  function checklistSheet(state, scenarioId) {
    const own = lib().kitCountry(state);
    const c = lib().official().countries[own.code];
    const kit = c.kit || [];
    const sc = api().get(scenarioId);
    const steps = sc ? sc.steps.filter((s) => ['min10', 'h24', 'h72'].includes(s.phase)) : [];
    const checks = sc ? lib().checks(state, sc.id) : {};
    return h('div', { class: 'g-sheet g-sheet-checklist', dataset: { sheet: 'checklist' } },
      sheetHead(t('guides.print.checklistTitle'), t('guides.print.checklistSub', { authority: c.authority?.name || lib().countryName(own.code) })),
      h('ul', { class: 'g-print-kit' }, kit.map((k) => {
        const st = lib().kitStatus(state, k);
        return h('li', { class: st.ready ? 'is-ready' : null }, box(), h('span', null, t(`guides.kit.${k}`)),
          st.ready ? h('span', { class: 'g-print-have' }, t('guides.print.have')) : null);
      })),
      sc ? h('div', { class: 'g-print-scn' },
        h('h4', { class: 'g-print-h' }, t('guides.print.firstHours', { title: t(sc.labelKey) })),
        ['min10', 'h24', 'h72'].map((phase) => {
          const list = steps.filter((s) => s.phase === phase);
          if (!list.length) return null;
          return h('div', { class: 'g-print-phase' },
            h('p', { class: 'g-print-phase-label' }, lib().phaseLabel(phase)),
            h('ul', { class: 'g-print-steps' }, list.map((s) => h('li', { class: checks[s.id] ? 'is-ready' : null }, box(),
              h('span', null, h('strong', null, t(s.titleKey)), ' ', h('span', { class: 'g-print-detail' }, t(s.detailKey)))))));
        })) : null,
      h('p', { class: 'g-card-foot' }, t('guides.print.updated', { date: fmtDate(todayISO()) })));
  }

  function planSheet(state) {
    const members = state.household?.members || [];
    const pets = state.household?.pets || [];
    const points = state.plan?.meetingPoints || [];
    const contacts = state.plan?.contacts || [];
    const checks = state.plan?.checks || {};
    const cc = state.settings?.country;
    const channels = cc ? lib().official().countries?.[cc]?.warningChannels : null;
    const ageLabel = (a) => (i18n.has(`guides.print.age.${a}`) ? t(`guides.print.age.${a}`) : '');
    return h('div', { class: 'g-sheet g-sheet-plan', dataset: { sheet: 'plan' } },
      sheetHead(t('guides.print.planTitle'), t('guides.print.planSub')),
      h('div', { class: 'g-plan-grid' },
        h('section', { class: 'g-plan-sec' },
          h('h4', { class: 'g-print-h' }, t('guides.print.household')),
          members.length
            ? h('table', { class: 'g-card-table' }, h('tbody', null, members.map((m, i) => h('tr', null,
              h('td', null, (m.name || '').trim() || t('guides.print.person', { n: i + 1 })),
              h('td', null, ageLabel(m.ageGroup)),
              h('td', null, (m.needs || '').trim())))))
            : h('div', { class: 'g-field-lines' }, lines(4)),
          pets.length ? h('p', { class: 'g-plan-pets' }, h('strong', null, `${t('guides.print.pets')}: `), pets.map((p) => `${p.count || 1} × ${t(`guides.print.petKinds.${p.kind || 'other'}`)}`).join(', ')) : null),
        h('section', { class: 'g-plan-sec' },
          h('h4', { class: 'g-print-h' }, t('guides.print.meetingPoints')),
          ['near', 'outside', 'out-of-area'].map((k) => {
            const p = points.find((x) => (x.kind || 'near') === k);
            return field(kindLabel(k), p ? [p.label, p.address].filter(Boolean).join(', ') : null);
          })),
        h('section', { class: 'g-plan-sec' },
          h('h4', { class: 'g-print-h' }, t('guides.print.contacts')),
          contacts.length
            ? h('table', { class: 'g-card-table' }, h('tbody', null, contacts.map((c) => h('tr', null,
              h('td', null, c.name || ''), h('td', null, c.relation || ''), h('td', { class: 'num' }, c.phone || ''),
              h('td', null, c.outOfArea ? t('guides.print.outOfAreaShort') : '')))))
            : h('div', { class: 'g-field-lines' }, lines(4))),
        h('section', { class: 'g-plan-sec' },
          h('h4', { class: 'g-print-h' }, t('guides.print.warnings')),
          h('p', null, channels?.length ? lib().channelList(channels) : t('guides.print.warningsBlank')),
          field(t('guides.print.radioStation'), null)),
        h('section', { class: 'g-plan-sec' },
          h('h4', { class: 'g-print-h' }, t('guides.print.utilities')),
          h('p', { class: 'g-card-note' }, t('guides.print.utilitiesHint')),
          field(t('guides.print.gas'), null), field(t('guides.print.power'), null), field(t('guides.print.water'), null)),
        h('section', { class: 'g-plan-sec' },
          h('h4', { class: 'g-print-h' }, t('guides.print.storage')),
          field(t('guides.print.storeKit'), null), field(t('guides.print.storeDocs'), null), field(t('guides.print.storeFirstAid'), null)),
        h('section', { class: 'g-plan-sec g-plan-wide' },
          h('h4', { class: 'g-print-h' }, t('guides.print.checksTitle')),
          h('ul', { class: 'g-print-kit g-print-checks' }, Object.keys(checks).map((k) => h('li', { class: checks[k] ? 'is-ready' : null }, box(),
            h('span', null, i18n.has(`guides.print.checks.${k}`) ? t(`guides.print.checks.${k}`) : k))))),
        h('section', { class: 'g-plan-sec g-plan-wide' },
          h('h4', { class: 'g-print-h' }, t('guides.print.notes')),
          (state.plan?.notes || '').trim() ? h('p', { class: 'g-plan-notes' }, state.plan.notes.trim()) : h('div', { class: 'g-field-lines' }, lines(4)))),
      h('p', { class: 'g-card-foot' }, t('guides.print.updated', { date: fmtDate(todayISO()) })));
  }

  function printable(kind, { title, lede, controls, sheet }) {
    return h('section', { class: ['block', 'g-printable'], dataset: { printable: kind }, 'aria-labelledby': `g-pr-${kind}` },
      h('div', { class: 'g-printable-head' },
        h('div', null,
          h('h2', { class: 'block-title', id: `g-pr-${kind}` }, title),
          h('p', { class: 'block-lede' }, lede)),
        h('div', { class: 'actions-row g-printable-actions' }, controls,
          ui.button({ icon: 'printer', variant: 'primary', label: t('guides.print.printButton'), attrs: { id: `g-print-${kind}`, 'aria-describedby': `g-pr-${kind}` }, onClick: () => doPrint(kind) }))),
      h('div', { class: 'g-sheet-frame' }, sheet));
  }

  function render(panel) {
    const state = store.get();
    const fallbackId = api().fromResilience(state.resilience?.scenario) || 'blackout';
    if (!checklistScenario || !api().get(checklistScenario)) checklistScenario = fallbackId;
    const missingPlan = !(state.plan?.contacts?.length || state.plan?.meetingPoints?.length || state.household?.members?.length);

    const checklistSlot = h('div', { class: 'g-sheet-slot' }, checklistSheet(state, checklistScenario));
    const select = h('select', {
      id: 'g-print-scenario', class: 'select',
      on: {
        change: (e) => {
          checklistScenario = e.currentTarget.value;
          clear(checklistSlot).appendChild(checklistSheet(store.get(), checklistScenario));
        },
      },
    }, api().list().map((s) => h('option', { value: s.id, selected: s.id === checklistScenario }, t(s.labelKey))));

    if (missingPlan) {
      panel.append(h('p', { class: 'hint g-print-hint' }, ui.icon('info', { size: 16 }), h('span', null, t('guides.print.emptyHint'), ' ',
        h('a', { class: 'link', href: router.href('plan') }, t('guides.print.openPlan')))));
    }
    panel.append(
      h('div', { class: 'g-printables' },
        printable('card', { title: t('guides.print.cardTitle'), lede: t('guides.print.cardLede'), sheet: cardSheet(state) }),
        printable('checklist', {
          title: t('guides.print.checklistTitle'), lede: t('guides.print.checklistLede'),
          controls: h('div', { class: 'field g-print-select' }, h('label', { class: 'label', for: 'g-print-scenario' }, t('guides.print.scenarioLabel')), select),
          sheet: checklistSlot,
        }),
        printable('plan', { title: t('guides.print.planTitle'), lede: t('guides.print.planLede'), sheet: planSheet(state) })));
    return () => {
      document.body.classList.remove('g-print', ...SHEETS.map((s) => `print-${s}`));
    };
  }

  return { render };
});
