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
 * A message may also carry: re { id, name, text } (the message it answers), edited (time), del (true:
 * « Message supprimé », its text is emptied), r/{emoji}/{uid} (reactions), m/{uid} (group mentions).
 * Only its author can change a message; the creator of a group can also delete in their group.
 *   convo/{key}          live data of one conversation (key = a_b or gid), followed only while it is open:
 *                        typing/{uid} time · seen/{uid} time of the last message read (private) ·
 *                        pins/p0…p19 { id, name, text, at } · rev (bumped by an edit / delete / reaction)
 *   rate/{uid}/msg       { w, n } anti-spam counter, written together with each message (see Online.rated)
 *
 * Who can write to whom is decided by the Firebase rules (friends by default, « Qui peut m'écrire »,
 * blocked players). The recipient follows inbox/{me}
 * (live stream): a new entry = a new message → notification + the window reloads the
 * conversation if it is open. What I have read stays on this PC (store.data.chat).
 * Messages are kept KEEP_DAYS (1 week) only: older ones are deleted when a conversation is opened,
 * and every CLEAN_EVERY for all my conversations (either friend can delete them), together with
 * the old entries of my inbox.
 */
const crypto = require('crypto');
const { applyEvent } = require('./online');

const SV_TIME = { '.sv': 'timestamp' };
const MSG_MAX = 500;          // characters per message
const PAGE = 80;              // messages loaded per conversation
const SEND_GAP = 600;         // ms between two messages
const KEEP_DAYS = 7;          // older messages are deleted (keeps the database small)
const CLEAN_EVERY = 6 * 3600000; // cleanup of all my conversations
const DAY = 86400000;
const GROUP_MAX = 10;         // members of a group, me included
const GROUP_NAME_MAX = 40;
const EMOJI_MAX = 12;         // characters of a reaction (one emoji, with its modifiers)
const TYPING_GAP = 3000;      // « écrit… » is sent at most once per 3 s
const TYPING_TTL = 6000;      // and ignored after 6 s (so it disappears by itself, also when the PC goes offline)
const PIN_MAX = 20;           // pinned messages per conversation
const QUOTE_MAX = 80;         // characters of the quoted message kept in a reply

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
const validMid = (id) => /^[a-z0-9]{12,24}$/.test(String(id));
/** A reaction: one short emoji, usable as a database key. */
const cleanEmoji = (e) => { const x = String(e == null ? '' : e).trim(); return x && x.length <= EMOJI_MAX && !/[.$#\[\]\/\u0000-\u0020\u007f]/.test(x) ? x : null; };
// what the conversation list shows for a message; a shared crosshair ([[viseur:game:name:code]]) shows its name
const lastOf = (t) => { const m = /^\[\[viseur:[a-z0-9]{2,12}:([^:\[\]|\n]{1,24}):/.exec(t); return (m ? '⌖ ' + m[1] : t).replace(/\s+/g, ' ').slice(0, 120); };
const oneLine = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);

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
    this.cache = { id: null, msgs: [] }; // messages of the open conversation (to quote, pin, edit)
    this.livePath = null; // convo/{key} followed while a conversation is open
    this.live = null;
    this.lastTyping = 0;
    this.seenSent = {};
  }

  get me() { return this.online.session && this.online.session.uid; }
  get local() {
    const d = this.store.data;
    if (!d.chat || typeof d.chat !== 'object') d.chat = {};
    const c = d.chat;
    c.read = c.read && typeof c.read === 'object' ? c.read : {};   // uid -> time of the last message read
    c.last = c.last && typeof c.last === 'object' ? c.last : {};   // uid -> { at, text, mine }
    c.muted = c.muted && typeof c.muted === 'object' ? c.muted : {}; // conversation id -> true (no notification, except a mention)
    c.people = c.people && typeof c.people === 'object' ? c.people : {}; // uid -> { name, photo }: players I write to who are not my friends
    return c;
  }
  friends() { return this.online.snapshot.friends || []; }
  friend(uid) { return this.friends().find((f) => f.uid === uid) || null; }
  /** Players I blocked (src/safety.js): their messages and conversations are hidden. */
  isBlocked(uid) { return !!(this.getBlocked && this.getBlocked().has(uid)); }
  /** Database key of a conversation: the group id, or the two uids sorted. */
  convKey(id) { return isGroup(id) ? gidOf(id) : chatId(this.me, id); }
  msgPath(id, mid) { return isGroup(id) ? `gchats/${gidOf(id)}/${mid}` : `chats/${chatId(this.me, id)}/${mid}`; }
  /** A name for « qui a réagi », « écrit… »: me, a friend, a member of one of my groups. */
  nameOf(uid) {
    if (uid === this.me) return 'Toi';
    const f = this.friend(uid);
    if (f) return f.name;
    const p = this.local.people[uid];
    return this.names[uid] || (p && p.name) || (this.inbox[uid] && this.inbox[uid].name) || 'Joueur';
  }
  /** One message as the window shows it. */
  parse(id, mid, m) {
    const from = String(m.from || '');
    const del = m.del === true;
    const reacts = [];
    if (!del && m.r && typeof m.r === 'object') {
      for (const [e, who] of Object.entries(m.r)) {
        const uids = who && typeof who === 'object' ? Object.keys(who).filter((u) => !this.isBlocked(u)).sort((a, b) => Number(b === this.me) - Number(a === this.me)) : []; // « Toi » first
        if (cleanEmoji(e) && uids.length) reacts.push({ e, n: uids.length, mine: uids.includes(this.me), who: uids.slice(0, 12).map((u) => this.nameOf(u)) });
      }
    }
    const mentions = !del && m.m && typeof m.m === 'object' ? Object.keys(m.m) : [];
    const out = { id: mid, mine: from === this.me, from, text: del ? '' : clip(m.text, MSG_MAX), at: Number(m.at) || 0 };
    if (isGroup(id)) out.name = from === this.me ? null : (this.friend(from) ? this.friend(from).name : clip(m.name, 40) || 'Joueur');
    if (del) out.del = true;
    if (m.edited && !del) out.edited = true;
    if (!del && m.re && typeof m.re === 'object' && validMid(m.re.id)) out.re = { id: String(m.re.id), name: clip(m.re.name, 40), text: clip(m.re.text, QUOTE_MAX) };
    if (reacts.length) out.reacts = reacts;
    if (mentions.length) { out.mentions = mentions.map((u) => this.nameOf(u) === 'Toi' ? this.myName() : this.nameOf(u)); if (mentions.includes(this.me)) out.mentionMe = true; }
    if (!out.mine && this.isBlocked(from)) out.blocked = true;
    return out;
  }
  myName() { return clip((this.online.getIdentity() || {}).name || 'Joueur', 40); }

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
    this.unwatch();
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
      if (!v || typeof v !== 'object' || this.isBlocked(from)) continue;
      const at = Number(v.at) || 0;
      const e = { from, name: clip(v.name, 40) || 'Un ami', photo: httpsOnly(v.photo), text: clip(v.last, 120), at };
      this.inbox[from] = e;
      const prev = l.last[from];
      if (!prev || at > prev.at) {
        l.last[from] = { at, text: e.text, mine: false };
        changed = true;
        // a message I have not read yet (not on the first look at start-up for old ones already seen)
        if (at > (l.read[from] || 0)) {
          if (this.openWith === from) { l.read[from] = at; this.markSeen(from, at); }
          this.onEvent('message', { ...e, open: this.openWith === from, quiet: !!l.muted[from] || (this.first && Date.now() - at > 12 * 3600000) });
        }
      }
    }
    this.first = false;
    if (changed) this.store.save();
    this.changed();
  }

  state() {
    const l = this.local;
    const row = (uid, o) => {
      const last = l.last[uid] || null;
      return { uid, ...o, last, muted: !!l.muted[uid], unread: !!(last && !last.mine && last.at > (l.read[uid] || 0)) };
    };
    const list = this.friends().filter((f) => !this.isBlocked(f.uid)).map((f) => row(f.uid, { name: f.name, photo: f.photo || null, state: f.state, game: f.game || null }));
    // players who are not my friends: they wrote to me (« tout le monde peut m'écrire »), or I wrote to them
    const known = new Set(list.map((x) => x.uid));
    for (const uid of new Set([...Object.keys(this.inbox), ...Object.keys(l.people)])) {
      if (known.has(uid) || uid === this.me || this.isBlocked(uid) || !(l.last[uid] || this.inbox[uid])) continue;
      const p = l.people[uid] || this.inbox[uid] || {};
      list.push(row(uid, { name: clip(p.name, 40) || 'Joueur', photo: httpsOnly(p.photo), state: null, stranger: true }));
    }
    for (const g of Object.values(this.groups)) {
      list.push(row('g:' + g.gid, { group: true, name: g.name || this.groupLabel(g), owner: g.owner, mine: g.owner === this.me, members: g.members.map((uid) => this.member(uid)) }));
    }
    list.sort((a, b) => (b.last ? b.last.at : 0) - (a.last ? a.last.at : 0) || a.name.localeCompare(b.name, 'fr'));
    return { signedIn: !!this.me, me: this.me, list, unread: list.filter((x) => x.unread && !x.muted).length, max: MSG_MAX, groupMax: GROUP_MAX, pinMax: PIN_MAX };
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

  /** May I open a private conversation with this player? A friend, or someone I already talk to. */
  canTalk(uid) { return !!this.friend(uid) || !!this.local.people[uid] || !!this.inbox[uid]; }
  /** Starts a conversation with a player who is not my friend (a member of one of my groups…). The rules decide if I may write. */
  meet(uid, name, photo) {
    if (!uid || uid === this.me || this.friend(uid)) return;
    this.local.people[uid] = { name: clip(name, 40) || this.names[uid] || 'Joueur', photo: httpsOnly(photo) };
    this.store.save();
    this.changed();
  }

  /** Loads the conversation with a friend (last PAGE messages) and marks it read. */
  async open(fid) {
    if (!this.me) throw new Error('Connecte-toi au mode en ligne pour discuter avec tes amis');
    if (isGroup(fid)) return this.openGroup(gidOf(fid));
    if (this.isBlocked(fid)) throw new Error('Tu as bloqué ce joueur');
    if (!this.canTalk(fid)) throw new Error('Tu ne peux écrire qu\'à tes amis');
    this.openWith = fid;
    this.watch(fid);
    const cid = chatId(this.me, fid);
    const raw = (await this.online.db('GET', `chats/${cid}`, undefined, { orderBy: '"at"', limitToLast: PAGE })) || {};
    const old = this.online.now() - KEEP_DAYS * DAY;
    const msgs = [];
    const prune = [];
    for (const [id, m] of Object.entries(raw)) {
      if (!m || typeof m !== 'object' || typeof m.text !== 'string') continue;
      const at = Number(m.at) || 0;
      if (at && at < old) { prune.push(id); continue; }
      msgs.push(this.parse(fid, id, m));
    }
    msgs.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    for (const id of prune.slice(0, 40)) this.online.db('DELETE', `chats/${cid}/${id}`).catch(() => {});
    this.opened(fid, msgs);
    const lastTheirs = [...msgs].reverse().find((m) => !m.mine);
    if (lastTheirs) this.markSeen(fid, lastTheirs.at);
    return { friend: fid, messages: msgs, live: this.liveState() };
  }
  /** After loading a conversation: keeps its messages, updates the preview and marks it read. */
  opened(id, msgs) {
    this.cache = { id, msgs };
    const l = this.local;
    const last = msgs[msgs.length - 1];
    if (last && (!l.last[id] || last.at >= l.last[id].at)) l.last[id] = { at: last.at, text: last.del ? 'Message supprimé' : clip(last.text, 120), mine: last.mine, ...(isGroup(id) ? { from: last.name || null } : {}) };
    if (last) l.read[id] = Math.max(l.read[id] || 0, last.at);
    if (l.last[id]) l.read[id] = Math.max(l.read[id] || 0, l.last[id].at);
    this.store.save();
    this.changed();
  }
  close() { this.openWith = null; this.cache = { id: null, msgs: [] }; this.unwatch(); }

  /* ---------- live data of the open conversation: « écrit… », « vu », épinglés ---------- */
  watch(id) {
    const path = `convo/${this.convKey(id)}`;
    if (this.livePath === path) return;
    this.unwatch();
    this.livePath = path; this.liveId = id; this.live = null; this.rev = undefined;
    this.online.stream(path, (type, p, data) => {
      if (this.livePath !== path) return;
      this.live = applyEvent(this.live, type, p, data);
      clearTimeout(this.liveT);
      this.liveT = setTimeout(() => this.liveChanged(), 120);
    });
  }
  unwatch() {
    if (!this.livePath) return;
    if (Date.now() - this.lastTyping < TYPING_TTL && this.me) this.online.db('DELETE', `${this.livePath}/typing/${this.me}`).catch(() => {});
    const s = this.online.streams.get(this.livePath);
    if (s) { s.close(); this.online.streams.delete(this.livePath); }
    clearTimeout(this.liveT);
    this.livePath = null; this.liveId = null; this.live = null; this.lastTyping = 0;
  }
  liveState() {
    const v = this.live && typeof this.live === 'object' ? this.live : {};
    const id = this.liveId;
    const now = this.online.now();
    const typing = Object.entries(v.typing && typeof v.typing === 'object' ? v.typing : {})
      .filter(([u, at]) => u !== this.me && !this.isBlocked(u) && now - Number(at) < TYPING_TTL)
      .map(([u, at]) => ({ uid: u, name: this.nameOf(u), until: Date.now() + TYPING_TTL - (now - Number(at)) }));
    const pins = Object.entries(v.pins && typeof v.pins === 'object' ? v.pins : {})
      .filter(([k, x]) => /^p(1?[0-9])$/.test(k) && x && validMid(x.id))
      .map(([k, x]) => ({ slot: k, id: String(x.id), name: clip(x.name, 40), text: clip(x.text, 160), at: Number(x.at) || 0 }))
      .sort((a, b) => b.at - a.at);
    const seen = id && !isGroup(id) && v.seen && typeof v.seen === 'object' ? Number(v.seen[id]) || 0 : 0;
    const g = id && isGroup(id) ? this.groups[gidOf(id)] : null;
    return { conv: id, typing, seen, pins, canPin: g ? g.owner === this.me : !!id };
  }
  liveChanged() {
    if (!this.liveId) return;
    const rev = this.live && this.live.rev;
    const reload = this.rev !== undefined && rev !== this.rev && Date.now() - (this.myRev || 0) > 1500;
    this.rev = rev === undefined ? null : rev;
    if (this.onLive) this.onLive(this.liveState());
    if (reload) this.onEvent('rev', { from: this.liveId });
  }
  /** Tells the others that a message changed (edit, delete, reaction): they reload the conversation. */
  bump(id) {
    this.myRev = Date.now();
    return this.online.db('PUT', `convo/${this.convKey(id)}/rev`, SV_TIME).catch(() => {});
  }
  /** « X est en train d'écrire… »: one small write per TYPING_GAP at most, never one per key. */
  typing(id) {
    if (!this.me || this.openWith !== id || Date.now() - this.lastTyping < TYPING_GAP) return;
    this.lastTyping = Date.now();
    this.online.db('PUT', `convo/${this.convKey(id)}/typing/${this.me}`, SV_TIME).catch(() => {});
  }
  /** « Vu »: the time of the last message of my friend that I have read (private conversations only). */
  markSeen(fid, at) {
    if (!this.me || isGroup(fid) || !at) return;
    const key = this.convKey(fid);
    if (at <= (this.seenSent[key] || 0)) return;
    this.seenSent[key] = at;
    this.online.db('PUT', `convo/${key}/seen/${this.me}`, Math.min(at, this.online.now() - 1)).catch(() => {});
  }
  /** A message of the open conversation (to quote, pin, edit). */
  cached(id, mid) {
    const m = this.cache.id === id ? this.cache.msgs.find((x) => x.id === mid) : null;
    if (!m) throw new Error('Ce message n\'est plus là');
    return m;
  }
  quote(id, mid) {
    if (!mid) return null;
    const m = this.cached(id, mid);
    if (m.del) return null;
    return { id: m.id, name: m.mine ? this.myName() : (m.name || this.nameOf(m.from)), text: oneLine(m.text, QUOTE_MAX) || '…' };
  }

  /** Adds or removes my reaction under a message. */
  async react(id, mid, emoji, on) {
    const e = cleanEmoji(emoji);
    if (!this.me || !e || !validMid(mid)) throw new Error('Réaction impossible');
    const path = `${this.msgPath(id, mid)}/r/${encodeURIComponent(e)}/${this.me}`;
    if (on) await this.online.db('PUT', path, true); else await this.online.db('DELETE', path);
    this.bump(id);
  }
  /** Changes the text of one of MY messages (« modifié »). */
  async edit(id, mid, text) {
    const m = this.cached(id, mid);
    if (!m.mine || m.del) throw new Error('Tu ne peux modifier que tes messages');
    const t = cleanText(text);
    if (!t) throw new Error('Écris un message');
    if (t === m.text) return;
    const patch = { text: t, edited: SV_TIME };
    if (isGroup(id)) patch.m = this.mentionsIn(this.group(gidOf(id)), t);
    await this.online.db('PATCH', this.msgPath(id, mid), patch);
    this.bump(id);
  }
  /** « Message supprimé »: the text and the reactions are erased. My own messages, or any message of a group I created. */
  async remove(id, mid) {
    const m = this.cached(id, mid);
    const owner = isGroup(id) && this.group(gidOf(id)).owner === this.me;
    if (!m.mine && !owner) throw new Error('Tu ne peux supprimer que tes messages');
    await this.online.db('PATCH', this.msgPath(id, mid), { text: '', del: true, re: null, r: null, m: null, edited: null });
    const pin = this.liveState().pins.find((x) => x.id === mid);
    if (pin) this.online.db('DELETE', `convo/${this.convKey(id)}/pins/${pin.slot}`).catch(() => {});
    this.bump(id);
  }
  /** Pins / unpins a message: both players in a private conversation, the creator only in a group. */
  async pin(id, mid, on) {
    const st = this.liveState();
    if (st.conv !== id) throw new Error('Ouvre d\'abord la conversation');
    if (!st.canPin) throw new Error('Seul le créateur du groupe peut épingler');
    const cur = st.pins.find((x) => x.id === mid);
    const base = `convo/${this.convKey(id)}/pins`;
    if (!on) { if (cur) await this.online.db('DELETE', `${base}/${cur.slot}`); return; }
    if (cur) return;
    if (st.pins.length >= PIN_MAX) throw new Error(`${PIN_MAX} messages épinglés au maximum : retires-en un d'abord`);
    const m = this.cached(id, mid);
    if (m.del) throw new Error('Ce message a été supprimé');
    const used = new Set(st.pins.map((x) => x.slot));
    const slot = Array.from({ length: PIN_MAX }, (_x, i) => 'p' + i).find((k) => !used.has(k));
    await this.online.db('PUT', `${base}/${slot}`, { id: mid, name: m.mine ? this.myName() : (m.name || this.nameOf(m.from)), text: oneLine(m.text, 160) || '…', at: m.at || this.online.now() - 1 });
  }
  /** Silences a conversation on this PC (a mention still notifies). */
  mute(id, on) {
    const l = this.local;
    if (on) l.muted[id] = true; else delete l.muted[id];
    this.store.save();
    this.changed();
  }

  async send(fid, text, o = {}) {
    if (!this.me) throw new Error('Connecte-toi au mode en ligne pour discuter avec tes amis');
    if (isGroup(fid)) return this.sendGroup(gidOf(fid), text, o);
    if (this.isBlocked(fid)) throw new Error('Tu as bloqué ce joueur');
    if (!this.canTalk(fid)) throw new Error('Tu ne peux écrire qu\'à tes amis');
    const t = cleanText(text);
    if (!t) throw new Error('Écris un message');
    if (Date.now() - this.lastSend < SEND_GAP) throw new Error('Doucement : un message à la fois');
    this.lastSend = Date.now();
    const id = msgId();
    const msg = { from: this.me, to: fid, text: t, at: SV_TIME };
    const re = this.quote(fid, o.re);
    if (re) msg.re = re;
    try {
      await this.online.rated('msg', { [`chats/${chatId(this.me, fid)}/${id}`]: msg });
    } catch (e) {
      if (e.rate || this.friend(fid)) throw e;
      throw new Error('Ce joueur n\'accepte pas les messages');
    }
    this.lastTyping = 0;
    const me = this.online.getIdentity();
    const box = { name: clip(me.name || 'Joueur', 40), last: lastOf(t), at: SV_TIME };
    const photo = httpsOnly(me.photo);
    if (photo) box.photo = photo;
    await this.online.db('PUT', `inbox/${fid}/${this.me}`, box).catch(() => {});
    const at = this.online.now();
    const l = this.local;
    l.last[fid] = { at, text: lastOf(t), mine: true };
    l.read[fid] = Math.max(l.read[fid] || 0, at);
    this.store.save();
    this.changed();
    const out = { id, mine: true, from: this.me, text: t, at };
    if (re) out.re = re;
    if (this.cache.id === fid) this.cache.msgs.push(out);
    return out;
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
          const mention = v.mention === true;
          const old = this.first && Date.now() - at > 12 * 3600000;
          this.onEvent('message', { from: id, group: true, mention, name: clip(v.name, GROUP_NAME_MAX) || (g && this.groupLabel(g)) || 'Groupe', text: `${from} : ${text}`, photo: null, at, open: this.openWith === id, quiet: old || (!!l.muted[id] && !mention) });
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
    this.watch(id);
    const raw = (await this.online.db('GET', `gchats/${gid}`, undefined, { orderBy: '"at"', limitToLast: PAGE })) || {};
    const old = this.online.now() - KEEP_DAYS * DAY;
    const msgs = [];
    const prune = [];
    for (const [mid, m] of Object.entries(raw)) {
      if (!m || typeof m !== 'object' || typeof m.text !== 'string') continue;
      const at = Number(m.at) || 0;
      if (at && at < old) { prune.push(mid); continue; }
      msgs.push(this.parse(id, mid, m));
    }
    msgs.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    for (const mid of prune.slice(0, 40)) this.online.db('DELETE', `gchats/${gid}/${mid}`).catch(() => {});
    this.opened(id, msgs);
    return { friend: id, group: true, members: g.members.map((u) => this.member(u)), messages: msgs, live: this.liveState() };
  }

  /** The members named with « @Nom » in a group message: { uid: true } (longest names first), or null. */
  mentionsIn(g, text) {
    const low = text.toLowerCase();
    const out = {};
    const people = g.members.filter((u) => u !== this.me).map((u) => ({ u, n: this.member(u).name })).filter((x) => x.n).sort((a, b) => b.n.length - a.n.length);
    for (const { u, n } of people) if (low.includes('@' + n.toLowerCase())) out[u] = true;
    return Object.keys(out).length ? out : null;
  }

  async sendGroup(gid, text, o = {}) {
    const g = this.group(gid);
    const id = 'g:' + gid;
    const t = cleanText(text);
    if (!t) throw new Error('Écris un message');
    if (Date.now() - this.lastSend < SEND_GAP) throw new Error('Doucement : un message à la fois');
    this.lastSend = Date.now();
    const myName = this.myName();
    const mid = msgId();
    const msg = { from: this.me, name: myName, text: t, at: SV_TIME };
    const re = this.quote(id, o.re);
    if (re) msg.re = re;
    const m = this.mentionsIn(g, t);
    if (m) msg.m = m;
    await this.online.rated('msg', { [`gchats/${gid}/${mid}`]: msg });
    this.lastTyping = 0;
    const box = { name: clip(g.name || this.groupLabel(g), GROUP_NAME_MAX), from: myName, last: lastOf(t), at: SV_TIME };
    await Promise.all(g.members.filter((u) => u !== this.me).map((u) => this.online.db('PUT', `ginbox/${u}/${gid}`, m && m[u] ? { ...box, mention: true } : box).catch(() => {})));
    const at = this.online.now();
    const l = this.local;
    l.last[id] = { at, text: lastOf(t), mine: true };
    l.read[id] = Math.max(l.read[id] || 0, at);
    this.store.save();
    this.changed();
    const out = { id: mid, mine: true, from: this.me, text: t, at };
    if (re) out.re = re;
    if (m) out.mentions = Object.keys(m).map((u) => this.nameOf(u));
    if (this.cache.id === id) this.cache.msgs.push(out);
    return out;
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
      await this.online.db('DELETE', `convo/${gid}`).catch(() => {});
      await this.online.db('DELETE', `groups/${gid}`);
    } else {
      if (g.owner === this.me) await this.online.db('PUT', `groups/${gid}/owner`, others[0]);
      await this.online.db('DELETE', `groups/${gid}/members/${this.me}`);
    }
    await this.online.db('DELETE', `ugroups/${this.me}/${gid}`).catch(() => {});
    await this.online.db('DELETE', `ginbox/${this.me}/${gid}`).catch(() => {});
    delete this.groups[gid];
    const l = this.local; delete l.last['g:' + gid]; delete l.read['g:' + gid]; delete l.muted['g:' + gid];
    if (this.openWith === 'g:' + gid) this.close();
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

  /**
   * Account deletion, step 1: MY messages in the conversations with my friends (the rules no longer let
   * anyone erase a whole conversation; my friends' own messages leave after KEEP_DAYS as usual).
   */
  async deleteMine() {
    if (!this.me) return;
    const people = new Set([...this.friends().map((f) => f.uid), ...Object.keys(this.local.people), ...Object.keys(this.inbox)]);
    for (const uid of people) {
      const cid = chatId(this.me, uid);
      const all = (await this.online.db('GET', `chats/${cid}`).catch(() => null)) || {};
      const mine = Object.entries(all).filter(([, m]) => m && m.from === this.me).map(([k]) => k);
      if (mine.length) await this.online.db('PATCH', `chats/${cid}`, Object.fromEntries(mine.map((k) => [k, null]))).catch(() => {});
      await this.online.db('DELETE', `convo/${cid}/typing/${this.me}`).catch(() => {});
      await this.online.db('DELETE', `convo/${cid}/seen/${this.me}`).catch(() => {});
    }
    for (const gid of Object.keys(this.groups)) {
      const all = (await this.online.db('GET', `gchats/${gid}`).catch(() => null)) || {};
      const mine = Object.entries(all).filter(([, m]) => m && m.from === this.me).map(([k]) => k);
      if (mine.length) await this.online.db('PATCH', `gchats/${gid}`, Object.fromEntries(mine.map((k) => [k, null]))).catch(() => {});
    }
  }
  /** Account deletion, step 2: my inboxes and my place in my groups. */
  deletePaths() {
    const me = this.me;
    if (!me) return [];
    return [`inbox/${me}`, `ginbox/${me}`, ...Object.keys(this.groups).map((gid) => `groups/${gid}/members/${me}`), `ugroups/${me}`];
  }
}

module.exports = { Chat, chatId, cleanText, cleanEmoji, MSG_MAX, KEEP_DAYS, GROUP_MAX, PIN_MAX, TYPING_GAP, TYPING_TTL };
