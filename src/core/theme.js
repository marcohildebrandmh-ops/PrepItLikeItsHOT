/* Visual design: 'editorial' (light) or 'defcon' (dark). The preference 'system' follows the
   operating system's colour scheme. The resolved design lives on html[data-theme]; a small head
   script sets it before the first paint from the copy kept in localStorage. */
P.define('theme', (use) => {
  const PREFS = ['editorial', 'defcon', 'system'];
  const LS_THEME = 'prepper.ui.theme';
  const html = document.documentElement;
  const dark = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let current = null;

  const valid = (p) => (PREFS.includes(p) ? p : 'editorial');

  function pref() {
    return valid(use('store').get().settings.theme);
  }

  function resolve(p) {
    if (p === 'system') return dark?.matches ? 'defcon' : 'editorial';
    return p === 'defcon' ? 'defcon' : 'editorial';
  }

  function cssVar(name, fallback = '') {
    const v = getComputedStyle(html).getPropertyValue(name).trim();
    return v || fallback;
  }

  function remember(p) {
    try {
      localStorage.setItem(LS_THEME, p);
    } catch {
      /* storage unavailable: the design is still applied once the state has loaded */
    }
  }

  function syncMeta() {
    const color = cssVar('--bg');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && color) meta.setAttribute('content', color);
    const scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute('content', current === 'defcon' ? 'dark' : 'light');
  }

  /* Applies the stored preference; emits theme:change only when the resolved design changes. */
  function apply() {
    const p = pref();
    const next = resolve(p);
    html.dataset.themePref = p;
    remember(p);
    if (next === current) return false;
    const first = current === null;
    current = next;
    html.dataset.theme = next;
    syncMeta();
    if (!first) use('events').emit('theme:change', { theme: next, pref: p });
    return true;
  }

  dark?.addEventListener?.('change', () => {
    if (pref() === 'system') apply();
  });

  return { PREFS, pref, resolve, apply, cssVar, current: () => current || html.dataset.theme || 'editorial' };
});
