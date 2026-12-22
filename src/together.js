/**
 * « Le temps joué avec tes amis » (Statistiques > Amis).
 *
 * A friend counts while they are in the SAME game as me at the same time, from the presence they already
 * publish: nothing new goes online. It only works while Linkgeek is open on both sides. Being in the same game
 * does not prove that both are in the same match: the page says so.
 *
 * Never counted: a friend who is offline or invisible, a friend who turned off « Partager mon activité avec mes
 * amis », a friend whose choice is not known yet, a blocked player.
 *
 * Watch (main process) writes store.data.sharedPlay = [{ uid, name, gameId, start, end }], on this PC only.
 * view() makes the figures of the page. Loaded by main.js, by the renderer (window.Together) and by the tests.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const LGTime = node ? require('./lgtime') : root.LGTime;

  const MINUTE = 60000;
  const MIN_MS = MINUTE;          // crossing a friend for less than a minute is not playing together
  const PROOF_MS = 90000;         // a friend's Linkgeek writes every 45 s: after two silences, they are not counted
  const JOIN_MS = 3 * MINUTE;     // a shorter hole (status changed, short cut) stays the same moment together
  const SLEEP_MS = 3 * MINUTE;    // no look for that long: this PC was asleep, that time is not counted
  const KEEP = 5000;
  const DUO_DAYS = 2;             // « duo le plus fidèle »: at least two different days

  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[™®©]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  /** The same game, even bought on two different platforms. */
  const sameGame = (a, b) => !!a && !!b && ((!!a.id && a.id === b.id) || (!!norm(a.name) && norm(a.name) === norm(b.name)));

  /** May the time with this friend be counted? */
  const counts = (f, blocked) => !!f && !!f.uid && f.state !== 'offline' && !!f.game && f.sharesPlay === true && !(blocked && blocked(f.uid));

  class Watch {
    /** @param {{ data: object }} store */
    constructor(store) { this.store = store; this.lastLook = 0; this.awakeSince = 0; }

    get list() {
      const d = this.store.data;
      if (!Array.isArray(d.sharedPlay)) d.sharedPlay = [];
      return d.sharedPlay;
    }

    /**
     * One look at who plays what. Called every 20 s while a game runs, and at each change.
     * @param {{ now: number, mine: { id, name, start }[], friends: object[], blocked?: (uid) => boolean }} o
     * @returns {boolean} something was written
     */
    look({ now, mine, friends, blocked }) {
      if (!this.lastLook || now - this.lastLook > SLEEP_MS || now < this.lastLook) this.awakeSince = this.lastLook ? now : 0;
      this.lastLook = now;
      let changed = this.noteChoices(friends);
      for (const f of friends || []) {
        if (!counts(f, blocked)) continue;
        const g = (mine || []).find((x) => sameGame(x, f.game));
        if (!g || !f.lastSeen) continue;
        const end = Math.min(now, f.lastSeen + PROOF_MS);
        const start = Math.max(g.start, f.since || now, this.awakeSince);
        changed = this.add({ uid: f.uid, name: String(f.realName || f.name || 'Joueur').slice(0, 40), gameId: g.id, start, end }) || changed;
      }
      return changed;
    }

    /** Remembers who shares nothing, so that they stay out of the page even without a connection. */
    noteChoices(friends) {
      const d = this.store.data; let changed = false;
      const off = d.sharedOff && typeof d.sharedOff === 'object' ? d.sharedOff : (d.sharedOff = {});
      for (const f of friends || []) {
        if (f.sharesPlay === false && !off[f.uid]) { off[f.uid] = true; changed = true; }
        if (f.sharesPlay === true && off[f.uid]) { delete off[f.uid]; changed = true; }
      }
      return changed;
    }

    /** Makes the last moment with this friend longer, or starts a new one. */
    add(x) {
      const list = this.list;
      let last = null;
      for (let i = list.length - 1; i >= 0 && i >= list.length - 200; i--) if (list[i].uid === x.uid && list[i].gameId === x.gameId) { last = list[i]; break; }
      if (last && x.start <= last.end + JOIN_MS) {
        if (x.end <= last.end) return false;
        last.end = x.end; last.name = x.name;
        return true;
      }
      if (x.end - x.start < MIN_MS) return false;
      list.push(x);
      if (list.length > KEEP) list.splice(0, 1000);
      return true;
    }
  }

  /** What may be shown: without the blocked players and those who share nothing. */
  const visible = (list, { off = {}, blocked } = {}) => (Array.isArray(list) ? list : []).filter((s) => s && s.uid && s.end > s.start && !off[s.uid] && !(blocked && blocked(s.uid)));

  /** Length without the overlaps: two friends at once are one hour of my time, not two. */
  function unionMs(list) {
    let ms = 0; let end = 0;
    for (const s of [...list].sort((a, b) => a.start - b.start)) { ms += Math.max(0, s.end - Math.max(s.start, end)); end = Math.max(end, s.end); }
    return ms;
  }
  const daysOf = (list) => { const k = new Set(); for (const s of list) { k.add(LGTime.dayKey(s.start)); k.add(LGTime.dayKey(s.end - 1)); } return k.size; };
  const group = (list, key) => { const m = new Map(); for (const s of list) { if (!m.has(s[key])) m.set(s[key], []); m.get(s[key]).push(s); } return m; };

  /**
   * The figures of the page, over [from, to[ (from 0: since the beginning), or null when there is nothing.
   * @param {object[]} list   store.data.sharedPlay, already through visible()
   * @param {{ from?: number, to?: number, hidden?: string[], game?: string }} o   hidden: games out of the library page
   */
  function view(list, { from = 0, to = Infinity, hidden = [], game = null } = {}) {
    const hide = new Set(hidden);
    const cut = (list || []).filter((s) => s.end > from && s.start < to && !hide.has(s.gameId) && (!game || s.gameId === game))
      .map((s) => ({ ...s, start: Math.max(s.start, from), end: Math.min(s.end, to) }));
    const ms = unionMs(cut);
    if (ms < MIN_MS) return null;
    const friends = [...group(cut, 'uid')].map(([uid, l]) => ({
      uid, name: l[l.length - 1].name, ms: unionMs(l), days: daysOf(l), first: Math.min(...l.map((s) => s.start)), last: Math.max(...l.map((s) => s.end)),
      games: [...group(l, 'gameId')].map(([id, x]) => ({ id, ms: unionMs(x) })).sort((a, b) => b.ms - a.ms),
    })).filter((f) => f.ms >= MIN_MS).sort((a, b) => b.ms - a.ms);
    const games = [...group(cut, 'gameId')].map(([id, l]) => ({
      id, ms: unionMs(l), friends: [...group(l, 'uid')].map(([uid, x]) => ({ uid, name: x[x.length - 1].name, ms: unionMs(x) })).sort((a, b) => b.ms - a.ms),
    })).filter((g) => g.ms >= MIN_MS).sort((a, b) => b.ms - a.ms);
    const best = friends.map((f) => ({ uid: f.uid, name: f.name, gameId: f.games[0].id, ms: f.games[0].ms })).sort((a, b) => b.ms - a.ms)[0] || null;
    const duo = [...friends].sort((a, b) => b.days - a.days || b.ms - a.ms)[0];
    return { ms, days: daysOf(cut), friends, games, best, duo: duo && duo.days >= DUO_DAYS ? duo : null };
  }

  const api = { Watch, view, visible, sameGame, counts, MIN_MS, PROOF_MS, JOIN_MS, SLEEP_MS, DUO_DAYS };
  if (node) module.exports = api;
  else root.Together = api;
})(typeof window !== 'undefined' ? window : globalThis);
