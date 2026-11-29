/*
  Entry point used by the Map & Risk section: its index, compare and blast tabs call
  P.use('risk-ui').render(tabId, panelEl, param). Returns an optional cleanup function.
*/
P.define('risk-ui', (use) => {
  const TABS = ['index', 'compare', 'blast'];

  function render(tabId, panel, param) {
    const id = TABS.includes(tabId) ? tabId : 'index';
    TABS.forEach((x) => panel.classList.remove(`risk-tab-${x}`));
    delete panel.dataset.rings;
    panel.classList.add('risk', `risk-tab-${id}`);
    const cleanup = use(`risk-view:${id}`).render(panel, param);
    return () => {
      if (typeof cleanup === 'function') cleanup();
      panel.classList.remove('risk', `risk-tab-${id}`);
      delete panel.dataset.rings;
    };
  }

  return { render, TABS };
});
