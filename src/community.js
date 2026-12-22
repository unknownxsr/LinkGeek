/**
 * « Toi et la communauté » (Statistiques > Amis): my week next to the anonymous figures of the Linkgeek players.
 *
 *   community/in/{uid}   true / false: do I take part? Written by me, read by me and the server only.
 *   community/stats      written once a day by the server (firebase/functions/community.js), read by those who take part.
 *
 * On by default, explained in the page and in Paramètres > Confidentialité. A player who refuses is not counted and
 * does not see the block. Nothing shows under 30 players, nor a game under 5 players: the server does not even write it.
 *
 * read() says what to show. Loaded by main.js, by the renderer (window.Community) and by the tests.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const LGTime = node ? require('./lgtime') : root.LGTime;

  const HOUR = 3600000;
  const MIN_PLAYERS = 30;
  const CACHE_MS = HOUR;          // the figures change once a day
  const OLD_MS = 4 * 24 * HOUR;   // the server has stopped: old figures are not shown
  const SHOWN = 5;

  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const gameKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[™®©]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  /** A week as the server writes it, or null when it is not complete. */
  function weekOf(w) {
    if (!w || !/^\d{4}-\d{2}-\d{2}$/.test(w.w) || num(w.n) < MIN_PLAYERS) return null;
    const p = (Array.isArray(w.p) ? w.p : Object.values(w.p || {})).map(num);
    return p.length === 9 && p.every((x, i) => x >= 0 && (!i || x >= p[i - 1])) ? { key: w.w, at: num(w.at), n: num(w.n), p } : null;
  }

  /**
   * What the page shows, or null (nothing to compare).
   * @param {object|null} doc   community/stats
   * @param {{ now: number, hours: (from: number, to: number) => number, top?: string|null }} me
   *   hours: my tracked hours between two instants; top: the name of my most played game
   * @returns {{ week: { now, pct, mine, median, n }|null, games: { n, top: [{ rank, name, share, mine }], mine: { rank, name }|null }|null }|null}
   */
  function read(doc, { now, hours, top = null }) {
    if (!doc || typeof doc !== 'object' || !(num(doc.at) > now - OLD_MS)) return null;
    const cur = LGTime.weekKey(now);
    const options = [weekOf(doc.week), weekOf(doc.prev)].filter((w) => w && (w.key === cur || w.key === LGTime.addDays(cur, -7)))
      // my hours at the moment the figures were made, not now: the others have not moved since
      .map((w) => ({ w, mine: hours(LGTime.weekStartOf(w.key), Math.min(w.at || now, LGTime.dayStartOf(LGTime.addDays(w.key, 7)))) }));
    const o = options.find((x) => x.mine >= 0.05) || options[0] || null;
    const week = o && { now: o.w.key === cur, pct: o.mine >= 0.05 ? o.w.p.filter((x) => x < o.mine).length * 10 : null, mine: o.mine, median: o.w.p[4], n: o.w.n };

    let games = null;
    const g = doc.games; const list = g && (Array.isArray(g.top) ? g.top : Object.values(g.top || {}));
    if (g && num(g.n) >= MIN_PLAYERS && list.length) {
      let rank = 0; let share = null;
      const all = list.filter((x) => x && x.n).slice(0, 10).map((x, i) => { if (num(x.s) !== share) { rank = i + 1; share = num(x.s); } return { rank, name: String(x.n).slice(0, 80), share, mine: !!top && gameKey(top) === gameKey(x.n) }; });
      const mine = all.find((x) => x.mine) || null;
      games = { n: num(g.n), top: all.slice(0, SHOWN), mine: mine && { rank: mine.rank, name: mine.name } };
      if (mine && !games.top.includes(mine)) games.top.push(mine);
    }
    return week || games ? { week, games } : null;
  }

  /** My choice, and the figures kept for an hour (main process). */
  class Community {
    /** @param {{ online: object, store: object }} o */
    constructor(o) { Object.assign(this, o); this.doc = null; this.loadedAt = 0; }

    get me() { return this.online.session ? this.online.session.uid : null; }
    get local() { const d = this.store.data; return (d.community = d.community && typeof d.community === 'object' ? d.community : {}); }
    get on() { return this.local.on !== false; }

    /** At sign-in. A choice made on this PC without a connection goes first; else what the server knows wins (another PC). */
    async start() {
      this.stop();
      const me = this.me; if (!me) return;
      if (!this.local.pending) {
        const v = await this.online.db('GET', `community/in/${me}`).catch(() => undefined);
        if (v === undefined || this.me !== me) return; // no answer: say nothing, a refusal made elsewhere may exist
        this.known = typeof v === 'boolean';
        if (this.known) { if (this.on !== v) { this.local.on = v; this.store.save(); } } else await this.push();
      } else await this.push();
      await this.load();
    }
    stop() { this.doc = null; this.loadedAt = 0; this.known = false; }

    async push() {
      const me = this.me; if (!me) return false;
      try {
        await this.online.db('PUT', `community/in/${me}`, this.on);
        if (this.local.pending) { delete this.local.pending; this.store.save(); }
        this.known = true; // the server has my choice
        return true;
      } catch { return false; } // no connection, or older database rules: tried again at the next sign-in
    }

    /** « Participer aux statistiques de la communauté ». */
    async set(on) {
      this.local.on = !!on; this.local.pending = true; this.store.save(); this.stop();
      if (await this.push()) await this.load();
      return this.state();
    }
    state() { return { on: this.on, pending: !!this.local.pending && !!this.me }; }

    async load() {
      if (!this.me || !this.on || Date.now() - this.loadedAt < CACHE_MS) return;
      this.loadedAt = Date.now();
      this.doc = await this.online.db('GET', 'community/stats').catch(() => null);
    }
    /** Account deletion. Nothing to delete with older database rules, which know nothing about it. */
    deletePaths() { return this.me && this.known ? [`community/in/${this.me}`] : []; }
  }

  const api = { Community, read, gameKey, MIN_PLAYERS };
  if (node) module.exports = api;
  else root.Community = api;
})(typeof window !== 'undefined' ? window : globalThis);
