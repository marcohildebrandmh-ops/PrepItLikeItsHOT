P.define('pwa', (use) => {
  const { h, clear } = use('util');
  const events = use('events');
  const store = () => use('store');
  const ui = () => use('ui');
  const i18n = () => use('i18n');
  const t = (k, p) => i18n().t(k, p);
  const LS_KEY = 'prepper.pwa';
  const SLOT_ID = 'pwa-slot';

  let deferredPrompt = null;
  let registration = null;
  let waitingWorker = null;
  let reloadOnChange = false;
  let updateHidden = false;
  let slotObserver = null;
  let lastUpdateCheck = 0;

  const swSupported = () => 'serviceWorker' in navigator && /^https?:$/.test(location.protocol) && window.isSecureContext !== false;

  function local() {
    try {
      return JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function setLocal(patch) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ ...local(), ...patch }));
    } catch {
      /* the preference is only remembered for this session */
    }
  }

  function isStandalone() {
    if (navigator.standalone === true) return true;
    return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']
      .some((m) => window.matchMedia?.(`(display-mode: ${m})`).matches);
  }

  // iPadOS 13+ reports a desktop Mac user agent; touch support tells them apart.
  function isIOS() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }

  // After the user accepts the browser prompt the app is installing but not yet standalone.
  let installAccepted = false;

  function installState() {
    if (isStandalone()) return 'installed';
    if (installAccepted) return 'installing';
    if (deferredPrompt) return 'available';
    if (isIOS()) return 'ios';
    return 'unsupported';
  }

  async function promptInstall() {
    if (!deferredPrompt) return installState() === 'installed' ? 'installed' : 'unavailable';
    const evt = deferredPrompt;
    deferredPrompt = null;
    try {
      await evt.prompt();
      const choice = await evt.userChoice;
      if (choice?.outcome === 'accepted') installAccepted = true;
      events.emit('pwa:change', { install: installState() });
      return choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      return 'unavailable';
    }
  }

  async function persisted() {
    try {
      return navigator.storage?.persisted ? await navigator.storage.persisted() : null;
    } catch {
      return null;
    }
  }

  async function persist() {
    if (!navigator.storage?.persist) return null;
    let granted = false;
    try {
      granted = await navigator.storage.persist();
    } catch {
      granted = false;
    }
    store().update((s) => {
      s.settings.persistRequested = true;
    });
    return granted;
  }

  async function estimate() {
    if (!navigator.storage?.estimate) return null;
    try {
      const { usage = null, quota = null } = await navigator.storage.estimate();
      return { usage, quota, persisted: await persisted() };
    } catch {
      return null;
    }
  }

  function backupNow() {
    const data = store().exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const name = `prepper-backup-${use('util').todayISO()}.json`;
    const a = h('a', { href: url, download: name, hidden: true });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const at = new Date().toISOString();
    setLocal({ lastBackupAt: at });
    events.emit('pwa:change', { backupAt: at });
    return { fileName: name, at };
  }

  function lastBackup() {
    return local().lastBackupAt || null;
  }

  async function directStats() {
    if (!('caches' in window)) return null;
    const stats = {};
    for (const name of await caches.keys()) {
      if (!name.startsWith('prepper-')) continue;
      stats[name] = (await (await caches.open(name)).keys()).length;
    }
    return stats;
  }

  function cacheStats() {
    const ctrl = navigator.serviceWorker?.controller;
    if (!ctrl) return directStats().catch(() => null);
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      const timer = setTimeout(() => resolve(directStats().catch(() => null)), 2000);
      ch.port1.onmessage = (e) => {
        clearTimeout(timer);
        resolve(e.data?.stats || null);
      };
      ctrl.postMessage({ type: 'CACHE_STATS' }, [ch.port2]);
    });
  }

  function storageWarning() {
    return t('pwa.ios.eviction');
  }

  /* status line slot below the alert banner */

  function slot() {
    let el = document.getElementById(SLOT_ID);
    if (el) return el;
    const anchor = document.getElementById('alert-slot');
    if (!anchor) return null;
    el = h('div', { id: SLOT_ID, class: 'pwa-slot' });
    anchor.after(el);
    return el;
  }

  function renderSlot() {
    const el = slot();
    if (!el) return;
    clear(el);
    if (waitingWorker && !updateHidden) el.appendChild(updateBar());
    if (navigator.onLine === false) el.appendChild(offlineLine());
    if (installState() === 'ios' && !local().iosHintDismissed) el.appendChild(iosHint());
  }

  function offlineLine() {
    return h('p', { class: 'pwa-line pwa-offline', role: 'status' },
      ui().icon('cloud-off', { size: 16 }), h('span', null, t('pwa.offline.line')));
  }

  function updateBar() {
    return h('div', { class: 'pwa-line pwa-update', role: 'status', id: 'pwa-update' },
      ui().icon('refresh-cw', { size: 16 }),
      h('span', { class: 'pwa-line-text' }, t('pwa.update.text')),
      h('span', { class: 'pwa-line-actions' },
        ui().button({ label: t('pwa.update.reload'), variant: 'primary', size: 'sm', attrs: { id: 'pwa-reload' }, onClick: applyUpdate }),
        ui().button({
          icon: 'x', label: t('pwa.update.dismiss'), iconOnly: true, variant: 'ghost', size: 'sm',
          onClick: () => {
            updateHidden = true;
            renderSlot();
          },
        })));
  }

  function iosHint() {
    const dismiss = () => {
      setLocal({ iosHintDismissed: new Date().toISOString() });
      renderSlot();
    };
    return h('aside', { class: 'pwa-hint', 'aria-labelledby': 'pwa-hint-title' },
      ui().icon('share', { size: 20, cls: 'pwa-hint-icon' }),
      h('div', { class: 'pwa-hint-body' },
        h('p', { class: 'pwa-hint-title', id: 'pwa-hint-title' }, t('pwa.ios.title')),
        h('p', null, t('pwa.ios.steps')),
        h('p', { class: 'hint' }, t('pwa.ios.eviction'))),
      ui().button({ label: t('pwa.ios.dismiss'), variant: 'secondary', size: 'sm', attrs: { 'aria-describedby': 'pwa-hint-title' }, onClick: dismiss }));
  }

  function applyUpdate() {
    const w = waitingWorker || registration?.waiting;
    if (!w) {
      location.reload();
      return;
    }
    reloadOnChange = true;
    w.postMessage({ type: 'SKIP_WAITING' });
  }

  function setWaiting(worker) {
    if (!worker || !navigator.serviceWorker.controller) return;
    waitingWorker = worker;
    updateHidden = false;
    renderSlot();
    events.emit('pwa:change', { update: true });
  }

  function trackInstalling(reg) {
    const w = reg.installing;
    if (!w) return;
    w.addEventListener('statechange', () => {
      if (w.state === 'installed') setWaiting(w);
      if (w.state === 'activated') events.emit('pwa:change', { offline: true });
    });
  }

  function checkForUpdate() {
    if (!registration || Date.now() - lastUpdateCheck < 30 * 60 * 1000) return;
    lastUpdateCheck = Date.now();
    registration.update().catch(() => {});
  }

  async function registerWorker() {
    if (!swSupported()) return;
    const sw = navigator.serviceWorker;
    sw.addEventListener('controllerchange', () => {
      if (!reloadOnChange) return;
      reloadOnChange = false;
      location.reload();
    });
    try {
      registration = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' });
    } catch {
      return;
    }
    if (!registration) return;
    lastUpdateCheck = Date.now();
    if (registration.waiting) setWaiting(registration.waiting);
    trackInstalling(registration);
    registration.addEventListener('updatefound', () => trackInstalling(registration));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });
  }

  function offlineReadiness() {
    if (!swSupported()) return 'unsupported';
    return navigator.serviceWorker.controller ? 'ready' : 'pending';
  }

  /* embeddable panel for Home and Settings */

  function renderPanel(el) {
    const offs = [];
    const fmtBytes = (n) => {
      if (n == null) return '–';
      const units = [['gigabyte', 1e9], ['megabyte', 1e6], ['kilobyte', 1e3]];
      for (const [unit, f] of units) if (n >= f) return use('util').fmtNumber(n / f, { style: 'unit', unit, maximumFractionDigits: 1 });
      return use('util').fmtNumber(n, { style: 'unit', unit: 'byte' });
    };

    const installDd = h('dd');
    const offlineDd = h('dd');
    const storageDd = h('dd');
    const backupDd = h('dd');
    const actions = h('div', { class: 'actions-row' });
    const extra = h('div', { class: 'pwa-panel-extra' });

    const row = (label, dd) => h('div', null, h('dt', null, label), dd);
    const line = (text) => h('p', { class: 'meta-line' }, text);

    async function refresh() {
      const state = installState();
      clear(installDd).appendChild(line(t(`pwa.panel.state.${state}`)));

      const ready = offlineReadiness();
      const offlineText = { ready: 'pwa.panel.offlineReady', pending: 'pwa.panel.offlinePending', unsupported: 'pwa.panel.offlineUnsupported' }[ready];
      clear(offlineDd).appendChild(line(t(offlineText)));

      const last = lastBackup();
      clear(backupDd).appendChild(line(last ? t('pwa.panel.backupLast', { age: use('util').fmtAge(last) }) : t('pwa.panel.backupNever')));

      clear(actions);
      if (state === 'available') {
        actions.appendChild(ui().button({
          icon: 'download', label: t('pwa.panel.installButton'), variant: 'primary', attrs: { id: 'pwa-install' },
          onClick: async () => {
            const outcome = await promptInstall();
            if (outcome === 'accepted') ui().toast(t('pwa.panel.installDone'), 'ok');
            else if (outcome === 'dismissed') ui().toast(t('pwa.panel.installDismissed'), 'unknown');
            refresh();
          },
        }));
      }
      actions.appendChild(ui().button({
        icon: 'save', label: t('pwa.panel.backupButton'), variant: state === 'available' ? 'secondary' : 'primary', attrs: { id: 'pwa-backup' },
        onClick: () => {
          backupNow();
          ui().toast(t('pwa.panel.backupDone'), 'ok');
          refresh();
        },
      }));

      const persistedNow = await persisted();
      if (navigator.storage?.persist && persistedNow === false) {
        actions.appendChild(ui().button({
          icon: 'lock', label: t('pwa.panel.persistButton'), variant: 'ghost', attrs: { id: 'pwa-persist' },
          onClick: async () => {
            const granted = await persist();
            ui().toast(t(granted ? 'pwa.panel.persistGranted' : 'pwa.panel.persistDenied'), granted ? 'ok' : 'watch');
            refresh();
          },
        }));
      }

      const est = await estimate();
      const storageLines = [];
      if (persistedNow === true) storageLines.push(t('pwa.panel.persistGranted'));
      else if (persistedNow === false) storageLines.push(t('pwa.panel.persistDenied'));
      else storageLines.push(t('pwa.panel.persistUnsupported'));
      if (est?.usage != null && est?.quota) storageLines.push(t('pwa.panel.usage', { usage: fmtBytes(est.usage), quota: fmtBytes(est.quota) }));
      clear(storageDd);
      for (const s of storageLines) storageDd.appendChild(line(s));

      const stats = ready === 'ready' ? await cacheStats() : null;
      const tiles = stats?.['prepper-tiles'];
      if (tiles) offlineDd.appendChild(line(t('pwa.panel.tiles', { count: tiles })));

      clear(extra);
      if (state === 'ios') {
        extra.appendChild(h('p', { class: 'hint' }, t('pwa.ios.steps')));
        extra.appendChild(h('p', { class: 'hint' }, t('pwa.ios.eviction')));
      }
    }

    const block = ui().section({ title: t('pwa.panel.title'), lede: t('pwa.panel.lede'), cls: 'pwa-panel' },
      h('dl', { class: 'facts' },
        row(t('pwa.panel.installLabel'), installDd),
        row(t('pwa.panel.offlineLabel'), offlineDd),
        row(t('pwa.panel.storageLabel'), storageDd),
        row(t('pwa.panel.backupLabel'), backupDd)),
      extra,
      actions);
    clear(el).appendChild(block);
    refresh();
    offs.push(events.on('pwa:change', () => refresh()));
    offs.push(events.on('online:change', () => refresh()));
    return () => offs.forEach((off) => off());
  }

  /* boot */

  let booted = false;
  function boot() {
    if (booted) return;
    booted = true;

    // The in-app Install button is the only prompt, so the browser's own mini-infobar is suppressed.
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      events.emit('pwa:change', { install: 'available' });
    });
    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      renderSlot();
      events.emit('pwa:change', { install: 'installed' });
    });

    // The net service turns browser online/offline events into 'online:change'; emit only if it is absent.
    if (!P.has('net')) {
      window.addEventListener('online', () => events.emit('online:change', true));
      window.addEventListener('offline', () => events.emit('online:change', false));
    }
    events.on('online:change', (online) => {
      renderSlot();
      if (online) ui().toast(t('pwa.offline.back'), 'ok', { timeout: 2500 });
    });

    // The shell re-renders its frame on language change; put the slot back when that happens.
    const app = document.getElementById('app');
    if (app && 'MutationObserver' in window) {
      slotObserver = new MutationObserver(() => {
        if (!document.getElementById(SLOT_ID)) renderSlot();
      });
      slotObserver.observe(app, { childList: true });
    }

    renderSlot();
    registerWorker();
  }

  return {
    installState, promptInstall, persist, persisted, estimate, backupNow, lastBackup, cacheStats,
    storageWarning, renderPanel, boot, isIOS, isStandalone,
  };
});

P.define('boot:pwa', (use) => ({
  order: 90,
  run() {
    use('pwa').boot();
  },
}));
