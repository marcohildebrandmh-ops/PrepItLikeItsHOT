/* Runs in <head> before the first paint so a dark design never flashes light. */
(function () {
  'use strict';
  var html = document.documentElement;
  var prefs = ['editorial', 'defcon', 'system'];
  var pref = null;
  try {
    pref = localStorage.getItem('prepper.ui.theme');
    if (prefs.indexOf(pref) < 0) {
      var state = JSON.parse(localStorage.getItem('prepper.state') || 'null');
      pref = state && state.settings ? state.settings.theme : null;
    }
  } catch (e) {
    pref = null;
  }
  if (prefs.indexOf(pref) < 0) pref = 'editorial';
  var dark = pref === 'defcon' || (pref === 'system' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  html.setAttribute('data-theme', dark ? 'defcon' : 'editorial');
  html.setAttribute('data-theme-pref', pref);
  var bg = getComputedStyle(html).getPropertyValue('--bg').trim();
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta && bg) meta.setAttribute('content', bg);
  var scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute('content', dark ? 'dark' : 'light');
})();
