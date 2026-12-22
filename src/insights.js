/**
 * « Tes analyses de la semaine » (page Statistiques, haut de la Vue d'ensemble): the rules and the sentences,
 * all in this file.
 *
 * To change a sentence, edit its `text` in RULES. To change a threshold, edit LIMITS.
 * A rule is shown only when its `when(f)` returns values: null = not enough data, or no significant difference.
 * Tone: positive or neutral, never a reproach (nobody plays « too much » or « not enough » here).
 *
 * The sentences are computed once a week, on Monday at 1:00 Paris time (LGTime), from the sessions tracked by
 * Linkgeek up to that instant (main.js, store.data.insights). They stay the same until the next Monday.
 */
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const LG = node ? require('./lgtime') : root.LGTime;
  const PT = node ? require('./playertype') : root.PlayerType;
  const MIN = 60000;
  const H = 60 * MIN;
  const DAY = 24 * H;

  /** Nothing is said before this much tracked time and this many weeks since the first session. */
  const MIN_HOURS = 5;
  const MIN_WEEKS = 2;
  /** Sentences shown at most, and at most this many about the same category. */
  const MAX = 5;
  const MAX_PER_CAT = 2;

  const LIMITS = {
    habitHours: 8, habitSessions: 8, habitWeeks: 3, // a habit needs that much play over the last 4 weeks, on 3 of them
    split: 1.5, // week / weekend: one side at least 1.5 times the other, per day
    favDay: 0.25, favDayLead: 1.4, // a favourite day: 25 % of the time, and 1.4 times the second
    slot: 0.45, // a favourite moment of the day
    recordGap: 1.1, // a record beats the others by 10 %
    recordWeekHours: 3, recordWeekAgo: 5, // longest week: 3 h or more, unbeaten for 5 weeks or more
    recordSessionHours: 2, recordSessionWeeks: 8,
    weekUp: 1.25, weekCalm: 0.6, // last week against the average of the 4 before
    avgChange: 0.2, avgMinutes: 10, // average session: 20 % and 10 minutes of difference
    awayWeeks: 3, awayMaxWeeks: 26, awayHours: 5, // a game you liked (5 h tracked) and have not started for 3 weeks
    backWeeks: 4, // back on a game after 4 weeks
    top: 0.45, topHours: 5, // game of the moment
    varietyGames: 4, varietyMore: 2,
    streak: 5,
  };

  const round5 = (ms) => Math.round(ms / (5 * MIN)) * 5 * MIN;

  /**
   * The rules. For each one:
   * - text: the sentence. {h} {h2} durations, {n} {n2} {pct} numbers, {game} {genre} {month} {day} names.
   * - weight: the most remarkable first; a sentence shown the week before loses points, so they change.
   * - group: one sentence per group (they say the same kind of thing).
   * - cat: category of the page (icon and colour). open: what a click shows { cat, per (period), focus (selector) }.
   * - when(f): the values of the sentence, or null.
   */
  const RULES = [
    // --- the week -----------------------------------------------------------------------------------------------
    { id: 'weekBest', group: 'week', cat: 'time', weight: 92, open: { cat: 'time', per: 'year' },
      text: 'Ta plus longue semaine depuis que Linkgeek suit tes parties : {h} de jeu.',
      when: (f) => (f.weekRival === -1 ? { h: f.weeks[0] } : null) },
    { id: 'weekRecord', group: 'week', cat: 'time', weight: 90, open: { cat: 'time', per: 'year' },
      text: 'Ta plus longue semaine depuis {month} : {h} de jeu.',
      when: (f) => (f.weekRival >= LIMITS.recordWeekAgo ? { h: f.weeks[0], month: f.starts[f.weekRival + 1] + 3 * DAY } : null) },
    { id: 'weekUp', group: 'week', cat: 'time', weight: 66, open: { cat: 'time', per: '30' },
      text: "Belle semaine : {h} de jeu, {pct} % de plus que d'habitude.",
      when: (f) => (f.usual >= 2 * H && f.weeks[0] >= f.usual * LIMITS.weekUp && f.weeks[0] - f.usual >= 1.5 * H
        ? { h: f.weeks[0], pct: Math.round((f.weeks[0] / f.usual - 1) * 100) } : null) },
    { id: 'weekCalm', group: 'week', cat: 'time', weight: 42, open: { cat: 'time', per: '30' },
      text: "Semaine plus calme : {h} de jeu, contre {h2} d'habitude.",
      when: (f) => (f.usual >= 3 * H && f.weeks[0] >= 30 * MIN && f.weeks[0] <= f.usual * LIMITS.weekCalm ? { h: f.weeks[0], h2: round5(f.usual) } : null) },

    // --- records ------------------------------------------------------------------------------------------------
    { id: 'sessionBest', group: 'record', cat: 'moments', weight: 88, open: { cat: 'moments', per: 'all', focus: '.mo-records' },
      text: 'Nouveau record de session : {h} sur {game}.',
      when: (f) => (f.session && f.session.rival === 0 && f.weeks.length >= 6 ? { h: f.session.ms, game: f.session.gameId } : null) },
    { id: 'sessionRecord', group: 'record', cat: 'moments', weight: 84, open: { cat: 'moments', per: '30', focus: '.mo-records' },
      text: 'Ta plus longue session depuis {month} : {h} sur {game}.',
      when: (f) => (f.session && f.session.rival > 0 && f.end - f.session.rival >= LIMITS.recordSessionWeeks * 7 * DAY
        ? { h: f.session.ms, game: f.session.gameId, month: f.session.rival } : null) },
    { id: 'streak', group: 'streak', cat: 'moments', weight: 50, open: { cat: 'moments', per: '30', focus: '.mo-records' },
      text: "Belle série : {n} jours de jeu d'affilée.",
      when: (f) => (f.streak >= LIMITS.streak ? { n: f.streak } : null) },

    // --- games --------------------------------------------------------------------------------------------------
    { id: 'newGenre', group: 'new', cat: 'overview', weight: 82, open: { cat: 'overview', per: '30', focus: '.stg-panel' },
      text: 'Un nouveau genre à ton actif : {genre}, {h} la semaine dernière.',
      when: (f) => f.newGenre },
    { id: 'newGame', group: 'new', cat: 'games', weight: 74, open: { cat: 'games', per: '30', focus: 'game' },
      text: 'Nouveau jeu : {game}, déjà {h} la semaine dernière.',
      when: (f) => f.newGame },
    { id: 'back', group: 'back', cat: 'games', weight: 70, open: { cat: 'games', per: '30', focus: 'game' },
      text: 'Retour sur {game} après {n} semaines de pause : {h} la semaine dernière.',
      when: (f) => f.back },
    { id: 'away', group: 'away', cat: 'games', weight: 58, open: { cat: 'games', per: 'all', focus: 'game' },
      text: "Tu n'as pas lancé {game} depuis {n} semaines : envie d'y refaire un tour ?",
      when: (f) => f.away },
    { id: 'variety', group: 'mix', cat: 'games', weight: 54, open: { cat: 'games', per: '30' },
      text: 'Tu varies les plaisirs : {n} jeux différents en 4 semaines, contre {n2} les 4 semaines précédentes.',
      when: (f) => (f.habit && f.before && f.before.games >= 1 && f.last4.games >= LIMITS.varietyGames && f.last4.games >= f.before.games + LIMITS.varietyMore
        ? { n: f.last4.games, n2: f.before.games } : null) },
    { id: 'top', group: 'mix', cat: 'games', weight: 52, open: { cat: 'games', per: '30', focus: 'game' },
      text: 'Ton jeu du moment : {game}, {pct} % de ton temps sur 4 semaines.',
      when: (f) => (f.habit && f.last4.games >= 2 && f.games.has(f.last4.top) && f.last4.topShare >= LIMITS.top && f.last4.topShare * f.last4.hours >= LIMITS.topHours
        ? { game: f.last4.top, pct: Math.round(f.last4.topShare * 100) } : null) },

    // --- habits -------------------------------------------------------------------------------------------------
    { id: 'avgUp', group: 'session', cat: 'time', weight: 60, open: { cat: 'overview', per: '30', focus: '.sb-click[data-stats-cat="time"]' },
      text: "Tes sessions s'allongent : {h} en moyenne sur 4 semaines, contre {h2} avant.",
      when: (f) => (f.avgChange > 0 ? { h: f.last4.avgMin * MIN, h2: f.before.avgMin * MIN } : null) },
    { id: 'avgDown', group: 'session', cat: 'time', weight: 58, open: { cat: 'overview', per: '30', focus: '.sb-click[data-stats-cat="time"]' },
      text: 'Tes sessions sont plus courtes : {h} en moyenne sur 4 semaines, contre {h2} avant.',
      when: (f) => (f.avgChange < 0 ? { h: f.last4.avgMin * MIN, h2: f.before.avgMin * MIN } : null) },
    { id: 'weekendOnly', group: 'split', cat: 'habits', weight: 57, open: { cat: 'habits', per: '30' },
      text: 'Tes parties, c\'est presque toujours le week-end : {h} par jour.',
      when: (f) => (f.habit && f.perWeekday < 5 * MIN && f.perWeekend >= 30 * MIN ? { h: round5(f.perWeekend) } : null) },
    { id: 'weekend', group: 'split', cat: 'habits', weight: 56, open: { cat: 'habits', per: '30' },
      text: 'Le week-end, tu joues {h} par jour, contre {h2} en semaine.',
      when: (f) => (f.habit && f.perWeekday >= 5 * MIN && f.perWeekend >= 30 * MIN && f.perWeekend >= f.perWeekday * LIMITS.split
        ? { h: round5(f.perWeekend), h2: round5(f.perWeekday) } : null) },
    { id: 'weekdays', group: 'split', cat: 'habits', weight: 56, open: { cat: 'habits', per: '30' },
      text: "C'est en semaine que tu joues le plus : {h} par jour, contre {h2} le week-end.",
      when: (f) => (f.habit && f.perWeekend >= 5 * MIN && f.perWeekday >= 20 * MIN && f.perWeekday >= f.perWeekend * LIMITS.split
        ? { h: round5(f.perWeekday), h2: round5(f.perWeekend) } : null) },
    { id: 'favDay', group: 'split', cat: 'habits', weight: 46, open: { cat: 'habits', per: '30' },
      text: 'Ton jour de jeu : le {day}, avec {pct} % de ton temps sur 4 semaines.',
      when: (f) => {
        if (!f.habit) return null;
        const o = f.days.map((v, d) => [v, d]).sort((a, b) => b[0] - a[0]);
        return o[0][0] >= LIMITS.favDay && o[0][0] >= o[1][0] * LIMITS.favDayLead ? { day: o[0][1], pct: Math.round(o[0][0] * 100) } : null;
      } },
    ...[['morning', 'Ton moment préféré : le matin, avec {pct} % de ton temps sur 4 semaines.'],
      ['day', "Ton moment préféré : l'après-midi, avec {pct} % de ton temps sur 4 semaines."],
      ['evening', 'Ton moment préféré : le soir, avec {pct} % de ton temps sur 4 semaines.'],
      ['night', 'Ton moment préféré : après 22 h, avec {pct} % de ton temps sur 4 semaines.'],
    ].map(([slot, text]) => ({ id: `slot-${slot}`, group: 'slot', cat: 'habits', weight: 40, open: { cat: 'habits', per: '30' }, text,
      when: (f) => (f.habit && f.last4.slot === slot && f.last4.slots[slot] >= LIMITS.slot ? { pct: Math.round(f.last4.slots[slot] * 100) } : null) })),
  ];
  const BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

  /**
   * Everything the rules read, from the sessions before Monday 1:00 (the week of t).
   * sessions: [{ gameId, start, end }]; games: [{ id, source, playtimeSec, lastPlayed, addedAt, hidden }]; genreOf(id) → genre keys.
   */
  function facts(sessions, games, genreOf, t = Date.now()) {
    const key = LG.weekKey(t), end = LG.weekStartOf(key);
    const list = (sessions || []).filter((s) => s.end - s.start >= MIN && s.start < end)
      .map((s) => ({ gameId: s.gameId, start: s.start, end: Math.min(s.end, end) })).filter((s) => s.end - s.start >= MIN)
      .sort((a, b) => a.start - b.start);
    const first = list.length ? list[0].start : end;
    // starts[0] = this Monday, starts[1] = the Monday before… back to the first session (two years at most)
    const starts = [end];
    for (let k = LG.addDays(key, -7); starts[starts.length - 1] > first && starts.length <= 105; k = LG.addDays(k, -7)) starts.push(LG.weekStartOf(k));
    const n = starts.length - 1;
    const between = (a, b) => list.reduce((ms, s) => ms + Math.max(0, Math.min(s.end, b) - Math.max(s.start, a)), 0);
    const weeks = Array.from({ length: n }, (_, i) => between(starts[i + 1], starts[i])); // weeks[0] = last week
    const visible = new Map((games || []).filter((g) => !g.hidden).map((g) => [g.id, g]));
    const f = { key, start: starts[1] || end, end, starts, weeks, games: visible, hours: weeks.reduce((a, b) => a + b, 0) / H,
      ready: false, habit: false, last4: null, before: null, weekRival: -2, usual: 0, session: null, streak: 0, avgChange: 0,
      days: new Array(7).fill(0), perWeekend: 0, perWeekday: 0, newGenre: null, newGame: null, back: null, away: null };
    f.ready = f.hours >= MIN_HOURS && end - first >= MIN_WEEKS * 7 * DAY;
    if (!f.ready) return f;

    // the last 4 weeks, and the 4 before
    f.last4 = PT.facts(list, genreOf, starts[Math.min(4, n)], end);
    if (n >= 8) f.before = PT.facts(list, genreOf, starts[8], starts[4]);
    f.habit = n >= 4 && f.last4.hours >= LIMITS.habitHours && f.last4.sessions >= LIMITS.habitSessions
      && weeks.slice(0, 4).filter((w) => w >= 30 * MIN).length >= LIMITS.habitWeeks;
    f.perWeekend = (f.last4.hours * H * f.last4.weekend) / 8;
    f.perWeekday = (f.last4.hours * H * (1 - f.last4.weekend)) / 20;
    if (n >= 4) {
      // share of each day of the week, on the player's clock
      let sum = 0;
      for (const s of list) {
        for (let a = Math.max(s.start, starts[4]); a < s.end;) {
          const d = new Date(a); const b = Math.min(s.end, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime());
          f.days[d.getDay()] += b - a; sum += b - a; a = b;
        }
      }
      f.days = f.days.map((v) => (sum ? v / sum : 0));
    }
    if (f.habit && f.before && f.before.sessions >= LIMITS.habitSessions) {
      const d = f.last4.avgMin - f.before.avgMin;
      if (Math.abs(d) >= LIMITS.avgMinutes && Math.abs(d) >= f.before.avgMin * LIMITS.avgChange) f.avgChange = d;
    }

    // last week: against the usual week, and against every older one (-1 = never beaten, else how many weeks ago)
    const prev4 = weeks.slice(1, 5);
    if (prev4.length === 4 && prev4.filter((w) => w >= 30 * MIN).length >= 3) f.usual = prev4.reduce((a, b) => a + b, 0) / 4;
    if (weeks[0] >= LIMITS.recordWeekHours * H && n >= 6 && weeks.slice(1).filter((w) => w >= 30 * MIN).length >= 4) {
      const i = weeks.findIndex((w, k) => k > 0 && w * LIMITS.recordGap > weeks[0]);
      f.weekRival = i;
    }

    // longest session of last week; rival = start of the latest one that came close (0 = none ever)
    const dur = (s) => s.end - s.start;
    const lastWeek = list.filter((s) => s.start >= starts[1]);
    const older = list.filter((s) => s.start < starts[1]);
    const longest = lastWeek.reduce((m, s) => (!m || dur(s) > dur(m) ? s : m), null);
    if (longest && dur(longest) >= LIMITS.recordSessionHours * H && visible.has(longest.gameId) && older.length >= 10) {
      const rival = older.filter((s) => dur(s) * LIMITS.recordGap > dur(longest)).pop();
      f.session = { gameId: longest.gameId, ms: dur(longest), rival: rival ? rival.start : 0 };
    }
    f.streak = LG.dayRuns(LG.playedDays(list), end - 1).current;

    // games: what was played last week, and before it
    const per = new Map();
    for (const s of list) {
      const g = per.get(s.gameId) || { id: s.gameId, count: 0, old: 0, oldEnd: 0, fresh: 0, last: 0 };
      g.count++; g.last = Math.max(g.last, s.end);
      const cut = Math.max(0, Math.min(s.end, starts[1]) - s.start);
      if (cut) { g.old += cut; g.oldEnd = Math.max(g.oldEnd, Math.min(s.end, starts[1])); }
      g.fresh += Math.max(0, s.end - Math.max(s.start, starts[1]));
      per.set(s.gameId, g);
    }
    const all = new Map(); // tracked since ever, this week included, to know what was played before Linkgeek
    for (const s of sessions) all.set(s.gameId, (all.get(s.gameId) || 0) + Math.max(0, s.end - s.start));
    /** Time of a game that Linkgeek did not track (Steam gives a total, without dates). */
    const untracked = (g) => Math.max(0, (g.playtimeSec || 0) * 1000 - (all.get(g.id) || 0));
    const mine = [...per.values()].filter((g) => visible.has(g.id));
    const byFresh = mine.filter((g) => g.fresh >= H).sort((a, b) => b.fresh - a.fresh);
    const weeksSince = (at) => Math.floor((end - at) / (7 * DAY));

    /** Really new: Steam knows its total; elsewhere, only a game that came into the library lately (not on the first scan). */
    const import0 = Math.min(...[...visible.values()].map((g) => g.addedAt || Infinity));
    const isNew = (p) => {
      const g = visible.get(p.id);
      return !p.old && untracked(g) < H && (g.source === 'steam' || (g.addedAt >= end - 35 * DAY && g.addedAt > import0 + DAY));
    };
    const fresh = byFresh.find(isNew);
    if (fresh) f.newGame = { game: fresh.id, h: fresh.fresh };

    if (n >= 6) {
      const genres = {};
      for (const g of visible.values()) {
        const p = per.get(g.id);
        for (const k of (genreOf(g.id) || []).filter((x) => PT.GENRES[x])) {
          const x = genres[k] || (genres[k] = { before: 0, fresh: 0, sure: true });
          x.before += untracked(g) + (p ? p.old : 0); x.fresh += p ? p.fresh : 0;
          if (p && p.fresh && !isNew(p)) x.sure = false;
        }
      }
      const k = Object.keys(genres).filter((x) => genres[x].sure && genres[x].before < H && genres[x].fresh >= H).sort((a, b) => genres[b].fresh - genres[a].fresh)[0];
      if (k) f.newGenre = { genre: k, h: genres[k].fresh };
    }

    const back = byFresh.map((g) => ({ g, pause: g.old >= 2 * H ? firstGap(list, g.id, starts[1]) : 0 })).filter((x) => x.pause >= LIMITS.backWeeks * 7 * DAY)
      .filter((x) => between(starts[1] - x.pause, starts[1]) >= 3 * H).sort((a, b) => b.g.old - a.g.old)[0]; // Linkgeek was in use during the pause
    if (back) f.back = { game: back.g.id, n: Math.floor(back.pause / (7 * DAY)), h: back.g.fresh };

    const used = weeks.slice(0, LIMITS.awayWeeks).reduce((a, b) => a + b, 0) >= 2 * H; // same thing here: the silence is real
    const away = used && mine.filter((g) => g.old + g.fresh >= LIMITS.awayHours * H && g.count >= 3)
      .map((g) => ({ g, n: weeksSince(Math.max(g.last, visible.get(g.id).lastPlayed || 0)) }))
      .filter((x) => x.n >= LIMITS.awayWeeks && x.n <= LIMITS.awayMaxWeeks).sort((a, b) => b.g.old - a.g.old)[0];
    if (away) f.away = { game: away.g.id, n: away.n };
    return f;
  }
  /** Pause before the first session of last week on this game. */
  function firstGap(list, gameId, from) {
    let before = 0;
    for (const s of list) {
      if (s.gameId !== gameId) continue;
      if (s.start >= from) return before ? s.start - before : 0;
      before = Math.max(before, s.end);
    }
    return 0;
  }

  /** The sentences of the week. seen = { « rule|game »: week it was last shown }: what was just said goes down the list. */
  const tag = (it) => `${it.id}|${it.p.game || ''}`;
  function pick(f, seen = {}) {
    if (!f.ready) return [];
    const penalty = (it) => (seen[tag(it)] === LG.addDays(f.key, -7) ? 30 : seen[tag(it)] === LG.addDays(f.key, -14) ? 12 : 0);
    const out = [], groups = new Set(), cats = {};
    const list = RULES.map((r) => ({ id: r.id, p: r.when(f) })).filter((it) => it.p);
    for (const it of list.map((x) => ({ x, s: BY_ID[x.id].weight - penalty(x) })).sort((a, b) => b.s - a.s).map((y) => y.x)) {
      const r = BY_ID[it.id];
      if (out.length >= MAX || groups.has(r.group) || (cats[r.cat] || 0) >= MAX_PER_CAT) continue;
      out.push(it); groups.add(r.group); cats[r.cat] = (cats[r.cat] || 0) + 1;
    }
    return out;
  }

  /**
   * The sentences of the week of t, computed once. saved = store.data.insights ({ week, from, to, ready, items, seen }).
   * Returns the object to keep, or null when this week is already there.
   */
  function ensureWeek(saved, sessions, games, genreOf, t = Date.now()) {
    const key = LG.weekKey(t);
    if (saved && saved.week === key && Array.isArray(saved.items)) return null;
    const old = (saved && saved.seen) || {};
    const f = facts(sessions, games, genreOf, t);
    const items = pick(f, old);
    const keep = LG.addDays(key, -21);
    const seen = Object.fromEntries(Object.entries(old).filter(([, w]) => w >= keep && w < key));
    for (const it of items) seen[tag(it)] = key;
    return { week: key, from: LG.weekStartOf(LG.addDays(key, -7)), to: f.end, ready: f.ready, items, seen };
  }

  /** Is the sentence still right now? A game started again since Monday is no longer « not started for 3 weeks ». */
  function stillTrue(it, game, to, running = false) {
    if (!it || !BY_ID[it.id] || !it.p) return false;
    if (it.p.game && !game) return false; // game removed or hidden since
    return it.id !== 'away' || (!running && !(game.lastPlayed > to));
  }

  const api = { MIN_HOURS, MIN_WEEKS, MAX, LIMITS, RULES, BY_ID, facts, pick, ensureWeek, stillTrue };
  if (node) module.exports = api;
  else root.Insights = api;
})(typeof window !== 'undefined' ? window : globalThis);
