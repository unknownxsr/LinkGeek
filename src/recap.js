/**
 * « Ton récap du mois » (Statistiques): a short look back at each month, ready on the 1st at 1:00 (Paris time).
 *
 * build() makes the recap of one month from the tracked sessions; ensure() makes the missing ones, once a month,
 * and says which one to announce. A recap is kept (values, never texts) so the archive does not have to be
 * computed again. Everything stays on this PC (store.data.recaps).
 *
 * Loaded by main.js (require), by the renderer (<script>, window.Recap) and by the tests.
 */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const LG = node ? require('./lgtime') : root.LGTime;
  const P = node ? require('./playertype') : root.PlayerType;

  const HOUR = 3600000;
  const DAY = 24 * HOUR;
  const MIN_MS = HOUR;   // below one hour of play, there is nothing to tell about the month
  const KEEP = 24;       // months kept in the archive
  const TOP = 5;         // games listed
  const LATE = 7 * DAY;  // first start with this feature: last month is announced only if it has just ended

  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const pad = (n) => String(n).padStart(2, '0');

  /** « 2026-12 » moved by n months. */
  function addMonths(key, n) {
    const [y, m] = String(key).split('-').map(Number);
    const x = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}`;
  }
  const startOf = (key) => LG.dayStartOf(`${key}-01`);
  /** The month of instant t. */
  const keyOf = (t) => P.monthOf(t).key;
  /** From the 1st at 1:00 to the next 1st at 1:00 (Paris time). */
  const bounds = (key) => ({ from: startOf(key), to: startOf(addMonths(key, 1)) });

  /** Sessions of a month, cut to it, without the hidden games. */
  function sessionsOf(ctx, from, to) {
    const hidden = new Set(ctx.hidden || []);
    return (ctx.sessions || []).filter((s) => s.end > from && s.start < to && !hidden.has(s.gameId))
      .map((s) => ({ gameId: s.gameId, start: Math.max(s.start, from), end: Math.min(s.end, to) }))
      .filter((s) => s.end > s.start);
  }
  /** Time per Linkgeek day (1:00 to 1:00), so the last night of the month stays in its month. */
  function perDay(list) {
    const out = new Map();
    for (const s of list) {
      for (let t = s.start; t < s.end;) {
        const next = Math.min(s.end, LG.nextDay(t));
        const k = LG.dayKey(t);
        out.set(k, (out.get(k) || 0) + next - t);
        t = next;
      }
    }
    return out;
  }
  const sum = (list) => list.reduce((a, s) => a + s.end - s.start, 0);

  /** How much a milestone deserves to be the highlight of the month (0: never). */
  function weight(x) {
    switch (x.k) {
      case 'hours': return { 10: 30, 50: 60, 100: 80, 250: 88, 500: 95, 1000: 100 }[x.h] || 30;
      case 'trophy': return x.rarity === 'platinum' ? 92 : 75;
      case 'session': return x.ms >= 5 * HOUR ? 78 : 70;
      case 'streak': return 55 + Math.min(30, num(x.n));
      case 'pass': return 45 + num(x.n) * 0.4;
      case 'level': return 40 + num(x.n) * 0.4;
      case 'first': return x.real ? 50 : 0;
      default: return 0;
    }
  }
  /** The highlight of the month among the dated milestones of src/moments.js. */
  function highlight(dated, from, to) {
    return (dated || []).filter((x) => x.at >= from && x.at < to && weight(x) > 0)
      .sort((a, b) => weight(b) - weight(a) || b.at - a.at)[0] || null;
  }

  /** Time played with friends, from [{ uid, name, gameId, start, end }] (two friends at once count once in the total). */
  function friendsOf(ctx, from, to) {
    const hidden = new Set(ctx.hidden || []);
    const list = (ctx.shared || []).filter((s) => s.end > from && s.start < to && !hidden.has(s.gameId))
      .map((s) => ({ ...s, start: Math.max(s.start, from), end: Math.min(s.end, to) })).filter((s) => s.end > s.start);
    if (!list.length) return null;
    const by = new Map();
    for (const s of list) {
      const f = by.get(s.uid) || { uid: s.uid, name: s.name, ms: 0, games: {} };
      f.ms += s.end - s.start; f.name = s.name || f.name;
      f.games[s.gameId] = (f.games[s.gameId] || 0) + s.end - s.start;
      by.set(s.uid, f);
    }
    let ms = 0; let end = 0;
    for (const s of [...list].sort((a, b) => a.start - b.start)) { ms += Math.max(0, s.end - Math.max(s.start, end)); end = Math.max(end, s.end); }
    const top = [...by.values()].sort((a, b) => b.ms - a.ms).slice(0, 3).map((f) => {
      const id = Object.keys(f.games).sort((a, b) => f.games[b] - f.games[a])[0];
      return { uid: f.uid, name: f.name, ms: f.ms, game: id, gameName: ctx.nameOf(id) || '' };
    });
    return { ms, count: by.size, top };
  }

  /** The player type of the month: the one already shown for the month after it, else the same rules on its sessions. */
  function typeOf(ctx, key, from, to, whole) {
    const shown = (ctx.types || {})[addMonths(key, 1)];
    let f = shown && shown.basis === 'month' && whole ? shown.facts : null;
    let id = f ? shown.type : null;
    if (!f) {
      f = P.facts(sessionsOf(ctx, from, to), ctx.genreOf, from, to);
      if (f.hours < P.MIN_HOURS) return null;
      id = P.pick(f).id;
    }
    return { id, facts: { genre: f.genre, slot: f.slot, slots: f.slots, weekend: f.weekend, avgMin: f.avgMin } };
  }

  /**
   * The recap of the month `key`, or null with less than one hour of play.
   * ctx: { now, sessions, hidden: [ids], since (when Linkgeek started to track), nameOf(id), genreOf(id), types,
   *        dated() (milestones of src/moments.js), shared, old (the recap it replaces, for the names of removed games) }
   */
  function build(key, ctx) {
    const { from, to } = bounds(key);
    const list = sessionsOf(ctx, from, to);
    const total = sum(list);
    if (total < MIN_MS) return null;
    const known = new Map(((ctx.old && ctx.old.games) || []).map((g) => [g.id, g.name]));
    const by = new Map();
    let longest = null;
    for (const s of list) {
      const ms = s.end - s.start;
      by.set(s.gameId, (by.get(s.gameId) || 0) + ms);
      if (!longest || ms > longest.ms) longest = { game: s.gameId, name: '', ms, at: s.start };
    }
    const name = (id) => ctx.nameOf(id) || known.get(id) || '';
    longest.name = name(longest.game);
    const games = [...by].sort((a, b) => b[1] - a[1]).map(([id, ms]) => ({ id, name: name(id), ms }));
    const days = perDay(list);
    const best = [...days].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];
    // compared with the month before only if Linkgeek was already there for the whole of it
    const pk = addMonths(key, -1);
    const pb = bounds(pk);
    const since = num(ctx.since);
    const before = since && since <= pb.from ? sessionsOf(ctx, pb.from, pb.to) : null;
    const hidden = new Set(ctx.hidden || []);
    const hid = [...new Set((ctx.sessions || []).filter((s) => s.end > from && s.start < to && hidden.has(s.gameId)).map((s) => s.gameId))];
    return {
      key, from, to, at: ctx.now, total, sessions: list.length, days: days.size, count: games.length,
      games: games.slice(0, 40), longest, best: { day: best[0], ms: best[1] },
      type: typeOf(ctx, key, from, to, !hid.length),
      moment: highlight(ctx.dated ? ctx.dated() : [], from, to),
      friends: friendsOf(ctx, from, to),
      prev: before ? { key: pk, total: sum(before), sessions: before.length, days: perDay(before).size } : null,
      since: since > from ? since : null, // Linkgeek arrived during that month
      hid, // hidden games left out
    };
  }

  /** A game of this recap has been hidden, or shown again, since it was made. */
  function stale(r, hidden) {
    return r.games.some((g) => hidden.has(g.id)) || (r.moment && hidden.has(r.moment.game))
      || (r.friends && r.friends.top.some((f) => hidden.has(f.game))) || (r.hid || []).some((id) => !hidden.has(id));
  }

  /**
   * Makes the missing recaps, up to last month. saved = { done, months: { key: recap } }.
   * Returns { r, changed, fresh }: fresh is last month's recap when it has just been made and deserves a notification.
   */
  function ensure(saved, ctx) {
    const cur = keyOf(ctx.now);
    const last = addMonths(cur, -1);
    const first = !saved || typeof saved !== 'object' || !saved.months;
    const r = first ? { done: '', months: {} } : { done: saved.done || '', months: { ...saved.months } };
    let changed = false;
    const ahead = r.done > cur; // the PC clock was ahead: those months are not over, and older ones may have been dropped
    if (ahead) {
      for (const k of Object.keys(r.months)) if (k >= cur) delete r.months[k];
      r.done = ''; changed = true;
    }
    const hidden = new Set(ctx.hidden || []);
    for (const [k, old] of Object.entries(r.months)) {
      if (!stale(old, hidden)) continue;
      const again = build(k, { ...ctx, old });
      if (again) r.months[k] = { ...again, at: old.at }; else delete r.months[k];
      changed = true;
    }
    let fresh = null;
    if (r.done !== cur) {
      const oldest = (ctx.sessions || []).reduce((a, s) => Math.min(a, s.start), Infinity);
      const floor = addMonths(cur, -KEEP);
      let k = Number.isFinite(oldest) ? keyOf(oldest) : cur;
      if (k < floor) k = floor;
      for (; k <= last; k = addMonths(k, 1)) {
        if (r.months[k] || k < r.done) continue; // made, or already looked at
        const one = build(k, ctx);
        if (one) { r.months[k] = one; if (k === last && (!(first || ahead) || ctx.now - startOf(cur) < LATE)) fresh = one; }
      }
      for (const old of Object.keys(r.months)) if (old < floor) delete r.months[old];
      r.done = cur; changed = true;
    }
    return { r, changed, fresh };
  }

  /** The month under way: { key, ms, ready (when its recap will be made), min }. */
  function progress(ctx) {
    const key = keyOf(ctx.now);
    const { from, to } = bounds(key);
    return { key, ms: sum(sessionsOf(ctx, from, to)), ready: to, min: MIN_MS };
  }

  /** What the page shows: the archive, newest first, and the month under way. */
  const view = (r, ctx) => ({ list: Object.values((r && r.months) || {}).sort((a, b) => (a.key < b.key ? 1 : -1)), now: progress(ctx) });

  const api = { MIN_MS, KEEP, TOP, addMonths, keyOf, bounds, build, ensure, progress, view, highlight, friendsOf };
  if (node) module.exports = api;
  else root.Recap = api;
})(typeof window !== 'undefined' ? window : globalThis);
