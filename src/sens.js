/**
 * Linkgeek — Compétitif: the ONLY place where the sensitivity factors of each game live, with the maths
 * of the Labo souris. Pure functions, no Electron: loaded by the main process and the tests (require)
 * and by the page (<script src="../src/sens.js"> → window.SENS).
 *
 * `yaw` = degrees the camera turns for ONE count of the mouse, at in-game sensitivity 1 (hip fire).
 * In these six games hip-fire rotation does not depend on the field of view, so
 *     degrees for one count = yaw × sensitivity          cm for 360° = 360 / (yaw × sensitivity × DPI) × 2.54
 *
 * Sources (checked on 2026-12-20; two independent converters that agree on every value):
 *   - https://csdb.gg/sensitivity-converter/                      (CS2, Valorant, Apex, Overwatch 2, Fortnite, R6)
 *   - https://steamdb.com/en/tools/sens-converter/fortnite        (percent, 0.005555° per count for each percent, steps of 0.1 %)
 *   - https://steamdb.com/en/tools/sens-converter/rainbow-six-siege (0.00573° per count at sensitivity 1, default multiplier 0.02)
 *   - Ubisoft, « FOV and input sensitivity » (2019): hip-fire yaw = input × MouseSensitivityMultiplierUnit × slider,
 *     slider 1–100 whole numbers, multiplier 0.02 by default, no FOV term.
 * Particular cases, handled exactly rather than approximately:
 *   - Fortnite: the setting is a PERCENT (8.0 % in the menu, 0.080 in the file); yaw is per percent.
 *   - Rainbow Six Siege: whole numbers only, and the factor is only right with the default multiplier 0.02
 *     (yaw = slider × multiplier × 180/π / 200); another multiplier is passed as `mult`.
 *   - Overwatch 2: its own small factor (0.0066) on a 0–100 scale with two decimals.
 * `step` = the smallest change the game's menu accepts: a converted value is rounded to it, and the page
 * shows the real cm/360° after rounding.
 */
(function (rootObj) {
  const CM_PER_INCH = 2.54;
  const R6_DEFAULT_MULT = 0.02;

  const GAMES = {
    valorant: { yaw: 0.07, step: 0.001, min: 0.001, max: 10, unit: '' },
    cs2: { yaw: 0.022, step: 0.01, min: 0.01, max: 100, unit: '' },
    fortnite: { yaw: 0.005555, step: 0.1, min: 0.1, max: 100, unit: '%' },
    apex: { yaw: 0.022, step: 0.1, min: 0.1, max: 20, unit: '' },
    overwatch: { yaw: 0.0066, step: 0.01, min: 0.01, max: 100, unit: '' },
    r6: { yaw: 0.00572957795, step: 1, min: 1, max: 100, unit: '', mult: R6_DEFAULT_MULT },
  };
  const POLLING_STEPS = [125, 250, 500, 1000, 2000, 4000, 8000];
  const REACTION_MIN = 100;   // faster than this is a guess, not a reaction
  const REACTION_MAX = 2000;
  const REACTION_TRIALS = 5;

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

  /** Degrees for one mouse count in this game at this sensitivity (R6: `mult` when it is not the default 0.02). */
  function degPerCount(key, sens, mult) {
    const g = GAMES[key]; const s = num(sens);
    if (!g || !s) return null;
    const k = g.mult ? (num(mult) || g.mult) / g.mult : 1;
    return g.yaw * s * k;
  }
  /** Centimetres of mouse travel for a full turn. */
  function cm360(key, sens, dpi, mult) {
    const d = degPerCount(key, sens, mult); const p = num(dpi);
    return d && p ? (360 / d) / p * CM_PER_INCH : null;
  }
  /** eDPI as players quote it: DPI × the number typed in the game (only comparable inside one game). */
  function edpi(sens, dpi) { const s = num(sens), p = num(dpi); return s && p ? s * p : null; }

  /** Rounds to the game's step without floating-point dust, inside the game's range. */
  function roundToStep(key, sens) {
    const g = GAMES[key]; const s = num(sens);
    if (!g || !s) return null;
    const dec = Math.max(0, Math.round(-Math.log10(g.step)));
    const r = Number((Math.round(s / g.step) * g.step).toFixed(dec));
    return Math.min(g.max, Math.max(g.min, r));
  }
  /** Same rotation in another game: { exact, rounded } (rounded = what the menu of `to` accepts). */
  function convert(from, sens, to, multFrom, multTo) {
    const d = degPerCount(from, sens, multFrom); const unit = degPerCount(to, 1, multTo);
    if (!d || !unit) return null;
    const exact = d / unit;
    return { exact, rounded: roundToStep(to, exact) };
  }
  /** The sensitivity that gives this cm/360° in a game: { exact, rounded }. */
  function sensForCm360(key, cm, dpi, mult) {
    const unit = degPerCount(key, 1, mult); const c = num(cm), p = num(dpi);
    if (!unit || !c || !p) return null;
    const exact = 360 * CM_PER_INCH / (c * p * unit);
    return { exact, rounded: roundToStep(key, exact) };
  }

  /** Real DPI from a slide of `cm` centimetres that produced `counts` counts. */
  function realDpi(counts, cm) {
    const n = Math.abs(Number(counts)); const c = num(cm);
    return n > 0 && c ? Math.round(n / (c / CM_PER_INCH)) : null;
  }
  /** Gap between the measured and the announced DPI, in percent (+ = the mouse is faster than announced). */
  function dpiGap(real, announced) {
    const r = num(real), a = num(announced);
    return r && a ? Math.round((r - a) / a * 1000) / 10 : null;
  }

  /**
   * Polling rate from the timestamps (ms) of raw mouse events while the mouse moves.
   * Events are grouped in 50 ms slices; slices where the mouse barely moved are ignored. The rate is the
   * 95th percentile of the slices (a mouse only reports when it moved, so slow moments read low),
   * `nominal` the closest standard rate, `stability` the share of fast slices that hold that rate (0–100).
   */
  function pollingStats(times) {
    const t = (Array.isArray(times) ? times : []).filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
    if (t.length < 40) return null;
    const SLICE = 50; const t0 = t[0];
    const slices = new Map(); // slice index → [events, first time, last time]
    for (const x of t) { const k = Math.floor((x - t0) / SLICE); const c = slices.get(k); if (c) { c[0]++; c[2] = x; } else slices.set(k, [1, x, x]); }
    const last = Math.floor((t[t.length - 1] - t0) / SLICE);
    const rates = [];
    // inside a slice the rate comes from the real spacing of the events, so 125 Hz does not read 120 or 140
    for (const [k, [n, a, b]] of slices) { if (k !== 0 && k !== last && n >= 3 && b > a) rates.push((n - 1) / (b - a) * 1000); }
    if (rates.length < 10) return null;
    rates.sort((a, b) => a - b);
    const at = (q) => rates[Math.min(rates.length - 1, Math.floor(q * rates.length))];
    const hz = Math.round(at(0.95));
    // stability: among the slices where the mouse really moved (at least half the peak), the share that holds the peak rate (±10 %)
    const fast = rates.filter((x) => x >= hz * 0.5);
    const steady = fast.filter((x) => Math.abs(x - hz) <= hz * 0.1).length;
    let nominal = POLLING_STEPS[0];
    for (const s of POLLING_STEPS) if (Math.abs(Math.log(hz / s)) < Math.abs(Math.log(hz / nominal))) nominal = s;
    return { hz, nominal, stability: Math.round(steady / fast.length * 100), slices: rates.length };
  }

  /** Average and best of a reaction test; null unless every trial is a plausible reaction. */
  function reactionStats(trials) {
    const t = (Array.isArray(trials) ? trials : []).map((x) => Math.round(Number(x)));
    if (t.length !== REACTION_TRIALS || t.some((x) => !(x >= REACTION_MIN && x <= REACTION_MAX))) return null;
    return { avg: Math.round(t.reduce((a, b) => a + b, 0) / t.length), best: Math.min(...t), trials: t };
  }

  /** Displayed frames per second from the timestamps (ms) of animation frames (median interval, robust to a hiccup). */
  function frameRate(times) {
    const t = (Array.isArray(times) ? times : []).filter((x) => typeof x === 'number' && Number.isFinite(x));
    if (t.length < 30) return null;
    const gaps = [];
    for (let i = 1; i < t.length; i++) { const g = t[i] - t[i - 1]; if (g > 0) gaps.push(g); }
    if (gaps.length < 20) return null;
    gaps.sort((a, b) => a - b);
    return Math.round(1000 / gaps[Math.floor(gaps.length / 2)]);
  }

  const SENS = { GAMES, POLLING_STEPS, REACTION_MIN, REACTION_MAX, REACTION_TRIALS, CM_PER_INCH, R6_DEFAULT_MULT,
    degPerCount, cm360, edpi, roundToStep, convert, sensForCm360, realDpi, dpiGap, pollingStats, reactionStats, frameRate };
  if (typeof module !== 'undefined' && module.exports) module.exports = SENS;
  else rootObj.SENS = SENS;
})(typeof window !== 'undefined' ? window : globalThis);
