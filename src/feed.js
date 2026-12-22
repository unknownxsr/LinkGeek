/**
 * Fil d'activité des amis.
 *
 *   feed/{uid}/{id}   { t, at, a?, b?, n?, img?, r/{emoji}/{uid} }
 *     t: ach (succès) · level · rank · pass (palier du Link Pass) · game (jeu ajouté) · record (record de
 *        session) · live (live Twitch qui commence)
 *     a, b: short texts (name of the achievement, of the game…), n: a number (level, tier, minutes, count),
 *     img: an https image (cover), r: reactions, like under a message.
 *
 * Each player writes THEIR OWN events only; friends read them (not blocked players, and nobody when
 * « Partager mon activité avec mes amis » is off: the Firebase rules check it). No spam: events of the
 * same kind within GROUP_MS are merged into one, only the last KEEP events are kept, and events older
 * than MAX_DAYS are erased. Friends' feeds are read on demand (page Amis / Accueil), never in a loop.
 */
const crypto = require('crypto');

const KEEP = 50;
const MAX_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const GROUP_MS = 15 * 60 * 1000;
const PER_FRIEND = 6;
const SHOW = 40;
const CACHE_MS = 2 * 60 * 1000;
const TYPES = ['ach', 'level', 'rank', 'pass', 'game', 'record', 'live'];
const MERGE = new Set(['ach', 'game', 'level', 'pass']); // several in a row become one line

const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const httpsOnly = (u) => (typeof u === 'string' && /^https:\/\//.test(u) && u.length <= 500 ? u : null);
const evId = () => Date.now().toString(36).padStart(9, '0') + Array.from(crypto.randomBytes(8), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
const cleanEmoji = (e) => { const x = String(e == null ? '' : e).trim(); return x && x.length <= 12 && !/[.$#[\]/\u0000-\u0020\u007f]/.test(x) ? x : null; };

class Feed {
  /**
   * @param {object} o
   * @param {object} o.online
   * @param {object} o.store
   * @param {(type: string) => boolean} o.shares   is this kind of event shared? (src/safety.js)
   * @param {(uid: string) => boolean} o.isBlocked
   * @param {(state: object) => void} o.onChange
   */
  constructor(o) {
    Object.assign(this, o);
    this.items = [];
    this.loadedAt = 0;
    this.loading = null;
  }

  get me() { return this.online.session ? this.online.session.uid : null; }
  get local() {
    const d = this.store.data;
    const f = (d.feed = d.feed && typeof d.feed === 'object' ? d.feed : {});
    f.mine = Array.isArray(f.mine) ? f.mine : []; // [{ id, t, at, n }] my own events, oldest first
    return f;
  }

  state() { return { items: this.items, loadedAt: this.loadedAt }; }
  stop() { this.items = []; this.loadedAt = 0; }

  /** Publishes one of my events (nothing when the sharing option is off). */
  async publish(t, d = {}) {
    const me = this.me;
    if (!me || !TYPES.includes(t) || !this.shares(t)) return false;
    const l = this.local;
    const now = this.online.now();
    const a = clip(d.a, 120);
    const b = clip(d.b, 120);
    const img = httpsOnly(d.img);
    const last = [...l.mine].reverse().find((x) => x.t === t);
    try {
      if (last && MERGE.has(t) && now - last.at < GROUP_MS) {
        // close events: one line (« 3 succès débloqués »); level and pass keep the highest value
        const n = t === 'level' || t === 'pass' ? Math.max(Number(d.n) || 0, last.n || 0) : (last.n || 1) + (Number(d.n) || 1);
        await this.online.db('PATCH', `feed/${me}/${last.id}`, { at: now, n, ...(a ? { a } : {}), ...(b ? { b } : {}), ...(img ? { img } : {}) });
        last.at = now; last.n = n;
      } else {
        const id = evId();
        const ev = { t, at: now };
        if (a) ev.a = a;
        if (b) ev.b = b;
        if (img) ev.img = img;
        if (Number.isFinite(Number(d.n))) ev.n = Math.round(Number(d.n));
        await this.online.db('PUT', `feed/${me}/${id}`, ev);
        l.mine.push({ id, t, at: now, n: ev.n || 1 });
      }
    } catch { return false; }
    // keep the last KEEP events, none older than MAX_DAYS
    l.mine.sort((x, y) => x.at - y.at);
    const drop = [...l.mine.filter((x) => x.at < now - MAX_DAYS * DAY), ...l.mine.slice(0, Math.max(0, l.mine.length - KEEP))];
    for (const x of new Set(drop)) { this.online.db('DELETE', `feed/${me}/${x.id}`).catch(() => {}); l.mine.splice(l.mine.indexOf(x), 1); }
    this.store.save();
    return true;
  }

  /** Once a day: erases what the list on this PC no longer knows (another PC, a reinstall). */
  async cleanup() {
    const me = this.me;
    if (!me) return;
    const all = (await this.online.db('GET', `feed/${me}`).catch(() => null)) || {};
    const now = this.online.now();
    const rows = Object.entries(all).map(([id, v]) => ({ id, t: v && v.t, at: Number(v && v.at) || 0, n: Number(v && v.n) || 1 })).sort((x, y) => x.at - y.at);
    const keep = rows.filter((x) => x.at >= now - MAX_DAYS * DAY).slice(-KEEP);
    const ids = new Set(keep.map((x) => x.id));
    const gone = rows.filter((x) => !ids.has(x.id));
    if (gone.length) await this.online.db('PATCH', `feed/${me}`, Object.fromEntries(gone.map((x) => [x.id, null]))).catch(() => {});
    this.local.mine = keep;
    this.store.save();
  }

  /** The recent events of my friends, newest first. */
  async load(force = false) {
    const me = this.me;
    if (!me) { this.items = []; return this.state(); }
    if (!force && this.loadedAt && Date.now() - this.loadedAt < CACHE_MS) return this.state();
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const friends = (this.online.snapshot.friends || []).filter((f) => !this.isBlocked(f.uid));
      const since = this.online.now() - MAX_DAYS * DAY;
      const out = [];
      await Promise.all(friends.map(async (f) => {
        const raw = await this.online.db('GET', `feed/${f.uid}`, undefined, { orderBy: '"at"', limitToLast: PER_FRIEND }).catch(() => null);
        for (const [id, v] of Object.entries(raw || {})) {
          if (!v || typeof v !== 'object' || !TYPES.includes(v.t) || !(Number(v.at) > since)) continue;
          const reacts = [];
          for (const [e, who] of Object.entries(v.r && typeof v.r === 'object' ? v.r : {})) {
            const uids = who && typeof who === 'object' ? Object.keys(who).sort((a, b) => Number(b === me) - Number(a === me)) : []; // « Toi » first
            if (cleanEmoji(e) && uids.length) reacts.push({ e, n: uids.length, mine: uids.includes(me), who: uids.slice(0, 12).map((u) => (u === me ? 'Toi' : (friends.find((x) => x.uid === u) || {}).name || 'Joueur')) });
          }
          out.push({ uid: f.uid, name: f.name, photo: f.photo || null, frame: f.frame || null, id, t: v.t, at: Number(v.at), a: clip(v.a, 120), b: clip(v.b, 120), n: Number(v.n) || 0, img: httpsOnly(v.img), reacts });
        }
      }));
      out.sort((x, y) => y.at - x.at);
      this.items = out.slice(0, SHOW);
      this.loadedAt = Date.now();
      return this.state();
    })().finally(() => { this.loading = null; });
    return this.loading;
  }

  /** Adds or removes my reaction under a friend's event. */
  async react(uid, id, emoji, on) {
    const me = this.me;
    const e = cleanEmoji(emoji);
    if (!me || !e || !/^[a-z0-9]{12,24}$/.test(String(id))) throw new Error('Réaction impossible');
    const path = `feed/${uid}/${id}/r/${encodeURIComponent(e)}/${me}`;
    if (on) await this.online.db('PUT', path, true); else await this.online.db('DELETE', path);
    const it = this.items.find((x) => x.uid === uid && x.id === id);
    if (it) {
      let r = it.reacts.find((x) => x.e === e);
      if (on && !r) { r = { e, n: 0, mine: false, who: [] }; it.reacts.push(r); }
      if (r && on !== r.mine) { r.mine = on; r.n += on ? 1 : -1; r.who = on ? [...r.who, 'Toi'] : r.who.filter((w) => w !== 'Toi'); }
      it.reacts = it.reacts.filter((x) => x.n > 0);
    }
    return this.state();
  }

  /** Account deletion. */
  deletePaths() { return this.me ? [`feed/${this.me}`] : []; }
}

module.exports = { Feed, TYPES, KEEP, MAX_DAYS };
