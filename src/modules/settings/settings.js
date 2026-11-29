P.define('section:settings', (use) => {
  const { h, fmtDate, fmtNumber, todayISO } = use('util');
  const ui = use('ui');
  const store = use('store');
  const i18n = use('i18n');
  const t = (k, p) => i18n.t(k, p);

  const ISO = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ '
    + 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB '
    + 'GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH '
    + 'KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX '
    + 'MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE '
    + 'SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC '
    + 'VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');

  /* Attribution strings are the wording each licence or provider asks for; they stay in their
     original language. */
  const CREDITS = [
    { name: 'OpenStreetMap contributors', license: 'ODbL 1.0', what: 'osm', url: 'https://www.openstreetmap.org/copyright', attribution: '© OpenStreetMap contributors' },
    { name: 'Open Food Facts', license: 'ODbL 1.0', what: 'off', url: 'https://world.openfoodfacts.org/terms-of-use', attribution: 'Product data from Open Food Facts, available under the Open Database License (ODbL)' },
    { name: 'Open-Meteo', license: 'CC BY 4.0', what: 'meteo', url: 'https://open-meteo.com/en/license', attribution: 'Weather data by Open-Meteo.com (CC BY 4.0). Contains modified Copernicus Atmosphere Monitoring Service information, Copernicus Emergency Management Service GloFAS data and Copernicus DEM GLO-90' },
    { name: 'Deutscher Wetterdienst via Bright Sky', license: 'CC BY 4.0', what: 'dwd', url: 'https://brightsky.dev/', attribution: 'Quelle: Deutscher Wetterdienst (via Bright Sky)' },
    { name: 'Environment Agency (England)', license: 'OGL v3.0', what: 'ea', url: 'https://environment.data.gov.uk/flood-monitoring/doc/reference', attribution: 'Contains public sector information licensed under the Open Government Licence v3.0. This uses Environment Agency flood and river level data from the real-time data API (Beta)' },
    { name: 'Bundesamt für Strahlenschutz (BfS)', license: 'dl-de/by-2-0', what: 'bfs', url: 'https://www.govdata.de/dl-de/by-2-0', attribution: 'Datenquelle: Bundesamt für Strahlenschutz (BfS), ODL-Messnetz, Datenlizenz Deutschland – Namensnennung – Version 2.0' },
    { name: 'PEGELONLINE (WSV)', license: 'DL-DE Zero 2.0', what: 'pegel', url: 'https://www.pegelonline.wsv.de/', attribution: 'Datenquelle: Wasserstraßen- und Schifffahrtsverwaltung des Bundes (WSV), PEGELONLINE' },
    { name: "Hub'Eau (eaufrance)", license: 'Licence Ouverte / Etalab 2.0', what: 'hubeau', url: 'https://hubeau.eaufrance.fr/', attribution: "Source : Hub'Eau (eaufrance), données Vigicrues / SCHAPI" },
    { name: 'Smithsonian Global Volcanism Program', licenseKey: 'citation', what: 'gvp', url: 'https://volcano.si.edu/', attribution: 'Global Volcanism Program, Smithsonian Institution. Volcanoes of the World (v. 5)' },
    { name: 'EFFIS / Copernicus EMS', licenseKey: 'attribution', what: 'effis', url: 'https://effis.jrc.ec.europa.eu/', attribution: '© European Union, Copernicus Emergency Management Service – EFFIS' },
    { name: 'GDACS', licenseKey: 'disclaimer', what: 'gdacs', url: 'https://www.gdacs.org/About/termofuse.aspx', attribution: 'Source: GDACS (Global Disaster Alert and Coordination System), European Commission JRC and UN OCHA' },
    { name: 'MeteoAlarm (EUMETNET)', licenseKey: 'providerTerms', what: 'meteoalarm', url: 'https://www.meteoalarm.org/', attribution: 'Source: MeteoAlarm (EUMETNET) and the national meteorological services' },
    { name: 'BBK Warn-App NINA', licenseKey: 'official', what: 'nina', url: 'https://warnung.bund.de/', attribution: 'Quelle: Bundesamt für Bevölkerungsschutz und Katastrophenhilfe (BBK), Warn-App NINA' },
    { name: 'NASA (EONET, FIRMS, DONKI)', licenseKey: 'nasa', what: 'nasa', url: 'https://www.earthdata.nasa.gov/engage/open-data-services-software-policies', attribution: 'Source: NASA Earth Observatory EONET; NASA FIRMS (LANCE) VIIRS/MODIS active fire data; NASA CCMC DONKI' },
    { name: 'NOAA (NWS, NHC, SWPC, Tsunami Warning Centers)', licenseKey: 'publicDomain', what: 'noaa', url: 'https://www.weather.gov/disclaimer', attribution: 'Source: NOAA National Weather Service, National Hurricane Center, Space Weather Prediction Center and Tsunami Warning Centers' },
    { name: 'U.S. Geological Survey', licenseKey: 'publicDomain', what: 'usgs', url: 'https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits', attribution: 'Source: U.S. Geological Survey' },
    { name: 'Safecast', license: 'CC0 1.0', what: 'safecast', url: 'https://safecast.org/data/', attribution: 'Data: Safecast (CC0)' },
    { name: 'Wikidata', license: 'CC0 1.0', what: 'wikidata', url: 'https://www.wikidata.org/wiki/Wikidata:Licensing', attribution: 'Data from Wikidata (CC0)' },
    { name: 'GBIF', licenseKey: 'perRecord', what: 'gbif', url: 'https://www.gbif.org/terms', attribution: 'GBIF.org occurrence data; datasets cited per record' },
    { name: 'iNaturalist', licenseKey: 'perRecord', what: 'inat', url: 'https://www.inaturalist.org/pages/terms', attribution: 'Observations from iNaturalist.org; observers credited per licence' },
    { name: 'Leaflet', license: 'BSD-2-Clause', what: 'leaflet', url: 'https://github.com/Leaflet/Leaflet/blob/main/LICENSE', attribution: '© 2010–2023 Volodymyr Agafonkin, © 2010–2011 CloudMade' },
    { name: 'Lucide', license: 'ISC', what: 'lucide', url: 'https://lucide.dev/license', attribution: '© Lucide Contributors; portions © Cole Bemis (Feather, MIT)' },
    { name: 'ZXing (zxing-js)', license: 'Apache-2.0', what: 'zxing', url: 'https://github.com/zxing-js/library', attribution: '© 2008 ZXing authors; TypeScript port © zxing-js contributors' },
    { nameKey: 'settings.about.newsProviders', licenseKey: 'headlines', what: 'news', url: null, attribution: 'BBC News · DW (Deutsche Welle) · franceinfo (France Télévisions) · Radio France · RTVE Noticias · NPR · tagesschau.de (ARD) · ReliefWeb (UN OCHA) · World Health Organization · ECDC · FEMA · ECHO / ERCC · Copernicus EMS · Contains Met Office data © Crown copyright · The GDELT Project' },
  ];

  const saved = () => ui.toast(t('settings.saved'), 'ok', { timeout: 1800 });

  function setSetting(key, value) {
    store.update((s) => {
      s.settings[key] = value;
    });
    saved();
  }

  const THEMES = ['editorial', 'defcon', 'system'];
  const themeLabel = (v) => t(`settings.general.theme${v[0].toUpperCase()}${v.slice(1)}`);

  /* The design switches at once (boot listens to state:change); the toast names the new design. */
  function setTheme(v) {
    const value = THEMES.includes(v) ? v : 'editorial';
    store.update((s) => {
      s.settings.theme = value;
    });
    ui.toast(t('settings.general.themeApplied', { name: themeLabel(value) }), 'ok', { timeout: 2400 });
  }

  function row(label, hint, control) {
    return h('div', { class: 'form-row' },
      h('div', { class: 'form-row-text' }, label, hint ? h('p', { class: 'hint', id: `${control.id}-hint` }, hint) : null),
      h('div', { class: 'form-row-control' }, control));
  }

  function select(id, options, value, onChange, hint) {
    return h('select', {
      id, class: 'select', 'aria-describedby': hint ? `${id}-hint` : null,
      on: { change: (e) => onChange(e.currentTarget.value) },
    }, options.map((o) => (o.group
      ? h('optgroup', { label: o.group }, o.options.map((x) => h('option', { value: x.value, selected: x.value === value }, x.label)))
      : h('option', { value: o.value, selected: o.value === value }, o.label))));
  }

  function selectRow(id, labelKey, hintKey, options, value, onChange) {
    const hint = hintKey ? t(hintKey) : null;
    const control = select(id, options, value, onChange, hint);
    return row(h('label', { class: 'label', for: id }, t(labelKey)), hint, control);
  }

  function regionName(code) {
    try {
      return new Intl.DisplayNames([i18n.lang()], { type: 'region' }).of(code) || code;
    } catch {
      return code;
    }
  }

  function countryOptions() {
    const official = use('data').get('official')?.countries || {};
    const withData = Object.keys(official).filter((c) => /^[A-Z]{2}$/.test(c));
    const byName = (a, b) => a.label.localeCompare(b.label, i18n.locale());
    const opt = (c) => ({ value: c, label: regionName(c) });
    const rest = ISO.filter((c) => !withData.includes(c)).map(opt).sort(byName);
    const groups = [{ value: '', label: t('settings.general.countryUnset') }];
    if (withData.length) {
      groups.push({ group: t('settings.general.countryWithData'), options: withData.map(opt).sort(byName) });
      groups.push({ group: t('settings.general.countryOther'), options: rest });
    } else {
      groups.push(...rest);
    }
    return groups;
  }

  /* Deep links from the search palette (#/settings/<tab>/<param>) focus one control. */
  function focusParam(el, param, ids) {
    const id = param && ids[param];
    if (!id) return;
    requestAnimationFrame(() => {
      const target = el.querySelector(`#${id}`);
      if (!target) return;
      const row = target.closest('.form-row, .block') || target;
      row.scrollIntoView({ block: 'center', behavior: ui.motionOK() ? 'smooth' : 'auto' });
      target.focus({ preventScroll: true });
    });
  }

  function renderGeneral(el, param) {
    const s = store.get().settings;
    const langOptions = [{ value: '', label: t('settings.general.langAuto', { lang: t(`shell.langNames.${i18n.detect()}`) }) },
      ...i18n.langs.map((l) => ({ value: l, label: t(`shell.langNames.${l}`) }))];

    el.append(
      ui.section({ title: t('settings.general.regionTitle'), lede: t('settings.general.regionLede') },
        h('div', { class: 'form-rows' },
          selectRow('settings-lang', 'settings.general.language', 'settings.general.languageHint', langOptions, s.lang || '', (v) => {
            if (v) {
              i18n.setLang(v);
            } else {
              store.update((st) => {
                st.settings.lang = null;
              });
              i18n.setLang(i18n.detect(), { persist: false });
            }
            saved();
          }),
          selectRow('settings-country', 'settings.general.country', 'settings.general.countryHint', countryOptions(), s.country || '', (v) => setSetting('country', v || null)),
          selectRow('settings-units', 'settings.general.units', null, [
            { value: 'metric', label: t('settings.general.unitsMetric') },
            { value: 'imperial', label: t('settings.general.unitsImperial') },
          ], s.units, (v) => setSetting('units', v)))),
      ui.section({ title: t('settings.general.displayTitle'), lede: t('settings.general.displayLede') },
        h('div', { class: 'form-rows' },
          selectRow('settings-theme', 'settings.general.theme', 'settings.general.themeHint', THEMES.map((v) => ({ value: v, label: themeLabel(v) })),
            THEMES.includes(s.theme) ? s.theme : 'editorial', setTheme),
          selectRow('settings-motion', 'settings.general.motion', 'settings.general.motionHint', [
            { value: 'system', label: t('settings.general.motionSystem') },
            { value: 'reduce', label: t('settings.general.motionReduce') },
            { value: 'full', label: t('settings.general.motionFull') },
          ], s.motion, (v) => setSetting('motion', v)),
          selectRow('settings-news-interval', 'settings.general.newsInterval', 'settings.general.newsIntervalHint',
            [5, 10, 15, 30, 60, 120].map((m) => ({ value: String(m), label: t('settings.general.minutes', { count: m }) })),
            String(s.newsIntervalMin), (v) => setSetting('newsIntervalMin', Number(v))),
          row(h('label', { class: 'label', for: 'settings-ticker' }, t('settings.general.ticker')), t('settings.general.tickerHint'),
            h('input', {
              id: 'settings-ticker', type: 'checkbox', class: 'switch', role: 'switch', checked: !!s.tickerEnabled,
              'aria-describedby': 'settings-ticker-hint',
              on: { change: (e) => setSetting('tickerEnabled', e.currentTarget.checked) },
            })))));
    focusParam(el, param, { language: 'settings-lang', country: 'settings-country', units: 'settings-units', theme: 'settings-theme', motion: 'settings-motion', ticker: 'settings-ticker' });
  }

  /* Browser storage is shared by every page on the same origin. That only matters on multi-tenant
     hosting domains where unrelated sites share one registrable domain; elsewhere nothing is shown. */
  const SHARED_HOSTS = ['github.io', 'gitlab.io', 'netlify.app', 'vercel.app', 'pages.dev', 'web.app', 'firebaseapp.com', 'surge.sh', 'glitch.me', 'neocities.org'];

  function sharedHost() {
    const host = String(location.hostname || '').toLowerCase();
    return SHARED_HOSTS.find((d) => host.endsWith(`.${d}`)) || null;
  }

  function originNote() {
    const domain = sharedHost();
    if (!domain) return null;
    return h('aside', { class: 'origin-note' },
      ui.icon('info', { size: 18, cls: 'origin-note-icon' }),
      h('div', null,
        h('p', { class: 'origin-note-title' }, t('settings.keys.sharedTitle')),
        h('p', null, t('settings.keys.sharedText', { domain }))));
  }

  function hook(tab) {
    return (el) => {
      if (!P.has(`settings:${tab}`)) {
        el.appendChild(ui.empty({ icon: TAB_ICONS[tab], title: t('settings.hook.title'), text: t(`settings.hook.${tab}`) }));
        return null;
      }
      if (tab !== 'keys' && tab !== 'ai') return P.use(`settings:${tab}`).render(el);
      /* the hook may redraw its own container, so the note lives next to it */
      const inner = h('div', { class: 'settings-hook' });
      const note = originNote();
      if (tab === 'keys') el.append(...[note, inner].filter(Boolean));
      else el.append(...[inner, note].filter(Boolean));
      return P.use(`settings:${tab}`).render(inner);
    };
  }

  function download(obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: `prepper-backup-${todayISO()}.json`, class: 'visually-hidden' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function fmtBytes(n) {
    if (n == null) return '–';
    const units = [['gigabyte', 1e9], ['megabyte', 1e6], ['kilobyte', 1e3]];
    for (const [unit, f] of units) {
      if (n >= f) return fmtNumber(n / f, { style: 'unit', unit, maximumFractionDigits: 1 });
    }
    return fmtNumber(n, { style: 'unit', unit: 'byte' });
  }

  const MAX_IMPORT_BYTES = 5 * 1000 * 1000;

  /* Import confirmation: names every external host the backup would contact and lets the user
     opt in to restoring the AI connection. Resolves to { restoreAi } or null. */
  function confirmImport(fileName, info) {
    return new Promise((resolve) => {
      let ok = false;
      let restoreAi = false;
      const kinds = { ai: 'settings.data.importHostAi', feed: 'settings.data.importHostFeed', layer: 'settings.data.importHostLayer' };
      const hosts = info.hosts.length
        ? h('div', { class: 'import-hosts' },
          h('p', null, t('settings.data.importHostsIntro')),
          h('ul', { class: 'import-host-list' }, info.hosts.map((x) => h('li', null,
            h('span', { class: 'mono' }, x.host), ' ',
            h('span', { class: 'meta-line' }, t(kinds[x.kind]), x.label ? ` · ${x.label}` : '')))))
        : null;
      const aiBox = info.aiDiffers
        ? ui.field({
          type: 'checkbox', id: 'settings-import-ai',
          label: info.aiHosts.length ? t('settings.data.importRestoreAi', { host: info.aiHosts.join(', ') }) : t('settings.data.importRestoreAiDefault'),
          hint: t('settings.data.importRestoreAiHint'),
          value: false, onInput: (v) => { restoreAi = !!v; },
        })
        : null;
      ui.modal({
        title: t('settings.data.importConfirmTitle'),
        size: 'sm',
        body: h('div', { class: 'import-confirm' },
          h('p', { class: 'modal-text' }, t('settings.data.importConfirmText', { file: fileName })),
          hosts,
          h('p', { class: 'hint' }, t('settings.data.importPrivacyReset')),
          aiBox),
        actions: [
          { label: t('common.actions.cancel'), variant: 'ghost', autofocus: true },
          { label: t('settings.data.importConfirmButton'), icon: 'upload', variant: 'primary', onClick: () => { ok = true; } },
        ],
        onClose: () => resolve(ok ? { restoreAi } : null),
      });
    });
  }

  function renderData(el, param) {
    const s = store.get();
    let includeSP = false;

    const exportBlock = ui.section({ title: t('settings.data.exportTitle'), lede: t('settings.data.exportLede') },
      s.selfProtection?.enabled
        ? ui.field({ type: 'checkbox', id: 'settings-export-sp', label: t('settings.data.includeSelfProtection'), value: false, onInput: (v) => { includeSP = v; } })
        : null,
      h('div', { class: 'actions-row' }, ui.button({
        icon: 'download', label: t('settings.data.exportButton'), variant: 'primary', attrs: { id: 'settings-export' },
        onClick: () => {
          download(store.exportData({ includeSelfProtection: includeSP }));
          ui.toast(t('settings.data.exported'), 'ok');
        },
      })));

    const file = h('input', {
      type: 'file', accept: 'application/json,.json', id: 'settings-import-file', class: 'visually-hidden', 'aria-hidden': 'true', tabindex: '-1',
      on: {
        change: async (e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!f) return;
          if (f.size > MAX_IMPORT_BYTES) {
            ui.toast(t('settings.data.importTooLarge', { size: fmtBytes(MAX_IMPORT_BYTES) }), 'critical', { timeout: 8000 });
            return;
          }
          let obj;
          let info;
          try {
            obj = JSON.parse(await f.text());
          } catch {
            ui.toast(t('common.importErrors.notJson'), 'critical', { timeout: 7000 });
            return;
          }
          try {
            info = store.inspectImport(obj);
          } catch (err) {
            const key = err?.message;
            ui.toast(i18n.has(key) ? t(key) : t('common.importErrors.invalid'), 'critical', { timeout: 7000 });
            return;
          }
          const choice = await confirmImport(f.name, info);
          if (!choice) return;
          try {
            await store.importData(obj, { restoreAi: choice.restoreAi });
            ui.toast(t('settings.data.imported'), 'ok');
            use('router').refresh();
          } catch (err) {
            const key = err?.message;
            ui.toast(i18n.has(key) ? t(key) : t('common.importErrors.invalid'), 'critical', { timeout: 7000 });
          }
        },
      },
    });
    const importBlock = ui.section({ title: t('settings.data.importTitle'), lede: t('settings.data.importLede') },
      file,
      h('div', { class: 'actions-row' }, ui.button({ icon: 'upload', label: t('settings.data.importButton'), attrs: { id: 'settings-import' }, onClick: () => file.click() })));

    const hasPwa = P.has('pwa') && typeof use('pwa').renderPanel === 'function';
    const persistStatus = h('p', { class: 'meta-line', 'aria-live': 'polite' }, t('settings.data.persistUnknown'));
    const estimate = h('p', { class: 'meta-line' }, t('settings.data.estimateUnknown'));
    const cacheCount = store.cache.list().length;
    const storageBlock = ui.section({ title: t('settings.data.storageTitle'), lede: t('settings.data.storageLede') },
      h('dl', { class: 'facts' },
        h('div', null, h('dt', null, t('settings.data.persistLabel')), h('dd', null, persistStatus)),
        h('div', null, h('dt', null, t('settings.data.estimateLabel')), h('dd', null, estimate)),
        h('div', null, h('dt', null, t('settings.data.cacheLabel')), h('dd', null, h('p', { class: 'meta-line' }, t('settings.data.cacheCount', { count: cacheCount })))),
        h('div', null, h('dt', null, t('settings.data.engineLabel')), h('dd', null, h('p', { class: 'meta-line' }, t(`settings.data.engine.${store.mode()}`))))),
      h('div', { class: 'actions-row' },
        hasPwa ? null : ui.button({
          icon: 'lock', label: t('settings.data.persistButton'),
          onClick: async () => {
            if (!navigator.storage?.persist) {
              persistStatus.textContent = t('settings.data.persistUnsupported');
              return;
            }
            const granted = await navigator.storage.persist();
            store.update((st) => {
              st.settings.persistRequested = true;
            });
            persistStatus.textContent = t(granted ? 'settings.data.persistGranted' : 'settings.data.persistDenied');
          },
        }),
        cacheCount ? ui.button({
          icon: 'refresh-cw', label: t('settings.data.clearCache'), variant: 'ghost',
          onClick: async () => {
            await store.cache.clear();
            ui.toast(t('settings.data.cacheCleared'), 'ok');
            use('router').refresh();
          },
        }) : null));

    if (navigator.storage?.persisted) {
      navigator.storage.persisted().then((p) => {
        persistStatus.textContent = t(p ? 'settings.data.persistGranted' : 'settings.data.persistNotYet');
      }).catch(() => {});
    } else {
      persistStatus.textContent = t('settings.data.persistUnsupported');
    }
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then(({ usage, quota }) => {
        estimate.textContent = t('settings.data.estimateValue', { usage: fmtBytes(usage), quota: fmtBytes(quota) });
      }).catch(() => {});
    }

    const resetBlock = ui.section({ title: t('settings.data.resetTitle'), lede: t('settings.data.resetLede'), cls: 'block-danger' },
      h('div', { class: 'actions-row' }, ui.button({
        icon: 'trash-2', label: t('settings.data.resetButton'), variant: 'danger', attrs: { id: 'settings-reset' },
        onClick: async () => {
          const first = await ui.confirm({ title: t('settings.data.resetConfirm1Title'), text: t('settings.data.resetConfirm1Text'), confirmLabel: t('settings.data.resetConfirm1Button'), danger: true });
          if (!first) return;
          const second = await ui.confirm({ title: t('settings.data.resetConfirm2Title'), text: t('settings.data.resetConfirm2Text'), confirmLabel: t('settings.data.resetConfirm2Button'), danger: true, icon: 'trash-2' });
          if (!second) return;
          await store.reset();
          store.keys.clear();
          i18n.setLang(i18n.detect(), { persist: false });
          ui.toast(t('settings.data.resetDone'), 'ok');
          use('router').refresh();
        },
      })));

    focusParam(el, param, { export: 'settings-export', import: 'settings-import', reset: 'settings-reset' });
    let pwaCleanup = null;
    const pwaSlot = hasPwa ? h('div', { class: 'settings-pwa' }) : null;
    el.append(...[exportBlock, importBlock, pwaSlot, storageBlock, resetBlock].filter(Boolean));
    if (pwaSlot) {
      try {
        pwaCleanup = use('pwa').renderPanel(pwaSlot);
      } catch (err) {
        console.error('settings: pwa panel failed', err);
        pwaSlot.remove();
      }
    }
    return () => {
      if (typeof pwaCleanup === 'function') pwaCleanup();
    };
  }

  /* The user's official authority, next to the disclaimer (falls back to the EU baseline). */
  function authorityLine() {
    const official = use('data').get('official') || {};
    const cc = store.get().settings.country || null;
    const own = cc ? official.countries?.[cc] : null;
    const entry = own || official.countries?.[official.fallbackCountry || 'EU'] || null;
    const where = own ? regionName(cc) : t('settings.about.euBaseline');
    const number = P.has('emergency') ? use('emergency').label(cc) : '112';
    return h('div', { class: 'about-authority' },
      ui.icon('landmark', { size: 20, cls: 'about-authority-icon' }),
      h('div', null,
        h('p', null,
          h('span', { class: 'about-authority-label' }, t('settings.about.authorityLabel', { country: where })), ' ',
          entry?.authority ? ui.externalLink(entry.authority.url, entry.authority.name) : h('span', null, t('settings.about.authorityNone'))),
        h('p', { class: 'about-authority-call' }, t('settings.about.authorityCall', { number })),
        cc ? null : h('p', { class: 'hint' }, h('a', { href: '#/settings/general/country', class: 'link' }, t('settings.about.authoritySetCountry')))));
  }

  function renderAbout(el, param) {
    const build = use('data').build();
    const current = i18n.lang();
    const others = i18n.langs.filter((l) => l !== current);
    const credits = h('section', { class: 'block', id: 'credits' },
      h('h2', { class: 'block-title' }, t('settings.about.creditsTitle')),
      h('p', { class: 'block-lede' }, t('settings.about.creditsLede')),
      h('ul', { class: 'credits' }, CREDITS.map((c) => h('li', { class: 'credit' },
        h('span', { class: 'credit-name' }, c.url ? ui.externalLink(c.url, c.name) : t(c.nameKey)),
        h('span', { class: 'credit-what' }, t(`settings.about.credit.${c.what}`)),
        h('span', { class: 'credit-license' }, c.licenseKey ? t(`settings.about.license.${c.licenseKey}`) : c.license),
        c.attribution ? h('span', { class: 'credit-attr', lang: 'und' }, c.attribution) : null))));

    el.append(
      h('section', { class: 'block disclaimer', lang: current },
        h('p', { class: 'kicker' }, t('settings.about.disclaimerKicker')),
        h('h2', { class: 'block-title' }, t('settings.about.disclaimerTitle')),
        h('p', { class: 'disclaimer-text' }, t('settings.about.disclaimer')),
        authorityLine()),
      h('section', { class: 'block' },
        h('h2', { class: 'block-title block-title-sm' }, t('settings.about.otherLanguages')),
        h('div', { class: 'disclaimer-others' }, others.map((l) => h('div', { class: 'disclaimer-alt', lang: l },
          h('p', { class: 'disclaimer-lang' }, i18n.tFor(l, `shell.langNames.${l}`)),
          h('p', null, i18n.tFor(l, 'settings.about.disclaimer')))))),
      h('section', { class: 'block' },
        h('h2', { class: 'block-title' }, t('settings.about.versionTitle')),
        h('dl', { class: 'facts' },
          h('div', null, h('dt', null, t('settings.about.version')), h('dd', { class: 'num' }, build.version)),
          h('div', null, h('dt', null, t('settings.about.build')), h('dd', { class: 'num mono' }, build.hash)),
          h('div', null, h('dt', null, t('settings.about.icons')), h('dd', null, build.icons || 'Lucide (ISC)')),
          h('div', null, h('dt', null, t('settings.about.dataCreated')), h('dd', null, fmtDate(store.get().createdAt))),
          h('div', null, h('dt', null, t('settings.about.storageLabel')), h('dd', null, t('settings.about.storageNote'))))),
      credits);

    if (param === 'credits') requestAnimationFrame(() => credits.scrollIntoView({ block: 'start' }));
  }

  const TAB_ICONS = { general: 'sliders-horizontal', keys: 'key-round', ai: 'bot', feeds: 'rss', layers: 'layers', data: 'save', about: 'info' };

  return {
    id: 'settings',
    order: 900,
    titleKey: 'settings.title',
    ledeKey: 'settings.lede',
    tabs: [
      { id: 'general', labelKey: 'settings.tabs.general', icon: TAB_ICONS.general, render: renderGeneral },
      { id: 'keys', labelKey: 'settings.tabs.keys', icon: TAB_ICONS.keys, render: hook('keys') },
      { id: 'ai', labelKey: 'settings.tabs.ai', icon: TAB_ICONS.ai, render: hook('ai') },
      { id: 'feeds', labelKey: 'settings.tabs.feeds', icon: TAB_ICONS.feeds, render: hook('feeds') },
      { id: 'layers', labelKey: 'settings.tabs.layers', icon: TAB_ICONS.layers, render: hook('layers') },
      { id: 'data', labelKey: 'settings.tabs.data', icon: TAB_ICONS.data, render: renderData },
      { id: 'about', labelKey: 'settings.tabs.about', icon: TAB_ICONS.about, render: renderAbout },
    ],
  };
});
