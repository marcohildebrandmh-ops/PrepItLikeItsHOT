P.define('util', (use) => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVG_TAGS = new Set(['svg', 'use', 'g', 'path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'text', 'tspan', 'title', 'defs', 'linearGradient', 'stop']);
  const BOOL_PROPS = new Set(['checked', 'disabled', 'selected', 'hidden', 'required', 'readOnly', 'multiple', 'open', 'inert']);
  const VALUE_PROPS = new Set(['value', 'indeterminate']);
  const URL_NOISE = /[\u0000-\u0020\u007F-\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u3000\uFEFF]/g;
  const LINK_SCHEMES = new Set(['http', 'https', 'mailto', 'tel', 'blob']);
  const SRC_SCHEMES = new Set(['http', 'https', 'blob']);
  const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp)[;,]/i;
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  const i18n = () => use('i18n');
  const imperial = () => use('store').get().settings.units === 'imperial';
  const locale = () => i18n().locale();

  /* Browsers drop tabs, newlines and leading control characters from a URL scheme, so the
     check runs on a copy without them. Relative and hash URLs have no scheme and pass. */
  function safeAttrUrl(key, val) {
    const raw = String(val);
    const cleaned = raw.replace(URL_NOISE, '');
    const m = /^([a-z][a-z\d+.-]*):/i.exec(cleaned);
    if (!m) return raw;
    const scheme = m[1].toLowerCase();
    if (key === 'src') return SRC_SCHEMES.has(scheme) || (scheme === 'data' && DATA_IMAGE.test(cleaned)) ? raw : null;
    return LINK_SCHEMES.has(scheme) ? raw : null;
  }

  function append(el, child) {
    if (child == null || child === false || child === true) return;
    if (Array.isArray(child)) {
      child.forEach((c) => append(el, c));
    } else if (child instanceof Node) {
      el.appendChild(child);
    } else {
      el.appendChild(document.createTextNode(String(child)));
    }
  }

  function h(tag, attrs, ...children) {
    const isSvg = SVG_TAGS.has(tag);
    const el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
    if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
      children.unshift(attrs);
      attrs = null;
    }
    for (const [key, val] of Object.entries(attrs || {})) {
      if (val == null || val === false) continue;
      if (key === 'class') {
        const cls = Array.isArray(val) ? val.filter(Boolean).join(' ') : String(val);
        if (cls) el.setAttribute('class', cls);
      } else if (key === 'on') {
        for (const [evt, fn] of Object.entries(val)) if (typeof fn === 'function') el.addEventListener(evt, fn);
      } else if (key === 'style' && typeof val === 'object') {
        for (const [prop, v] of Object.entries(val)) {
          if (v == null) continue;
          if (prop.startsWith('--')) el.style.setProperty(prop, String(v));
          else el.style[prop] = v;
        }
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [k, v] of Object.entries(val)) if (v != null) el.dataset[k] = String(v);
      } else if (!isSvg && (BOOL_PROPS.has(key) || VALUE_PROPS.has(key))) {
        el[key] = val;
      } else if (key === 'href' || key === 'src' || key === 'action' || key === 'xlink:href') {
        const safe = safeAttrUrl(key, val);
        if (safe != null) el.setAttribute(key, safe);
      } else if (key.startsWith('on')) {
        continue;
      } else {
        el.setAttribute(key, val === true ? '' : String(val));
      }
    }
    append(el, children);
    return el;
  }

  function clear(el) {
    if (el) el.replaceChildren();
    return el;
  }

  function uid(prefix = '') {
    const rnd = new Uint32Array(2);
    crypto.getRandomValues(rnd);
    return prefix + Date.now().toString(36) + rnd[0].toString(36) + rnd[1].toString(36).slice(0, 4);
  }

  function debounce(fn, ms = 200) {
    let t = null;
    const d = (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
    d.cancel = () => clearTimeout(t);
    return d;
  }

  const rad = (d) => (d * Math.PI) / 180;

  function haversine(lat1, lon1, lat2, lon2) {
    const dLat = rad(lat2 - lat1);
    const dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function bearing(lat1, lon1, lat2, lon2) {
    const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
    const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  function compass(deg) {
    const n = ((Number(deg) % 360) + 360) % 360;
    return COMPASS[Math.round(n / 45) % 8];
  }

  function compassLabel(deg) {
    return i18n().t(`common.compass.${compass(deg)}`);
  }

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function round(n, d = 0) {
    const f = 10 ** d;
    return Math.round((Number(n) + Number.EPSILON) * f) / f;
  }

  function parseDate(iso) {
    if (iso instanceof Date) return iso;
    if (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const [y, m, d] = iso.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  function todayISO(date = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  }

  function daysUntil(isoDate) {
    const target = parseDate(isoDate);
    if (!target) return null;
    const start = parseDate(todayISO());
    const end = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    return Math.round((end - start) / 86400000);
  }

  function sanitizeUrl(u) {
    if (typeof u !== 'string' || !u.trim()) return null;
    try {
      const url = new URL(u.trim());
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch {
      return null;
    }
  }

  function fmtNumber(n, opts = {}) {
    if (n == null || Number.isNaN(Number(n))) return '–';
    return new Intl.NumberFormat(locale(), opts).format(n);
  }

  function fmtDate(iso, opts = { dateStyle: 'medium' }) {
    const dt = parseDate(iso);
    if (!dt) return '–';
    return new Intl.DateTimeFormat(locale(), opts).format(dt);
  }

  function fmtAge(ms) {
    let age = ms;
    if (typeof ms === 'string' || ms instanceof Date) age = Date.now() - (parseDate(ms)?.getTime() ?? Date.now());
    else if (ms > 1e11) age = Date.now() - ms;
    if (age == null || Number.isNaN(age)) return '–';
    const s = Math.max(0, Math.round(age / 1000));
    if (s < 45) return i18n().t('common.time.justNow');
    const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' });
    const steps = [[60, 'minute', 60], [24, 'hour', 3600], [7, 'day', 86400], [4.35, 'week', 604800], [12, 'month', 2629800]];
    for (const [limit, unit, secs] of steps) {
      const v = s / secs;
      if (v < limit) return rtf.format(-Math.max(1, Math.round(v)), unit);
    }
    return rtf.format(-Math.max(1, Math.round(s / 31557600)), 'year');
  }

  function unitFmt(value, unit, digits) {
    return new Intl.NumberFormat(locale(), { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: digits }).format(value);
  }

  function fmtDistance(km) {
    if (km == null || Number.isNaN(Number(km))) return '–';
    if (imperial()) {
      const mi = km * 0.621371;
      if (mi < 0.2) return unitFmt(Math.round((mi * 5280) / 10) * 10, 'foot', 0);
      return unitFmt(mi, 'mile', mi < 10 ? 1 : 0);
    }
    if (km < 1) return unitFmt(Math.round((km * 1000) / 10) * 10, 'meter', 0);
    return unitFmt(km, 'kilometer', km < 10 ? 1 : 0);
  }

  function fmtVolume(l) {
    if (l == null || Number.isNaN(Number(l))) return '–';
    if (imperial()) {
      const gal = l * 0.264172;
      return unitFmt(gal, 'gallon', gal < 10 ? 1 : 0);
    }
    /* capital L in every language: a lowercase l reads as the digit 1 */
    return unitFmt(l, 'liter', l < 10 ? 1 : 0).replace(/(^|[\s\u00A0\u202F])l(?=$|[\s\u00A0\u202F])/, '$1L');
  }

  function fmtMass(kg) {
    if (kg == null || Number.isNaN(Number(kg))) return '–';
    if (imperial()) {
      const lb = kg * 2.20462;
      if (lb < 1) return unitFmt(lb * 16, 'ounce', 1);
      return unitFmt(lb, 'pound', lb < 10 ? 1 : 0);
    }
    if (kg < 1) return unitFmt(kg * 1000, 'gram', 0);
    return unitFmt(kg, 'kilogram', kg < 10 ? 1 : 0);
  }

  function fmtCoords(lat, lon, digits = 2) {
    const la = Number(lat);
    const lo = Number(lon);
    if (lat == null || lon == null || !Number.isFinite(la) || !Number.isFinite(lo)) return '–';
    return `${la.toFixed(digits)}, ${lo.toFixed(digits)}`;
  }

  function stripText(s, max = 240) {
    const text = String(s ?? '').replace(/\s+/g, ' ').trim();
    if (text.length <= max) return text;
    return text.slice(0, Math.max(0, max - 1)).replace(/\s+\S*$/, '') + '…';
  }

  return {
    h, clear, uid, debounce, haversine, bearing, compass, compassLabel, clamp, round,
    daysUntil, todayISO, parseDate, sanitizeUrl, fmtNumber, fmtDate, fmtAge,
    fmtDistance, fmtVolume, fmtMass, fmtCoords, stripText,
  };
});
