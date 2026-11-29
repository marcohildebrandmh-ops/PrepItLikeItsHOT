/*
  Rough educational blast model. Reference distances are for a 1 kt explosion and are scaled:
  overpressure ranges with the cube root of yield, the maximum fireball radius with W^0.4 and
  the 3rd-degree-burn range with W^0.41. Sources are listed in SOURCES below and shown in the UI.
*/
P.define('blast', () => {
  const KM_PER_FT = 0.0003048;
  const KM_PER_MI = 1.609344;
  const KMH_PER_MPH = 1.609344;
  const SURFACE_THERMAL_FACTOR = 0.18 / 0.35;

  const SOURCES = [
    { id: 'gd', title: 'Glasstone & Dolan (eds.), The Effects of Nuclear Weapons, 3rd ed., US DoD / ERDA, 1977 (OSTI 6852629)', url: 'https://www.osti.gov/biblio/6852629' },
    { id: 'gd2', title: 'Glasstone & Dolan 1977, ch. 2, §2.03 (fireball size) and §2.127 (breakaway radius) – fourmilab mirror', url: 'https://www.fourmilab.ch/etexts/www/effects/eonw_2.pdf' },
    { id: 'gd3', title: 'Glasstone & Dolan 1977, ch. 3, §3.73 and Figs. 3.73b/c (1 kt overpressure curves, cube-root scaling)', url: 'https://www.fourmilab.ch/etexts/www/effects/eonw_3.pdf' },
    { id: 'gd7', title: 'Glasstone & Dolan 1977, ch. 7, §7.88 and §7.101 (thermal partition, surface bursts)', url: 'https://www.fourmilab.ch/etexts/www/effects/eonw_7.pdf' },
    { id: 'gd9', title: 'Glasstone & Dolan 1977, ch. 9, §9.93–9.97 and Table 9.93 (idealized fallout contours)', url: 'https://www.fourmilab.ch/etexts/www/effects/eonw_9.pdf' },
    { id: 'nwfaq', title: 'Sublette, Nuclear Weapons FAQ, section 5.6 (scaling constants for blast and burns)', url: 'https://nuclearweaponarchive.org/Nwfaq/Nfaq5.html' },
  ];

  // Distances in km for 1 kt. "airburst" = the largest ground range reached at the optimum height
  // of burst for each effect; "surface" = contact surface burst (height of burst 0).
  const REF_1KT = {
    airburst: {
      fireball: { km: 220 * KM_PER_FT, exp: 0.4, src: 'gd2', note: 'Assumption: R_max ≈ 2 × R_breakaway = 2 × 110 W^0.4 ft (breakaway radius from G&D §2.127; the factor 2 is not from G&D)', assumption: true },
      psi20: { km: 0.28, exp: 1 / 3, src: 'nwfaq', note: '20 psi: constant 0.28 km (NWFAQ 5.6.2); G&D Fig. 3.73b peak ≈ 0.29 km' },
      psi5: { km: 0.71, exp: 1 / 3, src: 'nwfaq', note: '5 psi: constant 0.71 km (NWFAQ 5.6.2); G&D Fig. 3.73c peak ≈ 0.70 km' },
      psi1: { km: 2.2, exp: 1 / 3, src: 'nwfaq', note: '1 psi: constant 2.2 km (NWFAQ 5.6.2); G&D Fig. 3.73c peak ≈ 2.13 km' },
      thermal3: { km: 0.67, exp: 0.41, src: 'nwfaq', note: '3rd-degree burns: r = 0.67 Y^0.41 km, clear air (NWFAQ 5.6.1.1)' },
    },
    surface: {
      fireball: { km: 290 * KM_PER_FT, exp: 0.4, src: 'gd2', note: 'Assumption: R_max ≈ 2 × 145 W^0.4 ft for a contact surface burst (breakaway radius from G&D §2.127; the factor 2 is not from G&D)', assumption: true },
      psi20: { km: 710 * KM_PER_FT, exp: 1 / 3, src: 'gd3', note: '20 psi at height of burst 0: ≈ 710 ft, read from G&D Fig. 3.73b' },
      psi5: { km: 1480 * KM_PER_FT, exp: 1 / 3, src: 'gd3', note: '5 psi at height of burst 0: ≈ 1,480 ft, interpolated between the 4 and 6 psi curves of G&D Fig. 3.73c' },
      psi1: { km: 3780 * KM_PER_FT, exp: 1 / 3, src: 'gd3', note: '1 psi at height of burst 0: ≈ 3,780 ft, read from G&D Fig. 3.73c' },
      thermal3: { km: 0.67 * SURFACE_THERMAL_FACTOR ** 0.41, exp: 0.41, src: 'gd7', note: 'Air-burst burn formula with W × 0.18/0.35 (effective thermal partition 0.18 vs 0.35, G&D §7.101, §7.88)' },
    },
  };

  const EFFECTS = ['fireball', 'psi20', 'psi5', 'thermal3', 'psi1'];
  const PRESETS = [15, 100, 1000];
  const MIN_KT = 0.01;
  const MAX_KT = 100000;

  // G&D Table 9.93: unit-time (H+1) reference dose-rate contours for a contact surface burst,
  // W in kt, 15 mph effective wind. [coefficient, exponent] in statute miles.
  const FALLOUT_TABLE = [
    { rate: 100, down: [8.9, 0.45], width: [0.38, 0.60], gz: [0.39, 0.42] },
    { rate: 10, down: [24, 0.45], width: [1.4, 0.53], gz: [0.68, 0.41] },
    { rate: 1, down: [40, 0.45], width: [3.3, 0.48], gz: [1.5, 0.41] },
  ];

  const clampKt = (kt) => Math.min(MAX_KT, Math.max(MIN_KT, Number(kt) || 0));

  function radii(yieldKt, { burst = 'airburst' } = {}) {
    const w = clampKt(yieldKt);
    const type = burst === 'surface' ? 'surface' : 'airburst';
    const ref = REF_1KT[type];
    const out = { yieldKt: w, burst: type };
    for (const id of EFFECTS) out[id] = ref[id].km * w ** ref[id].exp;
    out.formula = EFFECTS.map((id) => `${id}: r(W) = ${round(ref[id].km, 3)} km × W^${round(ref[id].exp, 3)}`);
    out.reference = EFFECTS.map((id) => ({ id, km1kt: round(ref[id].km, 4), exponent: round(ref[id].exp, 4), note: ref[id].note, source: ref[id].src }));
    out.sources = SOURCES;
    return out;
  }

  function round(n, d) {
    const f = 10 ** d;
    return Math.round(n * f) / f;
  }

  // Downwind scaling factor from Glasstone & Dolan §9.97 (divisor 60 above 15 mph,
  // 30 below), stated to hold for effective winds of about 8 to 45 mph.
  function windFactor(windKmh) {
    const mph = Math.min(45, Math.max(8, (Number(windKmh) || 0) / KMH_PER_MPH));
    return mph >= 15 ? 1 + (mph - 15) / 60 : 1 + (mph - 15) / 30;
  }

  function fallout(yieldKt, windKmh) {
    const w = clampKt(yieldKt);
    const mphRaw = (Number(windKmh) || 0) / KMH_PER_MPH;
    const f = windFactor(windKmh);
    const contours = FALLOUT_TABLE.map((row) => ({
      rate: row.rate,
      downwindKm: row.down[0] * w ** row.down[1] * f * KM_PER_MI,
      maxWidthKm: row.width[0] * w ** row.width[1] * KM_PER_MI,
      gzWidthKm: row.gz[0] * w ** row.gz[1] * KM_PER_MI,
    }));
    return {
      yieldKt: w, windKmh: Number(windKmh) || 0, factor: f,
      windInRange: mphRaw >= 8 && mphRaw <= 45,
      contours,
      source: SOURCES.find((s) => s.id === 'gd9'),
    };
  }

  // Destination point on a sphere from a start point, bearing (deg) and distance (km).
  function destination(lat, lon, bearingDeg, km) {
    const R = 6371.0088;
    const d = km / R;
    const b = (bearingDeg * Math.PI) / 180;
    const p1 = (lat * Math.PI) / 180;
    const l1 = (lon * Math.PI) / 180;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [(p2 * 180) / Math.PI, ((((l2 * 180) / Math.PI) + 540) % 360) - 180];
  }

  // Illustrative cigar shape after G&D Fig. 9.93: semicircle upwind (radius = half the ground-zero
  // width), widening to the maximum width at about 40 % of the downwind distance, closing at the tip.
  function shape(contour, steps = 28) {
    const r0 = contour.gzWidthKm / 2;
    const half = Math.max(r0, contour.maxWidthKm / 2);
    const L = Math.max(contour.downwindKm, r0 * 2);
    const peak = 0.4 * L;
    const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;
    const side = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = (L * i) / steps;
      const y = x <= peak ? r0 + (half - r0) * ease(x / peak) : half * Math.sqrt(Math.max(0, 1 - ((x - peak) / (L - peak)) ** 2));
      side.push([x, y]);
    }
    const back = [];
    for (let i = 1; i < 12; i += 1) {
      const a = Math.PI / 2 + (Math.PI * i) / 12;
      back.push([r0 * Math.cos(a), -r0 * Math.sin(a)]);
    }
    const right = side.slice().reverse().map(([x, y]) => [x, -y]);
    return [...side, ...right, ...back];
  }

  // Polygon in [lat, lon] pairs; towardDeg is the direction the fallout drifts to.
  function falloutPolygon(lat, lon, towardDeg, contour) {
    return shape(contour).map(([x, y]) => {
      const dist = Math.hypot(x, y);
      if (dist < 1e-9) return [lat, lon];
      const ang = (Math.atan2(y, x) * 180) / Math.PI;
      return destination(lat, lon, (towardDeg + ang + 360) % 360, dist);
    });
  }

  return {
    radii, fallout, falloutPolygon, destination, windFactor,
    EFFECTS, PRESETS, REF_1KT, SOURCES, MIN_KT, MAX_KT,
    REFERENCE_WIND_KMH: 15 * KMH_PER_MPH,
  };
});
