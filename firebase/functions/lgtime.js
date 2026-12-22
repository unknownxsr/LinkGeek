/**
 * Linkgeek time: the one place that says when a "day" and a "week" start.
 *
 * A Linkgeek day runs from 1:00 to 1:00 (Paris time), for every player wherever they live:
 * the Boutique, the wheel, the login streak, the daily challenges and the days-played streak
 * all turn at the same moment. A Linkgeek week starts on Monday at 1:00 (Paris time): weekly
 * challenges, the weekly leaderboards and the duels. A Linkgeek month starts on the 1st at 1:00.
 *
 * Keys are the Paris date of that start ("YYYY-MM-DD"), so they sort as strings.
 * Loaded by main.js (require), by the renderer (<script>, window.LGTime) and by the Discord bot.
 */
(function (root) {
  const TZ = 'Europe/Paris';
  const RESET_HOUR = 1;
  const H = 3600000;
  const DAY = 24 * H;
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const parts = (t) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
  };
  /** Paris offset from UTC at instant t (ms): +1 h in winter, +2 h in summer. */
  const offset = (t) => { const p = parts(t); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(t / 60000) * 60000; };
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; };
  const ymd = (key) => String(key).split('-').map(Number);
  /** Timestamp of y-m-d at 1:00 in Paris (summer / winter time handled). */
  function at1(y, m, d) {
    const wall = Date.UTC(y, m - 1, d, RESET_HOUR, 0);
    let t = wall - offset(wall);
    t = wall - offset(t);
    return t;
  }

  /** The Linkgeek day of instant t: "YYYY-MM-DD" (the Paris date one hour earlier). */
  function dayKey(t = Date.now()) { const p = parts(t - RESET_HOUR * H); return keyOf(p.y, p.m, p.d); }
  /** Start (1:00 Paris) of the Linkgeek day called key. */
  function dayStartOf(key) { const [y, m, d] = ymd(key); return at1(y, m, d); }
  /** Start of the Linkgeek day containing t. */
  function dayStart(t = Date.now()) { return dayStartOf(dayKey(t)); }
  /** Start of the next Linkgeek day after t (when the day resets). */
  function nextDay(t = Date.now()) { const [y, m, d] = ymd(dayKey(t)); return at1(y, m, d + 1); }
  /** The key n days after (or before, n < 0) the day key. */
  function addDays(key, n) { const [y, m, d] = ymd(key); return keyOf(y, m, d + n); }

  /** The Linkgeek week of instant t: the key of its Monday. */
  function weekKey(t = Date.now()) {
    const k = dayKey(t);
    const [y, m, d] = ymd(k);
    const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = Monday
    return addDays(k, -dow);
  }
  /** Start (Monday 1:00 Paris) of the week called key. */
  function weekStartOf(key) { return dayStartOf(key); }
  /** Start of the Linkgeek week containing t. */
  function weekStart(t = Date.now()) { return dayStartOf(weekKey(t)); }
  /** Start of the next Linkgeek week (when the week resets). */
  function nextWeek(t = Date.now()) { return dayStartOf(addDays(weekKey(t), 7)); }

  /** Start (1st at 1:00 Paris) of the Linkgeek month containing t, with its month (0-11) and year. */
  function monthStart(t = Date.now()) {
    const [y, m] = ymd(dayKey(t));
    return { start: at1(y, m, 1), month: m - 1, year: y };
  }

  /**
   * Weekly hours anti-cheat, reader side (leaderboards, friends, Discord bot).
   * The server rules (database.rules.json) refuse hours above the time elapsed since Monday,
   * and any increase faster than the time elapsed since the previous write; "at" is the
   * server time of that write. Here we keep an entry only if it was written during that week
   * and claims no more hours than the time between the week start and that write: an entry
   * prepared before the week or written after it is ignored. SLACK covers clock differences.
   */
  const SLACK = 15 * 60000;
  function entryOk(e, key, hoursField = 'hours') {
    if (!e || typeof e !== 'object') return false;
    const w0 = weekStartOf(key);
    const w1 = dayStartOf(addDays(key, 7));
    const at = Number(e.at);
    const h = Number(e[hoursField]) || 0;
    if (!Number.isFinite(at) || at < w0 - SLACK || at > w1 + SLACK) return false;
    return h <= Math.max(0, Math.min(at, w1) - w0) / H + 0.25;
  }
  /**
   * Hours I may publish for the week (mirror of the server rules, so an honest player is never refused):
   * no more than the time since the week started, nor more than my last accepted value plus the time since.
   * last = { hours, at } of my last accepted write this week (at: local time), or null.
   */
  function capHours(hours, weekStartMs, last, t = Date.now()) {
    const h = Math.min(168, Math.max(0, Number(hours) || 0));
    let max = Math.max(0, t - weekStartMs) / H;
    if (last) max = Math.min(max, (Number(last.hours) || 0) + Math.max(0, t - Number(last.at)) / H);
    // over the limit: the limit itself, barely rounded down (rounding more would add up a delay at each publish)
    return h <= max ? h : Math.floor(max * 1e4) / 1e4;
  }

  /**
   * The days played (Linkgeek day keys) of a list of sessions { start, end }. Sessions from before
   * "since" (when Linkgeek moved to 1:00 resets) also count on their calendar day, as they did then,
   * so a run of consecutive days is never broken by that change.
   */
  function playedDays(sessions, since = 0) {
    const days = new Set();
    for (const s of sessions) {
      if (!(s.end >= s.start)) continue;
      for (let k = dayKey(s.start), last = dayKey(s.end); k <= last; k = addDays(k, 1)) days.add(k);
      if (s.start < since) {
        for (let d = new Date(s.start); d.getTime() <= s.end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
          days.add(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
        }
      }
    }
    return days;
  }
  /** Runs of consecutive days in a set of day keys: { best, current } (current: ending today or yesterday). */
  function dayRuns(days, t = Date.now()) {
    const num = (k) => { const [y, m, d] = ymd(k); return Date.UTC(y, m - 1, d) / DAY; };
    let best = 0; let run = 0; let prev = null;
    for (const n of [...days].map(num).sort((a, b) => a - b)) { run = prev !== null && n - prev === 1 ? run + 1 : 1; best = Math.max(best, run); prev = n; }
    const today = dayKey(t);
    let current = 0;
    for (let k = days.has(today) ? today : addDays(today, -1); days.has(k); k = addDays(k, -1)) current++;
    return { best, current };
  }

  const api = { TZ, RESET_HOUR, dayKey, dayStart, dayStartOf, nextDay, addDays, weekKey, weekStart, weekStartOf, nextWeek, monthStart, entryOk, capHours, playedDays, dayRuns };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LGTime = api;
})(typeof window !== 'undefined' ? window : globalThis);
