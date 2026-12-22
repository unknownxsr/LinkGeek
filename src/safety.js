/**
 * Confidentialité et sécurité de la page Amis.
 *
 *   blocks/{uid}/{other}    true: players I blocked. Only I can read the list; the Firebase rules use it
 *                           to refuse their messages, friend requests and invites, and to hide my presence.
 *   privacy/{uid}           { dm: all|friends|none, req: all|fof|none, act: bool, types: { ach: bool… } }
 *                           « Qui peut m'écrire », « Qui peut m'envoyer une demande d'ami », and what my
 *                           activity feed shares (src/feed.js). Readable by signed-in players (the app must
 *                           know why a write would be refused), written by me only.
 *   private/{uid}           my private notes about my friends: nick, note, fav, cats, catOf. Readable and
 *                           writable by me only; a copy of what is kept on this PC, so a new PC finds it again.
 *   reports/{id}            { uid, name, target, targetName, reason, note, msg, xh, at }: a report (`xh` =
 *                           { id, name } when it is about a crosshair of the gallery). Readable by the
 *                           administrator only.
 *   warnings/{uid}/{id}     { reason, at }: a warning written by the administrator, read once by the player.
 *   banned/{uid}            { at, reason }: online access suspended by the administrator (the rules then
 *                           refuse this player's messages, requests, presence and activity).
 */
const crypto = require('crypto');

const SV_TIME = { '.sv': 'timestamp' };
const REASONS = ['harass', 'shock', 'scam', 'spam', 'other'];
const DM = ['all', 'friends', 'none'];
const REQ = ['all', 'fof', 'none'];
const FEED_TYPES = ['ach', 'level', 'rank', 'pass', 'game', 'record', 'live'];
const REPORT_GAP = 20 * 1000;
const NICK_MAX = 40;
const NOTE_MAX = 300;
const CAT_MAX = 12;       // categories
const CAT_NAME_MAX = 30;

const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const httpsOnly = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
const validUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(u);
const newId = (n = 20) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; return Array.from(crypto.randomBytes(n), (b) => A[b % A.length]).join(''); };
const catId = () => 'c' + Array.from(crypto.randomBytes(8), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

class Safety {
  /**
   * @param {object} o
   * @param {object} o.online   src/online.js
   * @param {object} o.store
   * @param {(state: object) => void} o.onChange
   */
  constructor(o) {
    Object.assign(this, o);
    this.banned = null;
    this.pushT = null;
  }

  get me() { return this.online.session ? this.online.session.uid : null; }
  get local() {
    const d = this.store.data;
    const s = (d.safety = d.safety && typeof d.safety === 'object' ? d.safety : {});
    s.blocked = s.blocked && typeof s.blocked === 'object' ? s.blocked : {}; // uid -> { name, photo, at }
    const p = (s.privacy = s.privacy && typeof s.privacy === 'object' ? s.privacy : {});
    if (!DM.includes(p.dm)) p.dm = 'friends';
    if (!REQ.includes(p.req)) p.req = 'all';
    if (typeof p.act !== 'boolean') p.act = true;
    p.types = p.types && typeof p.types === 'object' ? p.types : {};
    const v = (s.priv = s.priv && typeof s.priv === 'object' ? s.priv : {});
    for (const k of ['nick', 'note', 'fav', 'cats', 'catOf']) v[k] = v[k] && typeof v[k] === 'object' ? v[k] : {};
    return s;
  }

  isBlocked(uid) { return !!this.local.blocked[uid]; }
  blockedSet() { return new Set(Object.keys(this.local.blocked)); }
  privacy() { return this.local.privacy; }
  /** May this kind of event go to my activity feed? */
  shares(type) { const p = this.local.privacy; return p.act !== false && p.types[type] !== false; }

  state() {
    const l = this.local;
    return {
      blocked: Object.entries(l.blocked).map(([uid, b]) => ({ uid, name: b.name || 'Joueur', photo: b.photo || null, at: b.at || 0 })).sort((a, b) => b.at - a.at),
      privacy: { dm: l.privacy.dm, req: l.privacy.req, act: l.privacy.act, types: Object.fromEntries(FEED_TYPES.map((t) => [t, l.privacy.types[t] !== false])) },
      priv: l.priv,
      banned: this.banned,
      warning: l.warn || null,
      catMax: CAT_MAX,
    };
  }
  changed() { if (this.onChange) this.onChange(this.state()); }

  /** At sign-in: brings this PC and the server together, then reads a suspension / warnings. */
  async start() {
    const me = this.me;
    if (!me) return;
    const l = this.local;
    const get = (p) => this.online.db('GET', p).catch(() => undefined);
    const [blocks, privacy, priv, banned, warnings] = await Promise.all([get(`blocks/${me}`), get(`privacy/${me}`), get(`private/${me}`), get(`banned/${me}`), get(`warnings/${me}`)]);
    if (blocks !== undefined) {
      const srv = blocks && typeof blocks === 'object' ? blocks : {};
      for (const uid of Object.keys(srv)) if (!l.blocked[uid] && validUid(uid)) l.blocked[uid] = { name: 'Joueur', photo: null, at: Date.now() };
      for (const uid of Object.keys(l.blocked)) if (!srv[uid]) this.online.db('PUT', `blocks/${me}/${uid}`, true).catch(() => {});
    }
    if (privacy !== undefined) {
      if (privacy && typeof privacy === 'object' && !l.privacySet) {
        // a new PC: take what the server knows
        if (DM.includes(privacy.dm)) l.privacy.dm = privacy.dm;
        if (REQ.includes(privacy.req)) l.privacy.req = privacy.req;
        if (typeof privacy.act === 'boolean') l.privacy.act = privacy.act;
        if (privacy.types && typeof privacy.types === 'object') for (const t of FEED_TYPES) if (privacy.types[t] === false) l.privacy.types[t] = false;
        l.privacySet = true;
      } else if (l.privacySet) this.pushPrivacy().catch(() => {});
    }
    if (priv !== undefined && priv && typeof priv === 'object' && !l.privSet) {
      const v = l.priv;
      for (const k of ['nick', 'note', 'fav', 'cats', 'catOf']) if (priv[k] && typeof priv[k] === 'object') v[k] = { ...priv[k], ...v[k] };
      l.privSet = true;
    }
    if (banned !== undefined) this.banned = banned && typeof banned === 'object' ? { at: Number(banned.at) || 0, reason: REASONS.includes(banned.reason) ? banned.reason : 'other' } : null;
    if (warnings && typeof warnings === 'object') {
      for (const [id, w] of Object.entries(warnings)) {
        if (w && typeof w === 'object') l.warn = { reason: REASONS.includes(w.reason) ? w.reason : 'other', at: Number(w.at) || 0 }; // shown until « J'ai compris »
        this.online.db('DELETE', `warnings/${me}/${id}`).catch(() => {});
      }
    }
    this.store.save();
    this.changed();
  }
  stop() { this.banned = null; clearTimeout(this.pushT); }
  warnSeen() { delete this.local.warn; this.store.save(); this.changed(); return this.state(); }

  /* ---------- blocking ---------- */
  /** Blocks a player: no more messages, requests, invites or presence; removed from my friends. */
  async block(uid, name, photo) {
    const me = this.me;
    if (!me) throw new Error('Connecte-toi au mode en ligne');
    if (!validUid(uid) || uid === me) throw new Error('Joueur inconnu');
    await this.online.db('PUT', `blocks/${me}/${uid}`, true);
    this.local.blocked[uid] = { name: clip(name, 40) || 'Joueur', photo: httpsOnly(photo), at: Date.now() };
    this.store.save();
    // each on its own: one refused path must not keep the others
    await Promise.all([`friends/${me}/${uid}`, `friends/${uid}/${me}`, `requests/${me}/${uid}`, `requests/${uid}/${me}`, `inbox/${me}/${uid}`, `invites/${me}/${uid}`]
      .map((p) => this.online.db('DELETE', p).catch(() => {})));
    this.changed();
    await this.online.poll().catch(() => {});
  }
  async unblock(uid) {
    const me = this.me;
    if (!me) throw new Error('Connecte-toi au mode en ligne');
    await this.online.db('DELETE', `blocks/${me}/${uid}`);
    delete this.local.blocked[uid];
    this.store.save();
    this.changed();
    await this.online.poll().catch(() => {});
  }

  /* ---------- privacy ---------- */
  async setPrivacy(patch) {
    const p = this.local.privacy;
    if (patch && DM.includes(patch.dm)) p.dm = patch.dm;
    if (patch && REQ.includes(patch.req)) p.req = patch.req;
    if (patch && typeof patch.act === 'boolean') p.act = patch.act;
    if (patch && patch.type && FEED_TYPES.includes(patch.type.id)) { if (patch.type.on) delete p.types[patch.type.id]; else p.types[patch.type.id] = false; }
    this.local.privacySet = true;
    this.store.save();
    this.changed();
    if (this.me) await this.pushPrivacy();
    return this.state();
  }
  pushPrivacy() {
    const p = this.local.privacy;
    const types = Object.fromEntries(FEED_TYPES.filter((t) => p.types[t] === false).map((t) => [t, false]));
    return this.online.db('PUT', `privacy/${this.me}`, { dm: p.dm, req: p.req, act: p.act !== false, ...(Object.keys(types).length ? { types } : {}) });
  }

  /* ---------- private notes about my friends (this PC + a copy only I can read) ---------- */
  setFriend(uid, patch) {
    if (!validUid(uid)) throw new Error('Joueur inconnu');
    const v = this.local.priv;
    const put = (k, val) => { if (val) v[k][uid] = val; else delete v[k][uid]; };
    if (patch && 'nick' in patch) put('nick', clip(patch.nick, NICK_MAX));
    if (patch && 'note' in patch) put('note', String(patch.note || '').replace(/\r/g, '').trim().slice(0, NOTE_MAX));
    if (patch && 'fav' in patch) put('fav', patch.fav ? true : null);
    if (patch && 'cat' in patch) put('catOf', patch.cat && v.cats[patch.cat] ? patch.cat : null);
    return this.savePriv();
  }
  catCreate(name) {
    const v = this.local.priv;
    const n = clip(name, CAT_NAME_MAX);
    if (!n) throw new Error('Donne un nom à la catégorie');
    if (Object.keys(v.cats).length >= CAT_MAX) throw new Error(`${CAT_MAX} catégories au maximum`);
    const id = catId();
    v.cats[id] = { name: n, o: Date.now() };
    this.savePriv();
    return id;
  }
  catRename(id, name) {
    const c = this.local.priv.cats[id];
    const n = clip(name, CAT_NAME_MAX);
    if (!c) throw new Error('Catégorie introuvable');
    if (!n) throw new Error('Donne un nom à la catégorie');
    c.name = n;
    return this.savePriv();
  }
  catDelete(id) {
    const v = this.local.priv;
    delete v.cats[id];
    for (const [uid, c] of Object.entries(v.catOf)) if (c === id) delete v.catOf[uid];
    return this.savePriv();
  }
  catToggle(id) {
    const c = this.local.priv.cats[id];
    if (c) { if (c.shut) delete c.shut; else c.shut = true; }
    return this.savePriv();
  }
  savePriv() {
    this.local.privSet = true;
    this.store.save();
    this.changed();
    clearTimeout(this.pushT);
    this.pushT = setTimeout(() => { if (this.me) this.online.db('PUT', `private/${this.me}`, this.local.priv).catch(() => {}); }, 1500);
    return this.state();
  }

  /* ---------- reports ---------- */
  async report(r) {
    const me = this.me;
    if (!me) throw new Error('Connecte-toi au mode en ligne');
    const target = r && r.target;
    if (!validUid(target) || target === me) throw new Error('Joueur inconnu');
    if (!REASONS.includes(r.reason)) throw new Error('Choisis un motif');
    const l = this.local;
    if (Date.now() - (l.reportAt || 0) < REPORT_GAP) throw new Error('Attends quelques secondes avant un autre signalement');
    const id = this.online.getIdentity();
    const body = { uid: me, name: clip(id.name, 40) || 'Joueur', target, reason: r.reason, at: SV_TIME };
    const tn = clip(r.targetName, 40);
    if (tn) body.targetName = tn;
    const note = String(r.note || '').trim().slice(0, 500);
    if (note) body.note = note;
    if (r.msg && typeof r.msg === 'object' && String(r.msg.text || '').trim()) {
      body.msg = { text: String(r.msg.text).slice(0, 500) };
      if (Number(r.msg.at)) body.msg.at = Number(r.msg.at);
      if (r.msg.conv) body.msg.conv = clip(r.msg.conv, 64);
      if (r.msg.id) body.msg.id = clip(r.msg.id, 24);
    }
    if (r.xh && typeof r.xh === 'object' && /^[A-Za-z0-9]{20}$/.test(String(r.xh.id))) body.xh = { id: String(r.xh.id), name: clip(r.xh.name, 24) }; // a crosshair of the gallery
    await this.online.db('PUT', `reports/${newId()}`, body);
    l.reportAt = Date.now();
    this.store.save();
  }

  /* ---------- administrator ---------- */
  async listReports() {
    const [raw, banned] = await Promise.all([this.online.db('GET', 'reports'), this.online.db('GET', 'banned').catch(() => null)]);
    const reports = Object.entries(raw || {}).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => ({
      id, uid: clip(v.uid, 64), name: clip(v.name, 40) || 'Joueur', target: clip(v.target, 64), targetName: clip(v.targetName, 40) || 'Joueur',
      reason: REASONS.includes(v.reason) ? v.reason : 'other', note: String(v.note || '').slice(0, 500),
      msg: v.msg && typeof v.msg === 'object' ? { text: String(v.msg.text || '').slice(0, 500), at: Number(v.msg.at) || 0 } : null,
      xh: v.xh && typeof v.xh === 'object' && /^[A-Za-z0-9]{20}$/.test(String(v.xh.id)) ? { id: String(v.xh.id), name: clip(v.xh.name, 24) } : null,
      status: v.status === 'warned' || v.status === 'banned' || v.status === 'removed' ? v.status : null, at: Number(v.at) || 0,
    })).sort((a, b) => b.at - a.at);
    const names = Object.fromEntries(reports.map((r) => [r.target, r.targetName]));
    return {
      reports,
      banned: Object.entries(banned || {}).map(([uid, b]) => ({ uid, name: names[uid] || 'Joueur', at: Number(b && b.at) || 0, reason: REASONS.includes(b && b.reason) ? b.reason : 'other' })).sort((a, b) => b.at - a.at),
    };
  }
  /** ignore: the report is erased · warn: the player reads a warning at their next start · ban: online access suspended · remove: the reported crosshair leaves the gallery. */
  async reportAction(id, action) {
    if (!/^[A-Za-z0-9]{20}$/.test(String(id))) throw new Error('Signalement introuvable');
    if (action === 'ignore') { await this.online.db('DELETE', `reports/${id}`); return; }
    const r = await this.online.db('GET', `reports/${id}`);
    if (!r || !validUid(r.target)) throw new Error('Signalement introuvable');
    const reason = REASONS.includes(r.reason) ? r.reason : 'other';
    if (action === 'remove') {
      if (!r.xh || !/^[A-Za-z0-9]{20}$/.test(String(r.xh.id))) throw new Error('Ce signalement ne concerne pas un viseur');
      await this.online.db('DELETE', `xhair/items/${r.xh.id}`);
      await this.online.db('PUT', `reports/${id}/status`, 'removed');
    } else if (action === 'warn') {
      await this.online.db('PUT', `warnings/${r.target}/${id}`, { reason, at: SV_TIME });
      await this.online.db('PUT', `reports/${id}/status`, 'warned');
    } else if (action === 'ban') {
      await this.online.db('PUT', `banned/${r.target}`, { at: SV_TIME, reason });
      await this.online.db('PUT', `reports/${id}/status`, 'banned');
    } else throw new Error('Action inconnue');
  }
  async unban(uid) {
    if (!validUid(uid)) throw new Error('Joueur inconnu');
    await this.online.db('DELETE', `banned/${uid}`);
  }

  /** Account deletion. */
  deletePaths() {
    const me = this.me;
    return me ? [`blocks/${me}`, `privacy/${me}`, `private/${me}`, `warnings/${me}`] : [];
  }
}

module.exports = { Safety, REASONS, FEED_TYPES };
