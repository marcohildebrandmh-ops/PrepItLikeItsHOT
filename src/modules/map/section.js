P.define('section:map', (use) => {
  const ui = use('ui');
  const t = (k, p) => use('i18n').t(k, p);

  // Tabs index, compare and blast belong to the risk module; it may not be present in every build.
  function delegate(tabId) {
    return (panel, param) => {
      if (P.has('risk-ui')) return use('risk-ui').render(tabId, panel, param);
      panel.appendChild(ui.empty({ icon: 'shield-half', title: t('map.delegate.title'), text: t(`map.delegate.${tabId}`) }));
      return null;
    };
  }

  return {
    id: 'map',
    order: 40,
    titleKey: 'map.title',
    ledeKey: 'map.lede',
    tabs: [
      { id: 'map', labelKey: 'map.tabs.map', icon: 'map', render: (panel, param) => use('map-tab').render(panel, param) },
      { id: 'index', labelKey: 'map.tabs.index', icon: 'shield-half', render: delegate('index') },
      { id: 'compare', labelKey: 'map.tabs.compare', icon: 'scale', render: delegate('compare') },
      { id: 'blast', labelKey: 'map.tabs.blast', icon: 'target', render: delegate('blast') },
      { id: 'layers', labelKey: 'map.tabs.layers', icon: 'layers', render: (panel, param) => use('map-layers-tab').render(panel, param) },
    ],
  };
});
