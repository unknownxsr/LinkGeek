/**
 * The page of one game in Statistiques: its figures, its curve and the next hours milestone.
 *
 * Everything comes from the sessions Linkgeek tracked (the running one included). Days, weeks and months are
 * Linkgeek ones (they turn at 1:00 in Paris, src/lgtime.js). Loaded by the renderer (window.GameStats) and the tests.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const LG = node ? require('./lgtime') : root.LGTime;

  const MIN = 60000; const HOUR = 60 * MIN; const DAY = 24 * HOUR;
  const MIN_DAYS = 14;    // a curve never shows less, or two points would look like a trend
  const DAYS_MAX = 45;    // longer: one point per week
  const WEEKS_MAX = 54;   // longer: one point per month
  /** Top of the scale, in minutes: the first one at or above the highest point. */
  const TOPS = [30, 60, 120, 180, 240, 360, 480, 600, 720, 960, 1200, 1440, 1800, 2400, 3000, 3600, 4800, 6000, 9000, 12000, 15000, 18000, 24000, 30000, 45000];

  /** The sessions of the game, cut to the period, oldest first. */
  const cut = (sessions, game, from) => (sessions || []).filter((s) => s.gameId === game && s.end > from && s.end >= s.start)
    .map((s) => ({ start: Math.max(s.start, from), end: s.end, at: s.start })).sort((a, b) => a.start - b.start);

  /**
   * The figures, or null when no session of this game was tracked in the period.
   * @param {{ gameId: string, start: number, end: number }[]} sessions
   * @param {{ game: string, from?: number }} o   from 0: since the beginning
   * @returns {{ ms, count, avg, days, best: { ms, at }, first, last }|null}
   */
  function compute(sessions, { game, from = 0 }) {
    const list = cut(sessions, game, from);
    const ms = list.reduce((a, s) => a + s.end - s.start, 0);
    if (!list.length || ms < 1000) return null;
    const best = list.reduce((a, s) => (s.end - s.start > a.end - a.start ? s : a));
    return { ms, count: list.length, avg: ms / list.length, days: LG.playedDays(list).size, best: { ms: best.end - best.start, at: best.at }, first: list[0].at, last: list[list.length - 1].end };
  }

  /**
   * The curve: time played per day, week or month, from the start of the period (or the first session) to now.
   * @returns {{ unit: 'day'|'week'|'month', points: { at, ms }[], peak: number, top: number }|null}   top: ms at the top of the scale
   */
  function curve(sessions, { game, from = 0, now }) {
    const list = cut(sessions, game, from);
    if (!list.length) return null;
    const today = LG.dayKey(now);
    let first = LG.dayKey(from ? from + LG.RESET_HOUR * HOUR : list[0].start); // a period starts at midnight: its first day is that date
    if (!from && first > LG.addDays(today, 1 - MIN_DAYS)) first = LG.addDays(today, 1 - MIN_DAYS);
    const days = Math.round((LG.dayStartOf(today) - LG.dayStartOf(first)) / DAY) + 1;
    const unit = days <= DAYS_MAX ? 'day' : days <= WEEKS_MAX * 7 ? 'week' : 'month';
    const starts = [];
    if (unit === 'day') for (let k = first; k <= today; k = LG.addDays(k, 1)) starts.push(LG.dayStartOf(k));
    else if (unit === 'week') for (let k = LG.weekKey(LG.dayStartOf(first)); k <= today; k = LG.addDays(k, 7)) starts.push(LG.dayStartOf(k));
    else {
      let { start } = LG.monthStart(LG.dayStartOf(first));
      while (start <= now) { starts.push(start); start = LG.monthStart(start + 32 * DAY).start; }
    }
    const points = starts.map((at) => ({ at, ms: 0 }));
    let i = 0;
    for (const s of list) {
      while (i < starts.length - 1 && starts[i + 1] <= s.start) i++;
      for (let j = i; j < starts.length; j++) {
        const a = j ? starts[j] : -Infinity; const b = j < starts.length - 1 ? starts[j + 1] : Infinity;
        if (a >= s.end) break;
        points[j].ms += Math.max(0, Math.min(s.end, b) - Math.max(s.start, a));
      }
    }
    const peak = points.reduce((p, x, k) => (x.ms > points[p].ms ? k : p), 0);
    const top = (TOPS.find((m) => m * MIN >= points[peak].ms) || Math.ceil(points[peak].ms / (500 * HOUR)) * 500 * 60) * MIN;
    return { unit, points, peak, top };
  }

  /** The next hours milestone of a game: { h, left, pct } (left in seconds), or null after the last one. */
  function nextCap(totalSec, caps) {
    const h = caps.find((x) => x * 3600 > totalSec);
    if (!h) return null;
    const prev = [...caps].reverse().find((x) => x < h) || 0;
    return { h, left: h * 3600 - totalSec, pct: Math.round(((totalSec - prev * 3600) / ((h - prev) * 3600)) * 100) };
  }

  const api = { compute, curve, nextCap, MIN_DAYS, DAYS_MAX, WEEKS_MAX };
  if (node) module.exports = api;
  else root.GameStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
