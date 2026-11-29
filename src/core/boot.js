document.addEventListener('DOMContentLoaded', async () => {
  const store = P.use('store');
  const events = P.use('events');
  const i18n = P.use('i18n');
  const html = document.documentElement;

  await store.ready();
  const settings = store.get().settings;
  i18n.setLang(settings.lang || i18n.detect(), { persist: false });
  html.dataset.motion = settings.motion || 'system';
  const theme = P.use('theme');
  theme.apply();

  const shell = P.use('shell');
  const router = P.use('router');
  P.use('search');
  P.use('net');
  shell.render();

  for (const section of P.all('section:')) router.register(section);

  for (const hook of P.all('boot:')) {
    try {
      await hook.run?.();
    } catch (err) {
      console.error('boot: hook failed', err);
    }
  }

  events.on('lang:change', () => {
    const focusId = document.activeElement?.id;
    shell.render();
    router.refresh();
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  });

  events.on('online:change', () => shell.refreshOnline());

  events.on('state:change', (changed) => {
    if (!changed.includes('settings')) return;
    const s = store.get().settings;
    html.dataset.motion = s.motion || 'system';
    theme.apply();
    const wanted = s.lang || i18n.detect();
    if (wanted !== i18n.lang()) i18n.setLang(wanted, { persist: false });
    shell.refreshEmergency();
  });

  router.start();
  html.classList.add('is-booted');
});
