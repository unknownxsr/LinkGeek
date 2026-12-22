/* Linkgeek — Compétitif → « Échauffement » (Aim Trainer): rules of the three exercises, scores, daily gauge and aim ranks.
 * Loaded by Node (src/competitive.js, tests) and by the page (<script src="../src/aim.js"> → window.AIM).
 *
 * Scores are ALWAYS recomputed here from the raw counts of a run (hits, shots, times): the page never sends a score.
 * The same limits are written in firebase/database.rules.json (aim/{uid}/ex/…): keep both in step.
 * Ranks (names and insignia) are Linkgeek's own: nothing is taken from a game or another aim trainer.
 */
(function () {
  // dur = seconds of play. cap = highest score the rules accept (above the best a human can do, below nonsense).
  // floor → ref = the scores that count 0 → 100 for the aim rank (floor: what anyone gets, ref: an excellent player).
  const EXERCISES = {
    cibles: { name: 'Cibles', dur: 30, cap: 15000, floor: 0, ref: 8500 },
    suivi: { name: 'Suivi', dur: 30, cap: 10000, floor: 3000, ref: 9000 },
    stop: { name: 'Stop', dur: 40, cap: 6000, floor: 800, ref: 3000 },
  };
  const EX_IDS = Object.keys(EXERCISES);
  const RT_MIN = 150; const RT_MAX = 1500;        // Stop: a click faster than 150 ms is not a human reaction
  const CIBLES_RATE = 6;                          // Cibles: no more than 6 hits a second
  const STOP_GAP = 0.6;                           // Stop: at least 0.6 s between two targets
  // Horizontal field of view on a 16:9 screen, as each game shows it by default
  const FOV = { valorant: 103, cs2: 106.26, apex: 106.26, overwatch: 103, fortnite: 80, r6: 91.49 };
  const FOV_DEFAULT = 103;
  const DEG_DEFAULT = 0.0346;                     // degrees per mouse count when the profile has no sensitivity (≈ 33 cm/360 at 800 DPI)

  const int = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  /** Vertical field of view (what the 3D camera needs) for a game's horizontal one. */
  function vfov(game) {
    const h = (FOV[game] || FOV_DEFAULT) * Math.PI / 180;
    return 2 * Math.atan(Math.tan(h / 2) / (16 / 9)) * 180 / Math.PI;
  }
  /** Points of one Stop hit: fast = 100, slow = 10. */
  const stopPoints = (ms) => Math.max(10, Math.min(100, Math.round((1150 - ms) / 10)));

  /**
   * Checks the raw result of a run and computes what is kept: { ex, score, acc (0–100), rt (ms or null), hits }.
   * raw — cibles: { hits, shots, gaps:[ms between hits] } · suivi: { on, total } (ms) · stop: { times:[ms], shown }.
   * Returns null when the numbers are impossible (the run is then ignored).
   */
  function result(ex, raw) {
    const E = EXERCISES[ex]; const r = raw && typeof raw === 'object' ? raw : null;
    if (!E || !r) return null;
    if (ex === 'cibles') {
      const hits = int(r.hits); const shots = int(r.shots);
      if (hits === null || shots === null || hits > shots || hits > E.dur * CIBLES_RATE || shots > E.dur * 20) return null;
      const acc = shots ? hits / shots : 0;
      const gaps = Array.isArray(r.gaps) ? r.gaps.filter((g) => Number.isFinite(g) && g > 0 && g < 10000) : [];
      const rt = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
      return { ex, score: Math.min(E.cap, Math.round(hits * 100 * acc)), acc: Math.round(acc * 100), rt, hits };
    }
    if (ex === 'suivi') {
      const on = Number(r.on); const total = Number(r.total);
      if (!(total >= E.dur * 900) || !(total <= E.dur * 1100) || !(on >= 0) || on > total) return null;
      const acc = on / total;
      return { ex, score: Math.min(E.cap, Math.round(acc * 10000)), acc: Math.round(acc * 100), rt: null, hits: 0 };
    }
    const shown = int(r.shown); const times = Array.isArray(r.times) ? r.times : null;
    if (shown === null || !times || times.length > shown || shown > Math.ceil(E.dur / STOP_GAP)) return null;
    if (times.some((t) => !Number.isFinite(t) || t < RT_MIN || t > RT_MAX)) return null;
    const score = times.reduce((a, t) => a + stopPoints(t), 0);
    const rt = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;
    return { ex, score: Math.min(E.cap, score), acc: shown ? Math.round(times.length / shown * 100) : 0, rt, hits: times.length };
  }

  /**
   * « Échauffement du jour », 0–100 %: each different exercise done today fills 30 %, each exercise done again 10 %,
   * and doing all three gives the last 10 %: the three exercises once = warmed up. `runs` = ids of today's runs.
   */
  function gauge(runs) {
    const list = (Array.isArray(runs) ? runs : []).filter((x) => EX_IDS.includes(x));
    const distinct = new Set(list).size;
    return Math.min(100, distinct * 30 + (list.length - distinct) * 10 + (distinct === EX_IDS.length ? 10 : 0));
  }

  /* ---- aim ranks: one rating 0–100 from the best score of each exercise ---- */
  const RANKS = [
    { key: 'recrue', name: 'Recrue', min: 0 },
    { key: 'tireur', name: 'Tireur', min: 15 },
    { key: 'appliqué', name: 'Appliqué', min: 30 },
    { key: 'précis', name: 'Précis', min: 45 },
    { key: 'affûté', name: 'Affûté', min: 58 },
    { key: 'chirurgical', name: 'Chirurgical', min: 70 },
    { key: 'implacable', name: 'Implacable', min: 82 },
    { key: 'légende', name: 'Légende de la visée', min: 93 },
  ];
  /** 0–100 for one exercise. */
  const points = (ex, best) => { const E = EXERCISES[ex]; return E && best > 0 ? Math.max(0, Math.min(100, Math.round((best - E.floor) / (E.ref - E.floor) * 100))) : 0; };
  /** The overall rating: the average of the three exercises (an exercise never played counts 0). */
  function rating(best) { const b = best || {}; return Math.round(EX_IDS.reduce((a, ex) => a + points(ex, b[ex]), 0) / EX_IDS.length); }
  /** { index, key, name, min, next (rating of the next rank or null), rating } */
  function rank(r) {
    const v = Math.max(0, Math.min(100, Number(r) || 0));
    let i = 0; for (let k = 0; k < RANKS.length; k++) if (v >= RANKS[k].min) i = k;
    return { index: i, key: RANKS[i].key, name: RANKS[i].name, min: RANKS[i].min, next: RANKS[i + 1] ? RANKS[i + 1].min : null, rating: v };
  }
  /** The rank insignia, drawn here: a ring whose notches fill up with the rank (8 notches), a dot at the centre from rank 5. */
  function insignia(index, size = 44) {
    const n = RANKS.length; const c = 22; const out = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 2; const a2 = ((k + 0.72) / n) * Math.PI * 2 - Math.PI / 2;
      const p = (ang, r) => `${(c + Math.cos(ang) * r).toFixed(2)} ${(c + Math.sin(ang) * r).toFixed(2)}`;
      out.push(`<path d="M${p(a, 17)} A17 17 0 0 1 ${p(a2, 17)}" class="${k <= index ? 'on' : ''}"/>`);
    }
    const core = index >= 4 ? `<circle cx="22" cy="22" r="${index >= 6 ? 6 : 3.5}" class="core"/>` : '';
    const cross = index >= 2 ? '<path d="M22 9v6M22 29v6M9 22h6M29 22h6" class="tick"/>' : '';
    return `<svg class="aim-ins r${index}" viewBox="0 0 44 44" width="${size}" height="${size}" style="width:${size}px;height:${size}px;max-width:none" aria-hidden="true">${out.join('')}${cross}${core}</svg>`;
  }

  /** Degrees turned per mouse count for a profile line ({ sens } typed in the game), or the default. `SENS` = src/sens.js. */
  function degPerCount(SENS, game, sens) {
    const d = SENS && typeof SENS.degPerCount === 'function' ? SENS.degPerCount(game, sens) : null;
    return d && d > 0 && d < 5 ? { deg: d, fromProfile: true } : { deg: DEG_DEFAULT, fromProfile: false };
  }

  const AIM = { EXERCISES, EX_IDS, RANKS, FOV, RT_MIN, RT_MAX, STOP_GAP, DEG_DEFAULT, vfov, stopPoints, result, gauge, points, rating, rank, insignia, degPerCount };
  if (typeof module !== 'undefined' && module.exports) module.exports = AIM;
  else window.AIM = AIM;
})();
