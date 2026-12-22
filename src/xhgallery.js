/**
 * Compétitif → Crosshair → « Communauté »: the online gallery of crosshairs (the only part of the crosshair tool
 * that sends anything online). Nothing is ever shown over a game: a crosshair of the gallery is opened in the editor,
 * and the player pastes its code (or copies its values) in the game.
 *
 *   xhair/items/{id}        { uid, by, name, game, p, slot, at, l, u }: one published crosshair. `by` = the author's
 *                           pseudo, `p` = the same payload as a crosshair shared in the chat (XH.pack), `l` = likes,
 *                           `u` = how many players opened it with « Utiliser ». Read by every signed-in player;
 *                           written once by its author, removed by its author or the administrator.
 *   xhair/by/{uid}/{slot}   id: my publications, ten slots (0–9) — the limit per player is in the Firebase rules.
 *   xhair/likes/{uid}/{id}  true: what I liked. Mine only; goes with +1 / -1 on the crosshair, in one write.
 *   xhair/used/{uid}/{id}   true: what I already opened, so that a use counts once per player.
 *   rate/{uid}/xh           anti-spam counter: 10 publications an hour (src/online.js RATE).
 *   reports/{id}.xh         { id, name }: a report about a crosshair (src/safety.js), read by the administrator.
 *
 * Names are filtered here, when publishing AND when reading (a crosshair whose name or author does not pass is not
 * shown), and the crosshairs of players I blocked are hidden.
 */
const crypto = require('crypto');
const XH = require('./crosshair');

const SV_TIME = { '.sv': 'timestamp' };
const SLOTS = 10;         // crosshairs one player can have in the gallery
const RECENT = 200;       // how many of the latest are read
const TOP = 100;          // and how many of the most liked
const CACHE_MS = 30 * 1000;
const SORTS = ['trend', 'top', 'new'];
const ID_RE = /^[A-Za-z0-9]{20}$/;

const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const validUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(u);
const newId = (n = 20) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; return Array.from(crypto.randomBytes(n), (b) => A[b % A.length]).join(''); };
const count = (n) => Math.max(0, Math.floor(Number(n)) || 0);

/* ---------------- names that are not published ---------------- */
// Letters only, accents and usual look-alikes folded (« c0nn4rd », « c.o.n.n.a.r.d »), repeated letters kept once.
const LOOK = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '€': 'e', '|': 'i' };
const fold = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[013457@$!€|89]/g, (c) => LOOK[c] || c);
const squeeze = (s) => s.replace(/(.)\1+/g, '$1');
// found anywhere in the name (long enough not to sit inside an ordinary word)
const BAD_PARTS = ['conard', 'conase', 'salop', 'encule', 'enfoire', 'batard', 'niquetamere', 'niquetarace', 'filsdepute', 'tapete', 'pedophil', 'negre', 'negro', 'bougnoul', 'youpin', 'bicot', 'nazi', 'hitler', 'violeur',
  'fuck', 'bitch', 'whore', 'slut', 'pusy', 'penis', 'vagin', 'porn', 'ashole', 'dickhead', 'jihad', 'heilhit', 'siegheil'];
// only as a whole word (short, or part of ordinary words)
const BAD_WORDS = ['pute', 'putes', 'ntm', 'fdp', 'tg', 'pd', 'chatte', 'couilles', 'nique', 'pedo', 'kys', 'shit', 'cock', 'cum', 'dick', 'rape', 'rapist', 'fag', 'fags', 'fagot', 'fagots', 'niger', 'nigers', 'niga', 'nigas', 'tits', 'sex', 'sexe', 'kkk', 'cunt', 'cunts'];
/** True when a name (crosshair or author) must not appear in the gallery. */
function badName(s) {
  const f = fold(s);
  const flat = squeeze(f.replace(/[^a-z]/g, ''));
  if (BAD_PARTS.some((w) => flat.includes(w))) return true;
  return f.split(/[^a-z]+/).filter(Boolean).some((w) => BAD_WORDS.includes(w) || BAD_WORDS.includes(squeeze(w)));
}

/** How « Tendances » ranks: likes and uses, worth less as the crosshair gets older. */
const trend = (it, now) => (it.likes * 2 + it.uses + 1) / Math.pow(Math.max(0, now - it.at) / 3600000 + 6, 1.3);
function sortItems(items, sort, now) {
  const by = sort === 'new' ? (a, b) => b.at - a.at : sort === 'top' ? (a, b) => b.likes - a.likes || b.uses - a.uses || b.at - a.at : (a, b) => trend(b, now) - trend(a, now) || b.at - a.at;
  return items.slice().sort(by);
}

class Gallery {
  /**
   * @param {object} o
   * @param {object} o.online     src/online.js (db, rated, session, getIdentity)
   * @param {Function} [o.isBlocked] uid -> true for a player I blocked
   * @param {Function} [o.isAdmin]   () -> true on the administrator's PC
   * @param {Function} [o.now]
   */
  constructor(o) {
    this.online = o.online; this.isBlocked = o.isBlocked || (() => false); this.isAdmin = o.isAdmin || (() => false);
    this.now = o.now || (() => Date.now());
    this.cache = null; // { at, uid, rows: { id: raw }, likes, used, by: { slot: id } }
  }
  get me() { return this.online && this.online.session ? this.online.session.uid : null; }

  /** One row of the server as the page shows it, or null when it must not be shown. */
  read(id, r) {
    if (!ID_RE.test(id) || !r || typeof r !== 'object' || !validUid(r.uid) || !XH.FORMATS.includes(r.game)) return null;
    const mine = r.uid === this.me;
    const name = XH.cleanName(r.name); const by = clip(r.by, 40) || 'Joueur';
    const v = typeof r.p === 'string' ? XH.unpack(r.game, r.p) : null;
    if (!name || !v) return null;
    if (!mine && (badName(name) || badName(by) || (this.isBlocked(r.uid) && !this.isAdmin()))) return null;
    const c = this.cache || { likes: {}, used: {} };
    return { id, uid: r.uid, by, name, game: r.game, v, slot: String(r.slot), at: Number(r.at) || 0, likes: count(r.l), uses: count(r.u), liked: c.likes[id] === true, used: c.used[id] === true, mine, trend: 0 };
  }

  /** What the page gets: { online, me, admin, items, slots: { used, max } }. */
  view() {
    const c = this.cache; const me = this.me;
    if (!me || !c || c.uid !== me) return { online: !!me, me, admin: this.isAdmin(), items: [], slots: { used: 0, max: SLOTS } };
    const items = Object.entries(c.rows).map(([id, r]) => this.read(id, r)).filter(Boolean);
    const now = this.now(); for (const it of items) it.trend = trend(it, now);
    return { online: true, me, admin: this.isAdmin(), items: sortItems(items, 'new', this.now()), slots: { used: Object.keys(c.by).length, max: SLOTS }, at: c.at };
  }

  /** Reads the gallery (the latest and the most liked), my likes, what I opened and my slots; kept 30 s. */
  async list(force) {
    const me = this.me;
    if (!me) { this.cache = null; return this.view(); }
    if (!force && this.cache && this.cache.uid === me && this.now() - this.cache.at < CACHE_MS) return this.view();
    const q = (key, n) => this.online.db('GET', 'xhair/items', undefined, { orderBy: JSON.stringify(key), limitToLast: n });
    const mine = (p) => this.online.db('GET', `xhair/${p}/${me}`).catch(() => null);
    const [recent, top, likes, used, by] = await Promise.all([q('at', RECENT), q('l', TOP), mine('likes'), mine('used'), mine('by')]);
    const obj = (x) => (x && typeof x === 'object' ? x : {});
    const rows = { ...obj(top), ...obj(recent) };
    // my slots: an older crosshair of mine may be in neither list; a slot whose crosshair is gone is free
    const slots = {};
    for (const [slot, id] of Object.entries(obj(by))) {
      if (!/^[0-9]$/.test(slot) || !ID_RE.test(String(id))) continue;
      if (!rows[id]) { const r = await this.online.db('GET', `xhair/items/${id}`).catch(() => undefined); if (r === undefined) { slots[slot] = id; continue; } if (!r) continue; rows[id] = r; }
      slots[slot] = id;
    }
    this.cache = { at: this.now(), uid: me, rows, likes: obj(likes), used: obj(used), by: slots };
    return this.view();
  }

  /** Publishes one crosshair: { name, game, v }. Returns its id. */
  async publish(input) {
    const me = this.me;
    if (!me) throw new Error('Connecte-toi au mode en ligne pour publier un viseur');
    const p0 = input && typeof input === 'object' ? input : {};
    const game = String(p0.game || '');
    if (!XH.FORMATS.includes(game)) throw new Error('Jeu inconnu');
    const name = XH.cleanName(p0.name);
    if (!name) throw new Error('Donne un nom à ton viseur');
    if (badName(name)) throw new Error('Ce nom ne peut pas être publié : choisis-en un autre.');
    const by = clip(this.online.getIdentity().name, 40) || 'Joueur';
    if (badName(by)) throw new Error('Ton pseudo ne peut pas être affiché dans la galerie.');
    const p = XH.pack(game, p0.v);
    if (!p) throw new Error('Ce viseur ne peut pas être publié');
    await this.list(true);
    const c = this.cache;
    if (Object.values(c.by).some((id) => c.rows[id] && c.rows[id].game === game && c.rows[id].p === p)) throw new Error('Tu as déjà publié ce viseur.');
    const slot = Array.from({ length: SLOTS }, (_, i) => String(i)).find((s) => !c.by[s]);
    if (slot === undefined) throw new Error('Tu as déjà 10 viseurs dans la galerie : retires-en un.');
    const id = newId();
    await this.online.rated('xh', { [`xhair/items/${id}`]: { uid: me, by, name, game, p, slot, at: SV_TIME, l: 0, u: 0 }, [`xhair/by/${me}/${slot}`]: id });
    c.rows[id] = { uid: me, by, name, game, p, slot, at: this.now(), l: 0, u: 0 }; c.by[slot] = id;
    return id;
  }

  /** Removes a crosshair: mine (with its slot), or any when I am the administrator. */
  async remove(id) {
    const me = this.me; const c = this.cache;
    if (!me || !ID_RE.test(id)) throw new Error('Viseur introuvable');
    const r = c && c.rows[id];
    if (r && r.uid === me) await this.online.db('PATCH', '', { [`xhair/items/${id}`]: null, [`xhair/by/${me}/${r.slot}`]: null });
    else if (this.isAdmin()) await this.online.db('DELETE', `xhair/items/${id}`);
    else throw new Error('Tu ne peux retirer que tes propres viseurs');
    if (c) { delete c.rows[id]; for (const s of Object.keys(c.by)) if (c.by[s] === id) delete c.by[s]; }
  }

  /** +1 / -1 on a counter together with my mark; the count is read first, and once more if somebody was faster. */
  async bump(id, field, node, on) {
    const me = this.me;
    const attempt = async () => {
      const cur = await this.online.db('GET', `xhair/items/${id}/${field}`);
      if (typeof cur !== 'number') { const e = new Error('Ce viseur n\'est plus dans la galerie'); e.gone = true; throw e; }
      const next = cur + (on ? 1 : -1);
      await this.online.db('PATCH', '', { [`xhair/items/${id}/${field}`]: next, [`xhair/${node}/${me}/${id}`]: on ? true : null });
      return next;
    };
    try { return await attempt(); } catch (e) { if (!e.denied) throw e; return attempt(); }
  }

  async like(id, on) {
    const me = this.me; const c = this.cache;
    if (!me) throw new Error('Connecte-toi au mode en ligne');
    if (!ID_RE.test(id)) throw new Error('Viseur introuvable');
    if (c && (c.likes[id] === true) === !!on) return;
    try {
      const n = await this.bump(id, 'l', 'likes', !!on);
      if (c) { if (on) c.likes[id] = true; else delete c.likes[id]; if (c.rows[id]) c.rows[id].l = n; }
    } catch (e) {
      if (e.gone && c) delete c.rows[id];
      if (e.denied && c) { // my mark was not what this PC believed (another PC): read it again
        const mark = await this.online.db('GET', `xhair/likes/${me}/${id}`).catch(() => null);
        if (mark === true) c.likes[id] = true; else delete c.likes[id];
      }
      throw e;
    }
  }

  /** « Utiliser » was clicked: counted once per player, never an error for the page. */
  async use(id) {
    const me = this.me; const c = this.cache;
    if (!me || !ID_RE.test(id) || (c && c.used[id] === true) || (c && c.rows[id] && c.rows[id].uid === me)) return false;
    try { const n = await this.bump(id, 'u', 'used', true); if (c) { c.used[id] = true; if (c.rows[id]) c.rows[id].u = n; } return true; } catch { if (c) c.used[id] = true; return false; }
  }

  /** Account deletion, before the profile goes: my crosshairs leave the gallery with their slots. */
  async deleteMine() {
    const me = this.me; if (!me) return;
    const by = await this.online.db('GET', `xhair/by/${me}`).catch(() => null);
    for (const [slot, id] of Object.entries(by && typeof by === 'object' ? by : {})) {
      if (ID_RE.test(String(id))) await this.online.db('PATCH', '', { [`xhair/items/${id}`]: null, [`xhair/by/${me}/${slot}`]: null }).catch(() => {});
    }
    this.cache = null;
  }
  /** Account deletion, once the profile is gone: the rules then let these lists go. */
  lateDeletePaths() { const me = this.me; return me ? [`xhair/by/${me}`, `xhair/likes/${me}`, `xhair/used/${me}`, `rate/${me}/xh`] : []; }
}

module.exports = { Gallery, badName, sortItems, trend, SLOTS, SORTS };
