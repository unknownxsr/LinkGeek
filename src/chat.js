/**
 * Messagerie entre amis, on top of the online mode (same Firebase database as src/online.js):
 *
 *   chats/{a_b}/{id}     { from, to, text, at }       a conversation (a_b = the 2 uids, sorted)
 *   inbox/{to}/{from}    { name, photo, last, at }    « you have a new message from … »
 *
 * Group conversations (up to GROUP_MAX members, created from friends):
 *   groups/{gid}         { name, owner, members: { uid: true }, at }
 *   gchats/{gid}/{id}    { from, name, text, at }     (name: the sender, members are not all friends)
 *   ginbox/{to}/{gid}    { name, from, last, at }     « new message in the group … »
 *   ugroups/{uid}/{gid}  true                         the groups I am in
 * In the window, a group conversation id is 'g:' + gid; a private one is the friend's uid.
 *
 * Only friends can write to each other (Firebase rules). The recipient follows inbox/{me}
 * (live stream): a new entry = a new message → notification + the window reloads the
 * conversation if it is open. What I have read stays on this PC (store.data.chat).
 * Messages are kept KEEP_DAYS (1 week) only: older ones are deleted when a conversation is opened,
 * and every CLEAN_EVERY for all my conversations (either friend can delete them), together with
 * the old entries of my inbox.
 */
const crypto = require('crypto');

const SV_TIME = { '.sv': 'timestamp' };
const MSG_MAX = 500;          // characters per message
const PAGE = 80;              // messages loaded per conversation
const SEND_GAP = 600;         // ms between two messages
const KEEP_DAYS = 7;          // older messages are deleted (keeps the database small)
const CLEAN_EVERY = 6 * 3600000; // cleanup of all my conversations
const DAY = 86400000;
const GROUP_MAX = 10;         // members of a group, me included
const GROUP_NAME_MAX = 40;

const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const httpsOnly = (u) => (typeof u === 'string' && /^https:\/\//.test(u) && u.length <= 500 ? u : null);
/** Message text: no control characters, at most 3 blank lines in a row, trimmed. */
const cleanText = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
  .replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MSG_MAX);
/** Time-ordered id: [a-z0-9], 9 chars of time + 8 random. */
const msgId = () => Date.now().toString(36).padStart(9, '0') + Array.from(crypto.randomBytes(8), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
const chatId = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const groupId = () => 'g' + msgId();
const isGroup = (id) => typeof id === 'string' && id.startsWith('g:');
const gidOf = (id) => String(id).slice(2);
const validGid = (gid) => /^g[a-z0-9]{12,24}$/.test(gid);

class Chat {
  /**
   * @param {object} o
   * @param {import('./online').Online} o.online
   * @param {object} o.store
   * @param {(event: string, data: object) => void} o.onEvent   'message' (a new message from a friend)
   * @param {(state: object) => void} o.onChange                new state for the window
   */
  constructor(o) {
    Object.assign(this, o);
    this.inbox = {};
    this.groups = {};     // gid -> { gid, name, owner, members: [uid] }
    this.names = {};      // uid -> name, for group members who are not my friends
    this.openWith = null; // conversation shown in the window: friend uid or 'g:' + gid
    this.started = false;
    this.lastSend = 0;
  }

  get me() { return this.online.session && this.online.session.uid; }
  get local() {
    const d = this.store.data;
    if (!d.chat || typeof d.chat !== 'object') d.chat = {};
    const c = d.chat;
    c.read = c.read && typeof c.read === 'object' ? c.read : {};   // uid -> time of the last message read
    c.last = c.last && typeof c.last === 'object' ? c.last : {};   // uid -> { at, text, mine }
    return c;
  }
  friends() { return this.online.snapshot.friends || []; }
  friend(uid) { return this.friends().find((f) => f.uid === uid) || null; }

  /* ---------- lifecycle ---------- */
  start() {
    if (!this.me || this.started) return;
    this.started = true;
    this.first = true;
    this.online.stream(`inbox/${this.me}`, () => { clearTimeout(this.t); this.t = setTimeout(() => this.pollInbox().catch(() => {}), 300); });
    this.online.stream(`ginbox/${this.me}`, () => { clearTimeout(this.tg); this.tg = setTimeout(() => this.pollGroupInbox().catch(() => {}), 300); });
    this.online.stream(`ugroups/${this.me}`, () => { clearTimeout(this.tu); this.tu = setTimeout(() => this.pollGroups().catch(() => {}), 300); });
    this.pollInbox().catch(() => {});
    this.pollGroups().then(() => this.pollGroupInbox()).catch(() => {});
    this.timer = setInterval(() => { this.pollInbox().catch(() => {}); this.pollGroupInbox().catch(() => {}); }, 60000);
    // old messages: a first cleanup shortly after start-up, then every 6 h
    this.cleanT = setTimeout(() => this.cleanup().catch(() => {}), 20000);
    this.cleanTimer = setInterval(() => this.cleanup().catch(() => {}), CLEAN_EVERY);
  }
  stop() {
    this.started = false;
    clearInterval(this.timer); clearInterval(this.cleanTimer); clearTimeout(this.cleanT);
    this.inbox = {}; this.groups = {};
    this.changed();
  }

  /** New messages: inbox/{me}/{from} is rewritten by the friend at each message. */
  async pollInbox() {
    if (!this.me) return;
    const raw = (await this.online.db('GET', `inbox/${this.me}`)) || {};
    const l = this.local;
    let changed = false;
    for (const [from, v] of Object.entries(raw)) {
      if (!v || typeof v !== 'object') continue;
      const at = Number(v.at) || 0;
      const e = { from, name: clip(v.name, 40) || 'Un ami', photo: httpsOnly(v.photo), text: clip(v.last, 120), at };
      this.inbox[from] = e;
      const prev = l.last[from];
      if (!prev || at > prev.at) {
        l.last[from] = { at, text: e.text, mine: false };
        changed = true;
        // a message I have not read yet (not on the first look at start-up for old ones already seen)
        if (at > (l.read[from] || 0)) {
          if (this.openWith === from) l.read[from] = at;
          this.onEvent('message', { ...e, open: this.openWith === from, quiet: this.first && Date.now() - at > 12 * 3600000 });
        }
      }
    }
    this.first = false;
    if (changed) this.store.save();
    this.changed();
  }

  state() {
    const l = this.local;
    const list = this.friends().map((f) => {
      const last = l.last[f.uid] || null;
      return {
        uid: f.uid, name: f.name, photo: f.photo || null, state: f.state, game: f.game || null,
        last, unread: !!(last && !last.mine && last.at > (l.read[f.uid] || 0)),
      };
    });
    for (const g of Object.values(this.groups)) {
      const id = 'g:' + g.gid;
      const last = l.last[id] || null;
      list.push({
        uid: id, group: true, name: g.name || this.groupLabel(g), owner: g.owner, mine: g.owner === this.me,
        members: g.members.map((uid) => this.member(uid)),
        last, unread: !!(last && !last.mine && last.at > (l.read[id] || 0)),
      });
    }
    list.sort((a, b) => (b.last ? b.last.at : 0) - (a.last ? a.last.at : 0) || a.name.localeCompare(b.name, 'fr'));
    return { signedIn: !!this.me, me: this.me, list, unread: list.filter((x) => x.unread).length, max: MSG_MAX, groupMax: GROUP_MAX };
  }
  /** A member of a group: my friend (with status), me, or a name read from users/{uid}. */
  member(uid) {
    if (uid === this.me) { const me = this.online.getIdentity(); return { uid, name: clip(me.name || 'Moi', 40), photo: httpsOnly(me.photo), me: true }; }
    const f = this.friend(uid);
    if (f) return { uid, name: f.name, photo: f.photo || null, state: f.state, game: f.game || null, friend: true };
    return { uid, name: this.names[uid] || 'Joueur', photo: null, state: null };
  }
  /** Name of a group without one: the first members' names. */
  groupLabel(g) {
    const names = g.members.filter((u) => u !== this.me).map((u) => this.member(u).name);
    return clip(names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : ''), GROUP_NAME_MAX) || 'Groupe';
  }
  changed() { if (this.onChange) this.onChange(this.state()); }

  /** Loads the conversation with a friend (last PAGE messages) and marks it read. */
  async open(fid) {
    if (!this.me) throw new Error('Connecte-toi au mode en ligne pour discuter avec tes amis');
    if (isGroup(fid)) return this.openGroup(gidOf(fid));
    if (!this.friend(fid)) throw new Error('Tu ne peux écrire qu\'à tes amis');
    this.openWith = fid;
    const cid = chatId(this.me, fid);
    const raw = (await this.online.db('GET', `chats/${cid}`, undefined, { orderBy: '"at"', limitToLast: PAGE })) || {};
    const old = this.online.now() - KEEP_DAYS * DAY;
    const msgs = [];
    const prune = [];
    for (const [id, m] of Object.entries(raw)) {
      if (!m || typeof m !== 'object' || typeof m.text !== 'string') continue;
      const at = Number(m.at) || 0;
      if (at && at < old) { prune.push(id); continue; }
      msgs.push({ id, mine: m.from === this.me, text: clip(m.text, MSG_MAX), at });
    }
    msgs.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    for (const id of prune.slice(0, 40)) this.online.db('DELETE', `chats/${cid}/${id}`).catch(() => {});
    const l = this.local;
    const last = msgs[msgs.length - 1];
    if (last && (!l.last[fid] || last.at >= l.last[fid].at)) l.last[fid] = { at: last.at, text: clip(last.text, 120), mine: last.mine };
    if (last) l.read[fid] = Math.max(l.read[fid] || 0, last.at);
    if (l.last[fid]) l.read[fid] = Math.max(l.read[fid] || 0, l.last[fid].at);
    this.store.save();
    this.changed();
    return { friend: fid, messages: msgs };
  }
  close() { this.openWith = null; }

  async send(fid, text) {
    if (!this.me) throw new Error('Connecte-toi au mode en ligne pour discuter avec tes amis');
    if (isGroup(fid)) return this.sendGroup(gidOf(fid), text);
    const f = this.friend(fid);
    if (!f) throw new Error('Tu ne peux écrire qu\'à tes amis');
    const t = cleanText(text);
    if (!t) throw new Error('Écris un message');
    if (Date.now() - this.lastSend < SEND_GAP) throw new Error('Doucement : un message à la fois');
    this.lastSend = Date.now();
    const id = msgId();
    await this.online.db('PUT', `chats/${chatId(this.me, fid)}/${id}`, { from: this.me, to: fid, text: t, at: SV_TIME });
    const me = this.online.getIdentity();
    const box = { name: clip(me.name || 'Joueur', 40), last: t.replace(/\s+/g, ' ').slice(0, 120), at: SV_TIME };
    const photo = httpsOnly(me.photo);
    if (photo) box.photo = photo;
    await this.online.db('PUT', `inbox/${fid}/${this.me}`, box).catch(() => {});
    const at = this.online.now();
    const l = this.local;
    l.last[fid] = { at, text: t.slice(0, 120), mine: true };
    l.read[fid] = Math.max(l.read[fid] || 0, at);
    this.store.save();
    this.changed();
    return { id, mine: true, text: t, at };
  }

  /* ---------- groups ---------- */
  /** The groups I am in (ugroups/{me}) and their members; a group I was removed from is forgotten. */
  async pollGroups() {
    if (!this.me) return;
    const ids = Object.keys((await this.online.db('GET', `ugroups/${this.me}`)) || {}).filter(validGid);
    const next = {};
    await Promise.all(ids.map(async (gid) => {
      const g = await this.online.db('GET', `groups/${gid}`).catch(() => null);
      if (!g || !g.members || !g.members[this.me]) { this.online.db('DELETE', `ugroups/${this.me}/${gid}`).catch(() => {}); return; }
      next[gid] = { gid, name: clip(g.name, GROUP_NAME_MAX), owner: String(g.owner || ''), members: Object.keys(g.members).slice(0, GROUP_MAX) };
    }));
    this.groups = next;
    // names of the members who are not my friends
    const unknown = new Set();
    for (const g of Object.values(next)) for (const u of g.members) if (u !== this.me && !this.friend(u) && !this.names[u]) unknown.add(u);
    await Promise.all([...unknown].map(async (u) => {
      const n = await this.online.db('GET', `users/${u}/name`).catch(() => null);
      this.names[u] = clip(n, 40) || 'Joueur';
    }));
    this.changed();
  }

  /** New messages in my groups: ginbox/{me}/{gid} is rewritten by the sender. */
  async pollGroupInbox() {
    if (!this.me) return;
    const raw = (await this.online.db('GET', `ginbox/${this.me}`)) || {};
    const l = this.local;
    let changed = false;
    for (const [gid, v] of Object.entries(raw)) {
      if (!v || typeof v !== 'object' || !validGid(gid)) continue;
      const id = 'g:' + gid;
      const at = Number(v.at) || 0;
      const from = clip(v.from, 40) || 'Un ami';
      const text = clip(v.last, 120);
      const prev = l.last[id];
      if (!prev || at > prev.at) {
        l.last[id] = { at, text, mine: false, from };
        changed = true;
        if (!this.groups[gid]) this.pollGroups().catch(() => {}); // added to a new group
        if (at > (l.read[id] || 0)) {
          if (this.openWith === id) l.read[id] = at;
          const g = this.groups[gid];
          this.onEvent('message', { from: id, group: true, name: clip(v.name, GROUP_NAME_MAX) || (g && this.groupLabel(g)) || 'Groupe', text: `${from} : ${text}`, photo: null, at, open: this.openWith === id, quiet: this.first && Date.now() - at > 12 * 3600000 });
        }
      }
    }
    if (changed) { this.store.save(); this.changed(); }
  }

  group(gid) {
    const g = this.groups[gid];
    if (!g) throw new Error('Ce groupe n\'existe plus');
    return g;
  }

  async openGroup(gid) {
    const g = this.group(gid);
    const id = 'g:' + gid;
    this.openWith = id;
    const raw = (await this.online.db('GET', `gchats/${gid}`, undefined, { orderBy: '"at"', limitToLast: PAGE })) || {};
    const old = this.online.now() - KEEP_DAYS * DAY;
    const msgs = [];
    const prune = [];
    for (const [mid, m] of Object.entries(raw)) {
      if (!m || typeof m !== 'object' || typeof m.text !== 'string') continue;
      const at = Number(m.at) || 0;
      if (at && at < old) { prune.push(mid); continue; }
      const from = String(m.from || '');
      msgs.push({ id: mid, mine: from === this.me, from, name: from === this.me ? null : (this.friend(from) ? this.friend(from).name : clip(m.name, 40) || 'Joueur'), text: clip(m.text, MSG_MAX), at });
    }
    msgs.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    for (const mid of prune.slice(0, 40)) this.online.db('DELETE', `gchats/${gid}/${mid}`).catch(() => {});
    const l = this.local;
    const last = msgs[msgs.length - 1];
    if (last && (!l.last[id] || last.at >= l.last[id].at)) l.last[id] = { at: last.at, text: clip(last.text, 120), mine: last.mine, from: last.name || null };
    if (last) l.read[id] = Math.max(l.read[id] || 0, last.at);
    if (l.last[id]) l.read[id] = Math.max(l.read[id] || 0, l.last[id].at);
    this.store.save();
    this.changed();
    return { friend: id, group: true, members: g.members.map((u) => this.member(u)), messages: msgs };
  }

  async sendGroup(gid, text) {
    const g = this.group(gid);
    const t = cleanText(text);
    if (!t) throw new Error('Écris un message');
    if (Date.now() - this.lastSend < SEND_GAP) throw new Error('Doucement : un message à la fois');
    this.lastSend = Date.now();
    const me = this.online.getIdentity();
    const myName = clip(me.name || 'Joueur', 40);
    const mid = msgId();
    await this.online.db('PUT', `gchats/${gid}/${mid}`, { from: this.me, name: myName, text: t, at: SV_TIME });
    const box = { name: clip(g.name || this.groupLabel(g), GROUP_NAME_MAX), from: myName, last: t.replace(/\s+/g, ' ').slice(0, 120), at: SV_TIME };
    await Promise.all(g.members.filter((u) => u !== this.me).map((u) => this.online.db('PUT', `ginbox/${u}/${gid}`, box).catch(() => {})));
    const at = this.online.now();
    const id = 'g:' + gid;
    const l = this.local;
    l.last[id] = { at, text: t.slice(0, 120), mine: true };
    l.read[id] = Math.max(l.read[id] || 0, at);
    this.store.save();
    this.changed();
    return { id: mid, mine: true, from: this.me, text: t, at };
  }

  /** A new group with some of my friends (1 to GROUP_MAX - 1 of them). Returns its conversation id. */
  async createGroup(name, uids) {
    if (!this.me) throw new Error('Connecte-toi au mode en ligne pour discuter avec tes amis');
    const list = [...new Set((Array.isArray(uids) ? uids : []).map(String))].filter((u) => u !== this.me);
    if (list.length < 1) throw new Error('Choisis au moins un ami');
    if (list.length > GROUP_MAX - 1) throw new Error(`Un groupe compte ${GROUP_MAX} membres au maximum`);
    if (list.some((u) => !this.friend(u))) throw new Error('Tu ne peux ajouter que tes amis');
    const gid = groupId();
    const members = Object.fromEntries([this.me, ...list].map((u) => [u, true]));
    await this.online.db('PUT', `groups/${gid}`, { name: clip(String(name || '').trim(), GROUP_NAME_MAX), owner: this.me, members, at: SV_TIME });
    await Promise.all(Object.keys(members).map((u) => this.online.db('PUT', `ugroups/${u}/${gid}`, true).catch(() => {})));
    this.groups[gid] = { gid, name: clip(String(name || '').trim(), GROUP_NAME_MAX), owner: this.me, members: Object.keys(members) };
    this.changed();
    return 'g:' + gid;
  }

  /** Adds friends of mine to a group I am in. */
  async addToGroup(gid, uids) {
    const g = this.group(gid);
    const list = [...new Set((Array.isArray(uids) ? uids : []).map(String))].filter((u) => !g.members.includes(u));
    if (!list.length) throw new Error('Choisis au moins un ami');
    if (g.members.length + list.length > GROUP_MAX) throw new Error(`Un groupe compte ${GROUP_MAX} membres au maximum`);
    if (list.some((u) => !this.friend(u))) throw new Error('Tu ne peux ajouter que tes amis');
    for (const u of list) {
      await this.online.db('PUT', `groups/${gid}/members/${u}`, true);
      await this.online.db('PUT', `ugroups/${u}/${gid}`, true).catch(() => {});
    }
    g.members.push(...list);
    this.changed();
  }

  /** Renames a group (its creator only). */
  async renameGroup(gid, name) {
    const g = this.group(gid);
    if (g.owner !== this.me) throw new Error('Seul le créateur du groupe peut le renommer');
    const n = clip(String(name || '').trim(), GROUP_NAME_MAX);
    await this.online.db('PUT', `groups/${gid}/name`, n);
    g.name = n;
    this.changed();
  }

  /** Removes a member (the creator only). */
  async removeFromGroup(gid, uid) {
    const g = this.group(gid);
    if (g.owner !== this.me) throw new Error('Seul le créateur du groupe peut retirer quelqu\'un');
    if (uid === this.me || !g.members.includes(uid)) return;
    await this.online.db('DELETE', `groups/${gid}/members/${uid}`);
    this.online.db('DELETE', `ugroups/${uid}/${gid}`).catch(() => {});
    g.members = g.members.filter((u) => u !== uid);
    this.changed();
  }

  /** Leaves a group. Its creator hands it to another member; the last one deletes it. */
  async leaveGroup(gid) {
    const g = this.group(gid);
    const others = g.members.filter((u) => u !== this.me);
    if (!others.length) {
      await this.online.db('DELETE', `gchats/${gid}`).catch(() => {});
      await this.online.db('DELETE', `groups/${gid}`);
    } else {
      if (g.owner === this.me) await this.online.db('PUT', `groups/${gid}/owner`, others[0]);
      await this.online.db('DELETE', `groups/${gid}/members/${this.me}`);
    }
    await this.online.db('DELETE', `ugroups/${this.me}/${gid}`).catch(() => {});
    await this.online.db('DELETE', `ginbox/${this.me}/${gid}`).catch(() => {});
    delete this.groups[gid];
    const l = this.local; delete l.last['g:' + gid]; delete l.read['g:' + gid];
    if (this.openWith === 'g:' + gid) this.openWith = null;
    this.store.save();
    this.changed();
  }

  /**
   * Deletes the messages older than KEEP_DAYS in all my conversations (only the old ones are
   * downloaded: query on "at"), and the inbox entries older than that. Returns how many were deleted.
   */
  async cleanup() {
    if (!this.me) return 0;
    const cutoff = this.online.now() - KEEP_DAYS * DAY;
    let n = 0;
    for (const f of this.friends()) {
      const cid = chatId(this.me, f.uid);
      const old = (await this.online.db('GET', `chats/${cid}`, undefined, { orderBy: '"at"', endAt: cutoff, limitToFirst: 300 }).catch(() => null)) || {};
      const ids = Object.keys(old);
      if (!ids.length) continue;
      // one request per conversation (multi-location delete)
      await this.online.db('PATCH', `chats/${cid}`, Object.fromEntries(ids.map((id) => [id, null]))).catch(() => {});
      n += ids.length;
    }
    for (const gid of Object.keys(this.groups)) {
      const old = (await this.online.db('GET', `gchats/${gid}`, undefined, { orderBy: '"at"', endAt: cutoff, limitToFirst: 300 }).catch(() => null)) || {};
      const ids = Object.keys(old);
      if (!ids.length) continue;
      await this.online.db('PATCH', `gchats/${gid}`, Object.fromEntries(ids.map((id) => [id, null]))).catch(() => {});
      n += ids.length;
    }
    for (const box of ['inbox', 'ginbox']) {
      const inbox = (await this.online.db('GET', `${box}/${this.me}`).catch(() => null)) || {};
      const oldBox = Object.entries(inbox).filter(([, v]) => v && Number(v.at) < cutoff).map(([k]) => k);
      if (oldBox.length) await this.online.db('PATCH', `${box}/${this.me}`, Object.fromEntries(oldBox.map((k) => [k, null]))).catch(() => {});
    }
    // forget old local previews too
    const l = this.local;
    let changed = false;
    for (const [uid, v] of Object.entries(l.last)) if (v && v.at < cutoff) { delete l.last[uid]; changed = true; }
    if (changed) { this.store.save(); this.changed(); }
    return n;
  }

  /** Account deletion: my inboxes, the conversations with my friends, and my place in my groups. */
  deletePaths() {
    const me = this.me;
    if (!me) return [];
    return [`inbox/${me}`, `ginbox/${me}`, ...Object.keys(this.groups).map((gid) => `groups/${gid}/members/${me}`), `ugroups/${me}`,
      ...this.friends().map((f) => `chats/${chatId(me, f.uid)}`)];
  }
}

module.exports = { Chat, chatId, cleanText, MSG_MAX, KEEP_DAYS, GROUP_MAX };
