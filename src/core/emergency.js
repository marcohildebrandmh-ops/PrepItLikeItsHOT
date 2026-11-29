/*
  Emergency numbers from official.json (countries.<cc>.emergencyNumbers).
  primary(cc) -> [{ kind, number }]: the general number when defined, otherwise the unique
    police / fire / ambulance numbers. Without a country, or for a country without data: 112.
  label(cc)   -> "112", "110 / 119", for buttons and sentences.
  list(cc)    -> every dialable number [{ kind, number, labelKey }]; non-number keys such as
    source or notes are skipped, and values must look like a phone number.
  telHref(n)  -> "tel:..." with only dialable characters.
*/
P.define('emergency', (use) => {
  const FALLBACK = '112';
  const PRIMARY_KINDS = ['police', 'fire', 'ambulance'];
  const ORDER = ['general', 'police', 'fire', 'ambulance', 'alt', 'sms'];
  const SKIP = new Set(['source', 'sources', 'notes', 'note', 'url', 'verifiedAt']);
  const NUMBER_RE = /^\+?[\d\s*#-]{2,}$/;

  function numbersOf(cc) {
    if (!cc) return null;
    const nums = use('data').get('official')?.countries?.[cc]?.emergencyNumbers;
    return nums && typeof nums === 'object' && !Array.isArray(nums) ? nums : null;
  }

  function values(v) {
    if (v == null) return [];
    if (Array.isArray(v)) return v.flatMap(values);
    if (typeof v === 'object') return values(v.number ?? v.phone ?? null);
    const s = String(v).trim();
    return NUMBER_RE.test(s) ? [s] : [];
  }

  function primary(cc) {
    const nums = numbersOf(cc);
    if (!nums) return [{ kind: 'general', number: FALLBACK }];
    const general = values(nums.general);
    if (general.length) return [{ kind: 'general', number: general[0] }];
    const out = [];
    const seen = new Set();
    for (const kind of PRIMARY_KINDS) {
      const [n] = values(nums[kind]);
      if (n && !seen.has(n)) {
        seen.add(n);
        out.push({ kind, number: n });
      }
    }
    return out.length ? out : [{ kind: 'general', number: FALLBACK }];
  }

  function label(cc) {
    return primary(cc).map((p) => p.number).join(' / ');
  }

  function list(cc) {
    const nums = numbersOf(cc);
    if (!nums) return [{ kind: 'general', number: FALLBACK, labelKey: 'shell.emergency.kinds.general' }];
    const kinds = Object.keys(nums).filter((k) => !SKIP.has(k))
      .sort((a, b) => {
        const ia = ORDER.indexOf(a);
        const ib = ORDER.indexOf(b);
        return (ia < 0 ? ORDER.length : ia) - (ib < 0 ? ORDER.length : ib);
      });
    const out = [];
    for (const kind of kinds) {
      for (const number of values(nums[kind])) out.push({ kind, number, labelKey: `shell.emergency.kinds.${kind}` });
    }
    return out.length ? out : [{ kind: 'general', number: FALLBACK, labelKey: 'shell.emergency.kinds.general' }];
  }

  const telHref = (n) => `tel:${String(n).replace(/[^\d+*#]/g, '')}`;

  return { primary, label, list, telHref, FALLBACK };
});
