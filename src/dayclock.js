/**
 * « Ta journée type » (Statistiques > Habitudes, and the page of a game): how a day of play is spread
 * over the 24 hours. Used by the window and the tests.
 *
 * The average is counted on the days where the player played (a day goes from 1:00 to 1:00, Paris time,
 * like everywhere else): « 34 min between 21:00 and 22:00 » means 34 minutes on a day of play.
 * The hours are those of the PC's clock. Two games open together count once: an hour has 60 minutes.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const LGTime = node ? require('./lgtime') : root.LGTime;

  const MINUTE = 60000;
  /** Under this many days of play the page says the average is still young. */
  const MIN_DAYS = 3;
  /** The busiest stretch: the shortest one with half of the playtime; nothing is said if it is longer than this. */
  const STRETCH_SHARE = 0.5;
  const STRETCH_MAX = 8;
  /** Outer ring of the clock, in minutes: the first one above the longest hour. */
  const SCALES = [2, 5, 10, 20, 30, 40, 60];
  /** Same moments of the day as the player types (src/playertype.js). */
  const PARTS = [['morning', 6, 12], ['day', 12, 18], ['evening', 18, 22], ['night', 22, 30]];

  /** The time spent playing, without the overlaps: [[start, end]], sorted. */
  function union(list) {
    const out = [];
    for (const [a, b] of list.sort((x, y) => x[0] - y[0])) {
      const last = out[out.length - 1];
      if (last && a <= last[1]) last[1] = Math.max(last[1], b);
      else out.push([a, b]);
    }
    return out;
  }

  /** Whole percentages that add up to 100. */
  function percents(values) {
    const total = values.reduce((a, v) => a + v, 0);
    if (!total) return values.map(() => 0);
    const raw = values.map((v) => (v / total) * 100);
    const out = raw.map(Math.floor);
    let left = 100 - out.reduce((a, v) => a + v, 0);
    for (const i of raw.map((v, k) => k).sort((x, y) => (raw[y] - out[y]) - (raw[x] - out[x]))) { if (left <= 0) break; out[i]++; left--; }
    return out;
  }

  /** The shortest run of hours (past midnight allowed) holding half of the playtime, the fullest one if several. */
  function stretchOf(hours, total) {
    for (let len = 1; len <= STRETCH_MAX; len++) {
      let best = null;
      for (let h = 0; h < 24; h++) {
        let ms = 0;
        for (let k = 0; k < len; k++) ms += hours[(h + k) % 24];
        if (!best || ms > best.ms) best = { from: h, to: (h + len) % 24, len, ms };
      }
      if (best.ms >= total * STRETCH_SHARE) return { from: best.from, to: best.to, len, pct: Math.round((best.ms / total) * 100) };
    }
    return null;
  }

  /**
   * sessions: [{ gameId, start, end }]; from / to: the period; game: only this one.
   * → { total, days, avg, hours: [24 averages, ms], peak, scale (minutes), stretch, parts: [{ id, from, to, pct }], few }
   *   or null when nothing was played.
   */
  function compute(sessions, { from = 0, to = Infinity, game = null } = {}) {
    const spans = union((sessions || [])
      .filter((s) => s && s.end > s.start && s.end > from && s.start < to && (!game || s.gameId === game))
      .map((s) => [Math.max(s.start, from), Math.min(s.end, to)]));
    const sums = new Array(24).fill(0);
    const days = new Set();
    for (const [a, b] of spans) {
      for (let t = a; t < b;) {
        const d = new Date(t);
        // the next full hour of the PC's clock, also on the nights where it changes
        const next = t + (60 - d.getMinutes()) * MINUTE - d.getSeconds() * 1000 - d.getMilliseconds();
        const end = Math.min(next, b);
        sums[d.getHours()] += end - t;
        t = end;
      }
      for (let k = LGTime.dayKey(a), last = LGTime.dayKey(b - 1); k <= last; k = LGTime.addDays(k, 1)) days.add(k);
    }
    const total = sums.reduce((a, v) => a + v, 0);
    if (total < MINUTE) return null;
    const n = days.size;
    const hours = sums.map((v) => v / n);
    const max = Math.max(...sums);
    const longest = max / n / MINUTE;
    const share = percents(PARTS.map(([, a, b]) => { let ms = 0; for (let h = a; h < b; h++) ms += sums[h % 24]; return ms; }));
    return {
      total, days: n, avg: total / n, hours, peak: sums.indexOf(max),
      scale: SCALES.find((m) => longest <= m) || 60,
      stretch: stretchOf(sums, total),
      parts: PARTS.map(([id, a, b], i) => ({ id, from: a, to: b % 24, pct: share[i] })),
      few: n < MIN_DAYS,
    };
  }

  const api = { MIN_DAYS, STRETCH_MAX, SCALES, PARTS, compute, union, percents, stretchOf };
  if (node) module.exports = api;
  else root.DayClock = api;
})(typeof window !== 'undefined' ? window : globalThis);
