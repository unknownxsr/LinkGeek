/**
 * « Moments forts » (page Statistiques): the milestones of the player, their dates, and the next ones to reach.
 *
 * To change which milestones exist, edit HOURS, LEVELS and PASS_TIERS below.
 *
 * Rule about dates: never invent one. Steam gives a total, not the day each hour was played, so:
 *  - a milestone passed while Linkgeek was following the game has its real date;
 *  - passed while Linkgeek was closed: about the last time the game was played (`about: true`);
 *  - passed before: no date at all (`at: null`), the page says « Atteint avant le suivi Linkgeek ».
 *
 * What was found is kept in store.data.moments (on this PC only), so a date never changes afterwards.
 * Used by main.js (update, view) and by the tests; the page only draws what view() returns.
 */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const LG = node ? require('./lgtime') : root.LGTime;
  const MIN = 60000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  /** Hours of play on one game. */
  const HOURS = [10, 50, 100, 250, 500, 1000];
  /** Linkgeek levels and Link Pass tiers worth a line. */
  const LEVELS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const PASS_TIERS = [25, 50, 75, 100];
  /** Linkgeek trophies that count as rare. */
  const RARE = ['gold', 'platinum'];

  const MIN_SESSION = HOUR; // a session record starts here
  const MIN_STREAK = 3; // a run of days too
  const RECORD_STEP = 10 * MIN; // a new session record is announced when it beats the old one by this much
  const FIRST_TOLERANCE = 15 * 60; // s: a game with no more than this played before its first tracked session is really new
  const UNDATED = 30 * 60; // s of play without a date (Linkgeek closed) that make a computed date « about »
  const NEXT = 3;

  const num = (x) => (Number.isFinite(x) ? x : 0);
  const byStart = (a, b) => a.start - b.start;

  /**
   * When did the total of a game pass `goal` seconds, from its tracked sessions? { at, about } or { at: null }.
   * The time without a session (Steam before Linkgeek) is counted first: it is almost always older.
   */
  function dateFromSessions(goal, total, sessions) {
    const tracked = sessions.reduce((a, s) => a + (s.end - s.start) / 1000, 0);
    const before = Math.max(0, total - tracked);
    if (before >= goal) return { at: null };
    let acc = before;
    for (const s of [...sessions].sort(byStart)) {
      const len = (s.end - s.start) / 1000;
      if (acc + len >= goal) return { at: Math.round(s.start + (goal - acc) * 1000), about: before > UNDATED };
      acc += len;
    }
    return { at: null };
  }

  /** The longest run of days played: { n, start, end } (day keys). The oldest one when two are equal. */
  function bestRun(days) {
    let best = null; let run = null;
    for (const k of [...days].sort()) {
      run = run && LG.addDays(run.end, 1) === k ? { n: run.n + 1, start: run.start, end: k } : { n: 1, start: k, end: k };
      if (!best || run.n > best.n) best = run;
    }
    return best;
  }

  /** Date of each level reached, going back through the XP history (newest first): Map level -> ms. */
  function levelDates(xp, history, levelOf) {
    const out = new Map();
    let after = num(xp);
    for (const h of history || []) {
      const before = Math.max(0, after - num(h.xp));
      for (let n = levelOf(before) + 1; n <= levelOf(after); n++) if (!out.has(n)) out.set(n, h.at);
      after = before;
    }
    return out;
  }

  /**
   * Brings the saved milestones up to date. `ctx`:
   *  - now, sessions (finished ones), daysSince (store.data.lgTimeSince), firstScan (first library scan, ms)
   *  - games: [{ id, name, steam, total, tracked (s), steamSec, lastPlayed, addedAt (ms), running (start ms or 0) }]
   *    total: hours shown in the app, tracked: those followed by Linkgeek, steamSec: those counted by Steam (0 = unknown)
   *  - level, xp, history, levelOf(xp); pass: { season, tier }
   * Changes `m` in place. Returns { m, changed, fresh }: fresh = what deserves a notification
   * (hours, session record, run of days). Levels, Link Pass and trophies already have their own.
   */
  function update(saved, ctx) {
    const { now } = ctx;
    const first = !saved || saved.v !== 1;
    const m = first ? { v: 1, since: now, games: {}, hours: [], first: [], session: null, streak: null, levels: {}, pass: {} } : saved;
    const fresh = [];
    let changed = first;

    const per = new Map();
    for (const s of ctx.sessions) { if (s.end >= s.start) (per.get(s.gameId) || per.set(s.gameId, []).get(s.gameId)).push(s); }

    // --- hours on a game
    const known = new Set(m.hours.map((x) => `${x.game}|${x.h}`));
    for (const g of ctx.games) {
      const prev = m.games[g.id];
      const total = num(g.total);
      for (const h of HOURS) {
        const goal = h * 3600;
        if (total < goal) break;
        if (known.has(`${g.id}|${h}`)) continue;
        let when;
        if (!prev) when = dateFromSessions(goal, total, per.get(g.id) || []); // first time this game is looked at
        else if (g.running && total - prev.s <= (now - prev.c) / 1000 + 600) when = { at: now };
        else {
          // passed while Linkgeek was not looking, some time between `from` and the last time it was played
          const played = num(g.lastPlayed) ? Math.min(now, g.lastPlayed) : now;
          const from = played > prev.at ? prev.at : prev.c;
          // more hours than the time gone by, or not played since: old hours that have just arrived (Steam account linked)
          const older = total - prev.s > (now - prev.c) / 1000 + 600 || played < prev.c - DAY;
          when = older ? { at: null } : { at: played, about: played - from > DAY };
        }
        m.hours.push({ game: g.id, name: g.name, h, at: when.at, ...(when.about ? { about: true } : {}) });
        changed = true;
        if (prev && when.at) fresh.push({ k: 'hours', game: g.id, name: g.name, h, at: when.at });
      }
      const sec = Math.round(total);
      m.games[g.id] = { s: sec, at: now, c: prev && prev.s === sec ? prev.c : now }; // at: last look, c: last change
    }

    // --- first launch (or first tracked session, when nobody knows what was played before)
    const firsts = new Map(m.first.map((x) => [x.game, x]));
    for (const g of ctx.games) {
      const had = firsts.get(g.id);
      if (had && had.real) continue;
      const ss = per.get(g.id);
      const at = had ? had.at : ss ? Math.min(...ss.map((s) => s.start), g.running || Infinity) : g.running;
      if (!at) continue;
      // only Steam knows what was played before; elsewhere it stays « first session with Linkgeek », which is always true
      const added = g.steam && g.addedAt > ctx.firstScan + HOUR && at >= g.addedAt - HOUR; // came into the library after the first scan
      let real = added;
      if (g.steam && g.steamSec > 0) {
        real = g.steamSec - num(g.tracked) <= FIRST_TOLERANCE;
        if (!real) { // Steam knows it was played before: this first session means nothing
          if (had) { m.first = m.first.filter((x) => x !== had); changed = true; }
          continue;
        }
      } else if (g.steam && !added && now - at < DAY) continue; // Steam has not counted it yet
      if (had) { if (real) { had.real = true; changed = true; } continue; }
      m.first.push({ game: g.id, name: g.name, at, real });
      changed = true;
    }

    // --- records, only when a session was added or the day changed
    const last = ctx.sessions[ctx.sessions.length - 1];
    const sig = `${ctx.sessions.length}|${last ? last.end : 0}`;
    if (m.sig !== sig) {
      m.sig = sig;
      changed = true;
      const nameOf = (id) => (ctx.games.find((g) => g.id === id) || {}).name || '';
      const best = ctx.sessions.reduce((a, s) => (s.end - s.start > (a ? a.end - a.start : 0) ? s : a), null);
      const ms = best ? best.end - best.start : 0;
      if (ms >= MIN_SESSION && (!m.session || ms > m.session.ms)) {
        const old = m.session;
        m.session = { game: best.gameId, name: nameOf(best.gameId), ms, at: best.start };
        if (old && ms >= old.ms + RECORD_STEP) fresh.push({ k: 'session', ...m.session });
      }
      const run = bestRun(LG.playedDays(ctx.sessions, ctx.daysSince || 0));
      if (run && run.n >= MIN_STREAK && (!m.streak || run.n > m.streak.n)) {
        const old = m.streak;
        m.streak = run;
        if (old && old.start !== run.start) fresh.push({ k: 'streak', n: run.n }); // said once, not every day of the run
      }
    }

    // --- Linkgeek levels and Link Pass tiers (what an admin takes back goes away)
    const dates = first ? levelDates(ctx.xp, ctx.history, ctx.levelOf) : null;
    for (const n of LEVELS) {
      const has = n in m.levels;
      if (ctx.level >= n && !has) { m.levels[n] = first ? dates.get(n) || 0 : now; changed = true; }
      if (ctx.level < n && has) { delete m.levels[n]; changed = true; }
    }
    if (ctx.pass) {
      for (const t of PASS_TIERS) {
        const key = `${ctx.pass.season}:${t}`; const has = key in m.pass;
        if (ctx.pass.tier >= t && !has) { m.pass[key] = first ? 0 : now; changed = true; }
        if (ctx.pass.tier < t && has) { delete m.pass[key]; changed = true; }
      }
    }
    return { m, changed, fresh: first ? [] : fresh };
  }

  /**
   * Rare trophies with their date. The first time trophies are computed, everything already earned gets the
   * date of that instant: several trophies at the very first date = a date that means nothing (at: null).
   * `list`: every unlocked trophy { key, name, rarity, at }.
   */
  function rareTrophies(list) {
    const start = Math.min(...list.map((t) => t.at || Infinity));
    const batch = (t) => !(t.at > 0) || t.at - start < 5000;
    const reset = list.filter(batch).length > 1;
    return list.filter((t) => RARE.includes(t.rarity)).map((t) => ({ k: 'trophy', key: t.key, name: t.name, rarity: t.rarity, at: reset && batch(t) ? null : t.at }));
  }

  /** The three nearest milestones, the games played recently first. */
  function next(m, ctx) {
    const out = [];
    const { now } = ctx;
    for (const g of ctx.games) {
      if (g.hidden || g.total < 600) continue;
      const h = HOURS.find((x) => g.total < x * 3600);
      if (!h) continue;
      const left = h * 3600 - g.total;
      const age = (now - num(g.lastPlayed)) / DAY;
      const slow = g.running || age < 30 ? 1 : age < 90 ? 2 : age < 365 ? 4 : 8;
      out.push({ k: 'hours', game: g.id, name: g.name, h, value: Math.round(g.total), goal: h * 3600, left: Math.ceil(left), effort: (left / 3600) * slow });
    }
    const lv = LEVELS.find((n) => ctx.level < n);
    if (lv && ctx.xpFor) {
      const goal = ctx.xpFor(lv); const left = goal - ctx.xp;
      if (left > 0) out.push({ k: 'level', n: lv, value: ctx.level, goal: lv, left, effort: left / 100, pct: ctx.xp / goal });
    }
    if (ctx.pass && ctx.pass.open) {
      const t = PASS_TIERS.find((n) => ctx.pass.tier < n);
      if (t) out.push({ k: 'pass', n: t, season: ctx.pass.season, value: ctx.pass.tier, goal: t, left: t - ctx.pass.tier, effort: t - ctx.pass.tier });
    }
    // a run of days under way, close to the best one
    if (m.streak && ctx.streak >= 2 && ctx.streak < m.streak.n) {
      const left = m.streak.n + 1 - ctx.streak;
      out.push({ k: 'streak', n: m.streak.n, value: ctx.streak, goal: m.streak.n + 1, left, effort: left * 1.5 });
    }
    return out.sort((a, b) => a.effort - b.effort).slice(0, NEXT)
      .map(({ effort, pct, ...x }) => ({ ...x, pct: Math.max(0, Math.min(1, pct === undefined ? x.value / x.goal : pct)) }));
  }

  /**
   * What the page shows: { since, dated (newest first), undated, next }.
   * One line per game in `undated`: its highest milestone. Hidden games never appear; a removed game stays
   * (it is a memory), with the name it had.
   */
  function view(m, ctx) {
    const games = new Map(ctx.games.map((g) => [g.id, g]));
    const ok = (id) => !(games.get(id) || {}).hidden && !(ctx.hidden || []).includes(id);
    const name = (x) => (games.get(x.game) || {}).name || x.name;
    const all = [
      ...m.first.filter((x) => ok(x.game)).map((x) => ({ k: 'first', game: x.game, name: name(x), at: x.at, real: !!x.real })),
      ...m.hours.filter((x) => ok(x.game)).map((x) => ({ k: 'hours', game: x.game, name: name(x), h: x.h, at: x.at, about: !!x.about })),
      ...(m.session && ok(m.session.game) ? [{ k: 'session', game: m.session.game, name: name(m.session), ms: m.session.ms, at: m.session.at }] : []),
      ...(m.streak ? [{ k: 'streak', n: m.streak.n, at: LG.dayStartOf(m.streak.end) + 11 * HOUR }] : []),
      ...Object.entries(m.levels).map(([n, at]) => ({ k: 'level', n: Number(n), at: at || null })),
      ...Object.entries(m.pass).map(([key, at]) => ({ k: 'pass', season: Number(key.split(':')[0]), n: Number(key.split(':')[1]), at: at || null })),
      ...rareTrophies(ctx.trophies || []),
    ];
    const top = new Map(); // the highest milestone without a date, per game / for the levels / per season
    for (const x of all.filter((y) => !y.at)) {
      const key = x.k === 'trophy' ? `t:${x.key}` : x.k === 'hours' ? `g:${x.game}` : `${x.k}:${x.season || ''}`;
      const cur = top.get(key);
      if (!cur || (x.h || x.n || 0) > (cur.h || cur.n || 0)) top.set(key, x);
    }
    const order = { hours: 0, trophy: 1, level: 2, pass: 3 };
    return {
      since: m.since,
      dated: all.filter((x) => x.at).sort((a, b) => b.at - a.at),
      undated: [...top.values()].sort((a, b) => order[a.k] - order[b.k] || (b.h || b.n || 0) - (a.h || a.n || 0)),
      next: next(m, ctx),
    };
  }

  const api = { HOURS, LEVELS, PASS_TIERS, RARE, update, view, next, rareTrophies, dateFromSessions, bestRun, levelDates };
  if (node) module.exports = api;
  else root.Moments = api;
})(typeof window !== 'undefined' ? window : globalThis);
