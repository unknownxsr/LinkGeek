/**
 * Online features (friends + presence) on top of Firebase:
 *  - Auth: the Google ID token from our desktop sign-in is exchanged for a
 *    Firebase session (Identity Toolkit REST API). Only the refresh token is
 *    kept, encrypted by the caller.
 *  - Data: Firebase Realtime Database through its REST API. Changes arrive in
 *    real time through REST streaming (server-sent events); a slow poll stays
 *    as a safety net.
 *
 * Database layout (see firebase/database.rules.json for who may read/write what):
 *   users/{uid}            { name, photo, code, level, levelAt, boostAt, admin }
 *   codes/{code}           uid                      friend-code lookup
 *   presence/{uid}         { state, game, since, lastSeen }      (friends only)
 *   cards/{uid}            { top5, top, ach, games, …Hours }     public profile (friends only)
 *   requests/{to}/{from}   { name, photo, at }      pending friend requests
 *   friends/{uid}/{fid}    true
 *   grants/{uid}/{id}      { xp, level, coins, ach, tier, card, cardN, holo, packs, item, itemRemove, note, by, at }   gifts from the admin
 *   config/ranks           rank table set by the admin
 */
const IDP_BASE = process.env.LINKGEEK_IDP_BASE || 'https://identitytoolkit.googleapis.com';
const TOKEN_BASE = process.env.LINKGEEK_TOKEN_BASE || 'https://securetoken.googleapis.com';

const HEARTBEAT_MS = 45 * 1000;
const POLL_MS = 15 * 1000;           // without live streams
const SLOW_POLL_MS = 90 * 1000;      // safety net while streams are live
const OFFLINE_AFTER_MS = 3 * 60 * 1000;
const STREAM_RENEW_MS = 50 * 60 * 1000; // ID tokens last 1 h
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
// Mirrors the server rule: one level at a time, at most every 10 min below level 10, then every hour
const levelWait = (lv) => (lv < 10 ? 10 : 60) * 60 * 1000;
const BOOST_MS = 10 * 60 * 1000;
const FIRST_LEVEL_MAX = 5;

const SV_TIME = { '.sv': 'timestamp' };
// Anti-spam counters kept in rate/{uid}/{kind} { w: start of the window, n: writes in it }. The Firebase rules
// refuse a message or a friend request that does not move the counter, and refuse a counter above the limit.
const RATE = {
  msg: { ms: 60 * 1000, max: 30, msg: 'Tu envoies trop de messages : attends une minute' },
  req: { ms: 60 * 60 * 1000, max: 20, msg: 'Trop de demandes d\'ami : réessaie dans une heure' },
  xh: { ms: 60 * 60 * 1000, max: 10, msg: 'Tu publies trop de viseurs : réessaie dans une heure' }, // crosshair gallery (src/xhgallery.js)
};
const LGTime = require('./lgtime');
const { cleanLink, cleanLive } = require('./twitch');
const { cleanAccounts, cleanYtLive } = require('./links');
const LIVE_POLL_MS = 60 * 1000; // Twitch lives: the server checks every 2 min, the app reads every minute

function makeCode() {
  let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})$/, '$1-$2');

/** Applies a Firebase stream event (put/patch at a path) to a plain object. */
function applyEvent(root, type, p, data) {
  const parts = String(p || '/').split('/').filter(Boolean);
  if (!parts.length) {
    if (type === 'patch') return { ...(root && typeof root === 'object' ? root : {}), ...data };
    return data;
  }
  const out = root && typeof root === 'object' ? { ...root } : {};
  let cur = out;
  for (let i = 0; i < parts.length - 1; i++) {
    cur[parts[i]] = cur[parts[i]] && typeof cur[parts[i]] === 'object' ? { ...cur[parts[i]] } : {};
    cur = cur[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (type === 'patch') cur[last] = { ...(cur[last] && typeof cur[last] === 'object' ? cur[last] : {}), ...data };
  else if (data === null) delete cur[last];
  else cur[last] = data;
  return out;
}

/** One live connection to a database path (REST streaming / server-sent events). */
class Stream {
  constructor(online, path, onEvent) {
    this.online = online; this.path = path; this.onEvent = onEvent;
    this.ctrl = null; this.closed = false; this.fails = 0; this.ok = false;
    this.open();
  }

  async open() {
    if (this.closed) return;
    this.ctrl = new AbortController();
    const opened = Date.now();
    const renew = setTimeout(() => this.ctrl.abort(), STREAM_RENEW_MS);
    try {
      const c = this.online.requireConfig();
      const url = `${c.databaseURL.replace(/\/+$/, '')}/${this.path}.json?auth=${encodeURIComponent(await this.online.token())}`;
      const r = await fetch(url, { headers: { Accept: 'text/event-stream' }, signal: this.ctrl.signal, redirect: 'follow' });
      if (!r.ok || !r.body || !/event-stream/.test(r.headers.get('content-type') || '')) throw new Error('stream ' + r.status);
      this.ok = true;
      const dec = new TextDecoder();
      let buf = '';
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = (block.match(/^event:\s*(.*)$/m) || [])[1];
          const raw = (block.match(/^data:\s*(.*)$/m) || [])[1];
          if (ev === 'put' || ev === 'patch') {
            this.fails = 0;
            try { const d = JSON.parse(raw); this.onEvent(ev, d.path, d.data); } catch { /* ignore */ }
          } else if (ev === 'auth_revoked' || ev === 'cancel') {
            this.ctrl.abort();
          }
        }
      }
    } catch { /* closed, aborted or refused */ }
    clearTimeout(renew);
    this.ok = false;
    if (this.closed) return;
    // quick reconnect after a token renewal, back off after repeated failures
    this.fails = Date.now() - opened > 60000 ? 0 : this.fails + 1;
    setTimeout(() => this.open(), Math.min(60000, 1000 * 2 ** this.fails));
  }

  close() { this.closed = true; this.ok = false; if (this.ctrl) this.ctrl.abort(); }
}

class Online {
  /**
   * @param {object} o
   * @param {() => ({apiKey, databaseURL}|null)} o.getConfig
   * @param {() => (string|null)} o.loadRefreshToken
   * @param {(t: string|null) => void} o.saveRefreshToken
   * @param {() => {state: string, game: object|null}} o.getActivity
   * @param {() => {name, photo, level, admin}} o.getIdentity
   * @param {() => object} [o.getCard]  public profile card shown to friends
   * @param {(snapshot: object) => void} o.onUpdate
   */
  constructor(o) {
    Object.assign(this, o);
    this.session = null;   // { uid, idToken, expiresAt }
    this.code = null;
    this.snapshot = { status: 'disconnected', friends: [], requests: [], code: null, error: null, live: false };
    this.timers = [];
    this.lastActivityKey = '';
    this.serverOffset = 0;
    this.users = {};       // fid -> users/{fid}
    this.presence = {};    // fid -> presence/{fid}
    this.acts = {};        // fid -> true / false: « Partager mon activité avec mes amis » (privacy/{fid}/act)
    this.cards = {};       // fid -> cards/{fid} (public profile, friends only)
    this.twitch = {};      // fid -> twitch/{fid} (verified Twitch account, written by the server only)
    this.lives = {};       // fid -> twitchLive/{fid} while live
    this.myTwitch = null;  // my own twitch/{uid}
    this.myLive = null;
    this.links = {};       // fid -> { discord, epic, youtube } (verified accounts, written by the server only)
    this.ytLives = {};     // fid -> youtubeLive/{fid} (live / new video)
    this.myLinks = {};     // my own verified accounts
    this.myYtLive = null;
    this.friendIds = [];
    this.requests = [];
    this.streams = new Map();
    this.me = {};          // my own users/{uid} node as last read
    this.lastFull = 0;
    this.lastCard = '';
    this.levelTimer = null;
  }

  get configured() { const c = this.getConfig(); return !!(c && c.apiKey && c.databaseURL); }
  get live() { const s = [...this.streams.values()]; return s.length > 0 && s.every((x) => x.ok); }
  now() { return Date.now() + this.serverOffset; }

  /* ---------- Auth ---------- */
  async signInWithGoogle(googleIdToken) {
    const c = this.requireConfig();
    const r = await fetch(`${IDP_BASE}/v1/accounts:signInWithIdp?key=${encodeURIComponent(c.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        postBody: `id_token=${encodeURIComponent(googleIdToken)}&providerId=google.com`,
        requestUri: 'http://localhost',
        returnSecureToken: true,
        returnIdpCredential: false,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.idToken) throw new Error('Firebase a refusé la connexion : ' + ((j.error && j.error.message) || r.status));
    this.setSession(j.localId, j.idToken, j.refreshToken, j.expiresIn);
    await this.start();
  }

  setSession(uid, idToken, refreshToken, expiresIn) {
    this.session = { uid, idToken, expiresAt: Date.now() + (parseInt(expiresIn, 10) || 3600) * 1000 - 60000 };
    if (refreshToken) this.saveRefreshToken(refreshToken);
  }

  async refresh() {
    const c = this.requireConfig();
    const rt = this.loadRefreshToken();
    if (!rt) throw new Error('not-signed-in');
    const r = await fetch(`${TOKEN_BASE}/v1/token?key=${encodeURIComponent(c.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: rt }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id_token) {
      if (r.status === 400) this.saveRefreshToken(null); // revoked / invalid
      throw new Error('Session expirée, reconnecte-toi avec Google');
    }
    this.setSession(j.user_id, j.id_token, j.refresh_token, j.expires_in);
  }

  async token() {
    if (!this.session || Date.now() > this.session.expiresAt) {
      // several callers at once share one refresh
      if (!this.refreshing) this.refreshing = this.refresh().finally(() => { this.refreshing = null; });
      await this.refreshing;
    }
    return this.session.idToken;
  }

  requireConfig() {
    const c = this.getConfig();
    if (!c || !c.apiKey || !c.databaseURL) throw new Error('Mode en ligne non configuré (Paramètres → Compte)');
    return c;
  }

  /* ---------- Database ---------- */
  async db(method, path, body, query) {
    const c = this.requireConfig();
    const base = c.databaseURL.replace(/\/+$/, '');
    const qs = query ? Object.entries(query).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('') : '';
    const url = `${base}/${path}.json?auth=${encodeURIComponent(await this.token())}${qs}`;
    const r = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = j && j.error ? j.error : r.status;
      const err = new Error(msg === 'Permission denied' ? 'Accès refusé par le serveur (règles Firebase ?)' : 'Erreur serveur : ' + msg);
      err.denied = msg === 'Permission denied';
      throw err;
    }
    return j;
  }

  /**
   * A write limited by an anti-spam counter (see RATE): `updates` (path -> value, from the root) and my
   * counter go in ONE multi-path update, so the rules can check them together.
   */
  async rated(kind, updates) {
    const lim = RATE[kind];
    const me = this.session.uid;
    this.rates = this.rates || {};
    const attempt = async (fresh) => {
      if (fresh || !this.rates[kind]) this.rates[kind] = (await this.db('GET', `rate/${me}/${kind}`).catch(() => null)) || { w: 0, n: 0 };
      const cur = this.rates[kind];
      const now = this.now();
      const next = Number(cur.w) > now - lim.ms ? { w: Number(cur.w), n: (Number(cur.n) || 0) + 1 } : { w: now - 1500, n: 1 };
      if (next.n > lim.max) { const e = new Error(lim.msg); e.rate = true; throw e; }
      await this.db('PATCH', '', { ...updates, [`rate/${me}/${kind}`]: next });
      this.rates[kind] = next;
    };
    try { await attempt(false); } catch (e) {
      if (!e.denied) throw e;
      await attempt(true); // my copy of the counter was stale (another PC, clock): read it again, once
    }
  }

  /* ---------- Lifecycle ---------- */
  async resume() {
    if (!this.configured || !this.loadRefreshToken()) { this.emit({ status: this.configured ? 'signed-out' : 'unconfigured' }); return; }
    try { await this.refresh(); await this.start(); } catch (e) { this.emit({ status: 'error', error: e.message }); }
  }

  async start() {
    this.stopTimers();
    this.emit({ status: 'connecting', error: null });
    await this.ensureProfile();
    await this.heartbeat(true);
    await this.poll();
    this.openOwnStreams();
    if (this.onStarted) this.onStarted(); // invites, duels, coéquipiers (src/social.js)
    this.timers.push(setInterval(() => this.heartbeat().catch(() => {}), HEARTBEAT_MS));
    this.timers.push(setInterval(() => this.refreshLives().catch(() => {}), LIVE_POLL_MS));
    this.timers.push(setInterval(() => {
      // full refresh: often without live streams, rarely with them
      if (!this.live || Date.now() - this.lastFull >= SLOW_POLL_MS) this.poll().catch(() => {});
      else this.rebuild(); // friends who stopped sending heartbeats turn offline
    }, POLL_MS));
  }

  stopTimers() {
    if (this.onStopped) this.onStopped();
    this.timers.forEach(clearInterval); this.timers = [];
    clearTimeout(this.levelTimer);
    for (const s of this.streams.values()) s.close();
    this.streams.clear();
  }

  async signOut() {
    await this.goOffline();
    this.stopTimers();
    this.session = null;
    this.saveRefreshToken(null);
    this.users = {}; this.presence = {}; this.acts = {}; this.friendIds = []; this.requests = [];
    this.twitch = {}; this.lives = {}; this.myTwitch = null; this.myLive = null; this.myTwitchKnown = false;
    this.links = {}; this.ytLives = {}; this.myLinks = {}; this.myYtLive = null; this.myLinksKnown = false;
    this.emit({ status: this.configured ? 'signed-out' : 'unconfigured', friends: [], requests: [], code: null, live: false });
  }

  /**
   * "Membre depuis" + member number. The date comes from the Firebase account
   * creation; the number is taken from a shared counter in one atomic write that
   * the rules only accept as "counter + 1", so two players never get the same one.
   * The first 100 members are the founders.
   */
  async ensureMembership(me) {
    const uid = this.session.uid;
    let joinedAt = me.joinedAt || null;
    let member = me.member || null;
    if (!joinedAt) {
      try {
        const c = this.requireConfig();
        const r = await fetch(`${IDP_BASE}/v1/accounts:lookup?key=${encodeURIComponent(c.apiKey)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: await this.token() }),
        });
        const j = await r.json().catch(() => ({}));
        const created = Number(j.users && j.users[0] && j.users[0].createdAt);
        joinedAt = Number.isFinite(created) && created > 0 ? created : Date.now();
      } catch { joinedAt = Date.now(); }
      await this.db('PATCH', `users/${uid}`, { joinedAt: Math.min(joinedAt, Date.now()) }).catch(() => {});
    }
    for (let i = 0; i < 6 && !member; i++) {
      const count = Number(await this.db('GET', 'meta/memberCount').catch(() => 0)) || 0;
      try {
        await this.db('PATCH', '', { 'meta/memberCount': count + 1, [`users/${uid}/member`]: count + 1 });
        member = count + 1;
      } catch {
        // someone joined at the same moment, or member already set: read again
        const again = await this.db('GET', `users/${uid}/member`).catch(() => null);
        if (again) member = again;
        else await new Promise((r) => setTimeout(r, 300 + Math.random() * 700));
      }
    }
    this.membership = { joinedAt, member };
    if (this.onMembership) this.onMembership(this.membership);
  }

  async goOffline() {
    if (!this.session) return;
    try {
      await Promise.race([
        this.db('PATCH', `presence/${this.session.uid}`, { state: 'offline', game: null, lastSeen: SV_TIME }),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch { /* best effort */ }
  }

  /**
   * Deletes everything about me on the server (profile, code, presence,
   * friendships on both sides, pending requests and gifts), then the Firebase
   * account itself, then signs out. Local playtime and settings stay on the PC.
   */
  async deleteAccount() {
    if (!this.session) throw new Error('Connecte-toi d\'abord avec Google');
    const me = this.session.uid;
    const keys = async (p) => Object.keys((await this.db('GET', p).catch(() => null)) || {});
    const [friends, reqs, grants] = await Promise.all([keys(`friends/${me}`), keys(`requests/${me}`), keys(`grants/${me}`)]);
    const code = this.code || (this.me && this.me.code);
    // The rules allow these deletions one entry at a time
    const paths = [`presence/${me}`, `cards/${me}`];
    for (const f of friends) paths.push(`friends/${me}/${f}`, `friends/${f}/${me}`, `requests/${f}/${me}`);
    for (const r of reqs) paths.push(`requests/${me}/${r}`);
    for (const f of (this.getSentRequests ? this.getSentRequests() : [])) if (!friends.includes(f)) paths.push(`requests/${f}/${me}`);
    for (const g of grants) paths.push(`grants/${me}/${g}`);
    if (code) paths.push(`codes/${code}`);
    for (const w of (this.getWeeklyWeeks ? this.getWeeklyWeeks() : [])) paths.push(`weekly/${w}/${me}`);
    paths.push(`avatars/${me}`, `banners/${me}`, `discord/${me}`, `discordLinks/${me}`, `twitch/${me}`, `twitchLive/${me}`, `epic/${me}`, `epicStats/${me}`, `youtube/${me}`, `youtubeLive/${me}`);
    if (this.beforeDelete) await this.beforeDelete().catch(() => {}); // my own messages in each conversation (src/chat.js)
    if (this.getExtraDeletePaths) paths.push(...this.getExtraDeletePaths()); // coéquipier, invites, duels index…
    paths.push(`users/${me}`);
    paths.push(`rate/${me}/msg`, `rate/${me}/req`); // the rules free the anti-spam counters once the profile is gone
    if (this.getLateDeletePaths) paths.push(...this.getLateDeletePaths()); // lists the rules only let go after the profile (crosshair gallery)
    let failed = 0;
    for (const p of paths) await this.db('DELETE', p).catch(() => { failed++; });
    const c = this.requireConfig();
    const idToken = await this.token();
    const r = await fetch(`${IDP_BASE}/v1/accounts:delete?key=${encodeURIComponent(c.apiKey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }),
    }).catch(() => null);
    this.stopTimers();
    this.session = null;
    this.saveRefreshToken(null);
    this.users = {}; this.presence = {}; this.acts = {}; this.friendIds = []; this.requests = [];
    this.twitch = {}; this.lives = {}; this.myTwitch = null; this.myLive = null;
    this.links = {}; this.ytLives = {}; this.myLinks = {}; this.myYtLive = null;
    this.emit({ status: this.configured ? 'signed-out' : 'unconfigured', friends: [], requests: [], code: null, live: false });
    return { authDeleted: !!(r && r.ok), failed };
  }

  /* ---------- My profile & presence ---------- */
  async ensureProfile() {
    const uid = this.session.uid;
    const me = (await this.db('GET', `users/${uid}`)) || {};
    let code = me.code;
    if (!code) {
      for (let i = 0; i < 6 && !code; i++) {
        const c = makeCode();
        if (!(await this.db('GET', `codes/${c}`))) { await this.db('PUT', `codes/${c}`, uid); code = c; }
      }
    }
    const id = this.getIdentity();
    await this.db('PATCH', `users/${uid}`, { name: id.name || 'Joueur', photo: id.photo || null, code });
    this.me = { ...me, name: id.name, code }; // keeps avatarV: the picture is re-sent only if it changed
    this.code = code;
    await this.ensureMembership(me).catch(() => {});
    await this.publishAdmin();
    await this.publishFrame().catch(() => {});
    await this.publishAvatar().catch(() => {});
    await this.publishBanner().catch(() => {});
    await this.publishLevel();
    await this.publishCard(true);
  }

  async updateIdentity() {
    if (!this.session) return;
    const id = this.getIdentity();
    await this.db('PATCH', `users/${this.session.uid}`, { name: id.name || 'Joueur', photo: id.photo || null }).catch(() => {});
    await this.publishFrame().catch(() => {});
    await this.publishAvatar().catch(() => {});
    await this.publishBanner().catch(() => {});
    await this.publishLevel().catch(() => {});
    await this.publishCard().catch(() => {});
  }

  /**
   * Friends see the level stored on the server. The rules only let it climb
   * one level at a time (every 10 min, then every hour from level 10), except
   * right after a gift from the admin, so an edited local file cannot show
   * "level 999". The local level is published as fast as the rules allow.
   */
  async publishLevel() {
    if (!this.session) return;
    clearTimeout(this.levelTimer);
    const id = this.getIdentity();
    const want = Math.max(1, Math.min(100, Math.floor(id.level || 1)));
    const me = (await this.db('GET', `users/${this.session.uid}`).catch(() => null)) || this.me || {};
    this.me = me;
    const cur = Number(me.level) || 0;
    if (want === cur) return;
    const now = this.now();
    let target = want;
    if (!id.admin && want > cur) {
      const boosted = me.boostAt && now - me.boostAt < BOOST_MS - 5000;
      if (!cur) target = Math.min(want, FIRST_LEVEL_MAX);
      else if (!boosted) {
        const wait = (me.levelAt || 0) + levelWait(cur) - now;
        if (wait > 0) { this.levelTimer = setTimeout(() => this.publishLevel().catch(() => {}), wait + 5000); return; }
        target = cur + 1;
      }
    }
    try {
      await this.db('PATCH', `users/${this.session.uid}`, { level: target, levelAt: SV_TIME });
    } catch {
      // rules from an older Linkgeek version (no levelAt yet)
      await this.db('PATCH', `users/${this.session.uid}`, { level: target }).catch(() => {});
    }
    this.me = { ...me, level: target, levelAt: now };
    if (target < want) this.levelTimer = setTimeout(() => this.publishLevel().catch(() => {}), levelWait(target) + 5000);
  }

  /** Public card (top 5, achievements, most played game, hours this week) shown on my profile to friends. */
  async publishCard(force) {
    if (!this.session || !this.getCard) return;
    let card;
    try { card = this.getCard(); } catch { return; }
    // weekHours: never more than the server rules accept (time since Monday, time since my last card)
    const w = this.getWeekly ? this.getWeekly() : null;
    let last = null;
    if (w && card.week === w.week) {
      last = await this.lastHours('card', w.week, `cards/${this.session.uid}`, 'weekHours');
      card.weekHours = LGTime.capHours(card.weekHours, w.start, last, this.now());
    }
    const key = JSON.stringify(card);
    if (!force && key === this.lastCard) return;
    const put = async (c) => {
      await this.db('PUT', `cards/${this.session.uid}`, { ...c, at: SV_TIME });
      this.lastCard = key;
      if (w && c.week === w.week) this.hoursSent.card = { week: w.week, hours: c.weekHours, at: this.now() };
    };
    try {
      await put(card);
    } catch {
      // my clock may be off: the hours I last sent are always accepted
      if (last && card.weekHours > last.hours) { try { await put({ ...card, weekHours: last.hours }); return; } catch { /* below */ } }
      // rules from an older version (no "banner", "bio", "played" or records.streak yet): publish the rest anyway
      const { banner, bestCards, bio, played, ...rest } = card;
      if (rest.records && 'streak' in rest.records) { const { streak, ...r } = rest.records; rest.records = r; }
      if (JSON.stringify(rest) === key) return;
      try { await put(rest); } catch { /* ignore */ }
    }
  }

  /**
   * Global weekly leaderboard: weekly/{monday}/{uid} = { name, photo, frame, title, level, hours, at },
   * the week running from Monday 1:00 (Paris time), see src/lgtime.js. The server rules cap "hours"
   * by the time elapsed (anti-cheat): we publish within those limits.
   * readable by every signed-in player. Skipped (and my entry removed) if I opted out.
   */
  async publishWeekly() {
    if (!this.session || !this.getWeekly) return;
    const w = this.getWeekly();
    const path = `weekly/${w.week}/${this.session.uid}`;
    if (!w.enabled) {
      if (this.lastWeekly !== 'off:' + w.week) { await this.db('DELETE', path).catch(() => {}); this.lastWeekly = 'off:' + w.week; }
      return;
    }
    const id = this.getIdentity();
    // same limits as the server rules: no more than the time since Monday 1:00, nor than the time since my last entry
    const last = await this.lastHours('weekly', w.week, path, 'hours');
    const entry = { name: String(id.name || 'Joueur').slice(0, 40), hours: LGTime.capHours(w.hours, w.start, last, this.now()), level: id.level || 1 };
    if (/^[A-Z]{2}$/.test(w.country || '')) entry.country = w.country; // country leaderboard
    if (id.photo && /^https:\/\//.test(id.photo)) entry.photo = id.photo;
    if (id.frame) entry.frame = id.frame;
    if (id.title) entry.title = id.title;
    const key = JSON.stringify([path, entry]);
    if (key === this.lastWeekly || entry.hours <= 0) return;
    const put = async (e) => {
      await this.db('PUT', path, { ...e, at: SV_TIME });
      this.lastWeekly = key;
      this.hoursSent.weekly = { week: w.week, hours: e.hours, at: this.now() };
      if (this.onWeeklyPublished) this.onWeeklyPublished(w.week);
    };
    try {
      await put(entry);
    } catch {
      // refused: rules not republished yet (no "country"), or my clock is off (the hours I last sent are always accepted)
      const tries = [];
      if (entry.country) { const { country, ...rest } = entry; tries.push(rest); }
      if (last && entry.hours > last.hours) tries.push({ ...entry, hours: last.hours });
      for (const t of tries) { try { await put(t); return; } catch { /* next */ } }
    }
  }

  /**
   * My last accepted hours for this week ({ hours, at }), to stay within the server rules.
   * Known after my first publish; after a restart, read back once from the server.
   */
  async lastHours(kind, week, path, field) {
    if (!this.hoursSent) this.hoursSent = {};
    const mine = this.hoursSent[kind];
    if (mine && mine.week === week) return mine;
    if (mine && mine.read === week) return null; // already read: nothing this week
    this.hoursSent[kind] = { read: week };
    const [h, at] = await Promise.all([this.db('GET', `${path}/${field}`).catch(() => null), this.db('GET', `${path}/at`).catch(() => null)]);
    if (typeof h !== 'number' || typeof at !== 'number' || !LGTime.entryOk({ [field]: h, at }, week, field)) return null;
    this.hoursSent[kind] = { week, hours: h, at };
    return this.hoursSent[kind];
  }

  /**
   * Top players of a week (hours played Monday → Sunday) and my own rank.
   * With a country: only the players of that country (all of them are read, then sorted here).
   */
  async weeklyTop(week, myHours, n = 10, country = null) {
    if (!this.session) return null;
    const me = this.session.uid;
    if (country) {
      const all = (await this.db('GET', `weekly/${week}`, undefined, { orderBy: '"country"', equalTo: `"${country}"` })) || {};
      const list = Object.entries(all).filter(([, e]) => e && e.hours > 0 && e.country === country && LGTime.entryOk(e, week))
        .map(([uid, e]) => this.weeklyRow(uid, e))
        .sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), 'fr'));
      const i = list.findIndex((r) => r.me);
      const myRank = i >= 0 ? i + 1 : myHours > 0 ? list.filter((r) => r.hours > myHours).length + 1 : null;
      return { rows: list.slice(0, n).concat(i >= n ? [list[i]] : []), myRank, total: list.length };
    }
    // a few more than needed: entries that break the time limits are left out
    const top = (await this.db('GET', `weekly/${week}`, undefined, { orderBy: '"hours"', limitToLast: n + 15 })) || {};
    const rows = Object.entries(top).filter(([, e]) => e && e.hours > 0 && LGTime.entryOk(e, week))
      .map(([uid, e]) => this.weeklyRow(uid, e))
      .sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), 'fr'))
      .slice(0, n);
    let myRank = rows.findIndex((r) => r.me) + 1 || null;
    if (!myRank && myHours > 0) {
      const above = (await this.db('GET', `weekly/${week}`, undefined, { orderBy: '"hours"', startAt: myHours }).catch(() => null)) || {};
      myRank = Object.entries(above).filter(([uid, e]) => uid !== me && e && e.hours > myHours && LGTime.entryOk(e, week)).length + 1;
    }
    return { rows, myRank };
  }
  /**
   * Discord account link (rank roles on the Linkgeek Discord server):
   *   discordLinks/{uid} = { code, at }   a 6-character code, valid 15 min, typed with /lier on Discord
   *   discord/{uid}      = { id, name, at } written by the bot once the code is used
   */
  async discordLinkStatus() {
    if (!this.session) return { signedIn: false };
    const uid = this.session.uid;
    const [link, pending] = await Promise.all([
      this.db('GET', `discord/${uid}`).catch(() => null),
      this.db('GET', `discordLinks/${uid}`).catch(() => null),
    ]);
    const fresh = pending && pending.code && this.now() - (Number(pending.at) || 0) < 15 * 60000;
    return {
      signedIn: true,
      linked: link && link.id ? { name: String(link.name || '').slice(0, 40), at: Number(link.at) || null } : null,
      code: !link && fresh ? pending.code : null,
      expiresAt: fresh ? Number(pending.at) + 15 * 60000 : null,
    };
  }
  async discordLinkStart() {
    if (!this.session) throw new Error('Connecte-toi au mode en ligne pour lier ton compte Discord');
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
    const code = Array.from(require('crypto').randomBytes(6), (b) => A[b % A.length]).join('');
    await this.db('PUT', `discordLinks/${this.session.uid}`, { code, at: SV_TIME });
    return this.discordLinkStatus();
  }
  async discordUnlink() {
    if (!this.session) return { signedIn: false };
    const uid = this.session.uid;
    await this.db('PATCH', '', { [`discord/${uid}`]: null, [`discordLinks/${uid}`]: null });
    return this.discordLinkStatus();
  }

  weeklyRow(uid, e) {
    const me = this.session.uid;
    const friend = (this.friendIds || []).includes(uid);
    return { me: uid === me, friend, uid: uid === me ? 'me' : uid, name: e.name, photo: (friend && this.avatarCache && this.avatarCache[uid] ? this.avatarCache[uid].data : e.photo) || null, frame: e.frame || null, title: e.title || null, level: e.level || 1, hours: e.hours, country: /^[A-Z]{2}$/.test(e.country || '') ? e.country : null };
  }

  /**
   * Custom profile picture: a small JPEG in avatars/{uid}, and its version in
   * users/{uid}/avatarV so friends download it only when it changes.
   * No custom picture: both are removed and friends see the Google picture.
   */
  async publishAvatar() {
    if (!this.session || !this.getAvatar) return;
    const uid = this.session.uid;
    const a = this.getAvatar();
    const cur = (this.me && this.me.avatarV) || null;
    if (a) {
      if (cur === a.v) return;
      await this.db('PUT', `avatars/${uid}`, { data: a.data });
      await this.db('PATCH', `users/${uid}`, { avatarV: a.v });
      this.me.avatarV = a.v;
    } else if (cur) {
      await this.db('PATCH', `users/${uid}`, { avatarV: null });
      await this.db('DELETE', `avatars/${uid}`).catch(() => {});
      this.me.avatarV = null;
    }
  }

  /**
   * Custom profile banner (a photo chosen by the player): a JPEG in banners/{uid}, and its version in
   * users/{uid}/bannerV so friends download it only when it changes. None: friends see the automatic banner.
   */
  async publishBanner() {
    if (!this.session || !this.getBanner) return;
    const uid = this.session.uid;
    const b = this.getBanner();
    const cur = (this.me && this.me.bannerV) || null;
    if (b) {
      if (cur === b.v) return;
      await this.db('PUT', `banners/${uid}`, { data: b.data });
      await this.db('PATCH', `users/${uid}`, { bannerV: b.v });
      this.me.bannerV = b.v;
    } else if (cur) {
      await this.db('PATCH', `users/${uid}`, { bannerV: null });
      await this.db('DELETE', `banners/${uid}`).catch(() => {});
      this.me.bannerV = null;
    }
  }

  /** A friend's custom banner (cached on this PC, refreshed when its version changes), or null. */
  friendBanner(fid, u) {
    const v = u && typeof u.bannerV === 'string' ? u.bannerV : null;
    if (!v) return null;
    if (!this.bannerCache) this.bannerCache = (this.loadBannerCache && this.loadBannerCache()) || {};
    const c = this.bannerCache[fid];
    if (c && c.v === v) return c.data;
    this.fetchBanner(fid, v);
    return (c && c.data) || null;
  }

  async fetchBanner(fid, v) {
    this.bannerLoading = this.bannerLoading || new Set();
    if (this.bannerLoading.has(fid)) return;
    this.bannerLoading.add(fid);
    try {
      const r = await this.db('GET', `banners/${fid}`);
      const data = r && typeof r.data === 'string' && /^data:image\/jpeg;base64,/.test(r.data) ? r.data : null;
      if (data) {
        this.bannerCache[fid] = { v, data };
        for (const k of Object.keys(this.bannerCache)) if (!this.friendIds.includes(k)) delete this.bannerCache[k];
        if (this.saveBannerCache) this.saveBannerCache(this.bannerCache);
        this.rebuild();
      }
    } catch { /* rules not republished yet: automatic banner meanwhile */ } finally { this.bannerLoading.delete(fid); }
  }

  /** A friend's custom picture (cached on this PC, refreshed when its version changes). */
  friendPhoto(fid, u) {
    const v = u && typeof u.avatarV === 'string' ? u.avatarV : null;
    if (!v) return (u && u.photo) || null;
    if (!this.avatarCache) this.avatarCache = (this.loadAvatarCache && this.loadAvatarCache()) || {};
    const c = this.avatarCache[fid];
    if (c && c.v === v) return c.data;
    this.fetchAvatar(fid, v);
    return (c && c.data) || (u && u.photo) || null; // old picture until the new one arrives
  }

  async fetchAvatar(fid, v) {
    this.avatarLoading = this.avatarLoading || new Set();
    if (this.avatarLoading.has(fid)) return;
    this.avatarLoading.add(fid);
    try {
      const r = await this.db('GET', `avatars/${fid}`);
      const data = r && typeof r.data === 'string' && /^data:image\/jpeg;base64,/.test(r.data) ? r.data : null;
      if (data) {
        this.avatarCache[fid] = { v, data };
        // keep only current friends in the cache
        for (const k of Object.keys(this.avatarCache)) if (!this.friendIds.includes(k)) delete this.avatarCache[k];
        if (this.saveAvatarCache) this.saveAvatarCache(this.avatarCache);
        this.rebuild();
      }
    } catch { /* rules not republished yet: Google picture meanwhile */ } finally { this.avatarLoading.delete(fid); }
  }

  /** Rank frame around my picture (separate write: older rules would refuse it). */
  async publishFrame() {
    if (!this.session) return;
    const id = this.getIdentity();
    const f = id.frame || null;
    const t = id.title || null; // equipped profile title key
    if (f === this.lastFrame && t === this.lastTitle) return;
    await this.db('PATCH', `users/${this.session.uid}`, { frame: f });
    this.lastFrame = f;
    await this.db('PATCH', `users/${this.session.uid}`, { title: t }).catch(() => {});
    this.lastTitle = t;
  }

  /** The admin flag is only accepted by the server for the admin's Google account (see rules). */
  async publishAdmin() {
    const id = this.getIdentity();
    await this.db('PATCH', `users/${this.session.uid}`, { admin: id.admin ? true : null }).catch(() => {});
  }

  /* ---------- Admin ---------- */
  async resolveCode(code) {
    const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 8) throw new Error('Code ami invalide (format ABCD-1234)');
    const uid = await this.db('GET', `codes/${c.slice(0, 4)}-${c.slice(4)}`);
    if (!uid) throw new Error('Aucun joueur avec ce code');
    return uid;
  }

  /** Sends XP / a level to a player. Refused by the server unless I am the admin. */
  async sendGrant(uid, g) {
    if (!this.session) throw new Error('Connecte-toi au mode en ligne pour gérer les autres joueurs');
    const body = { at: SV_TIME, by: String(this.getIdentity().name || 'Admin').slice(0, 40) };
    if (Number.isFinite(g.xp) && g.xp !== 0) body.xp = Math.max(-100000, Math.min(100000, Math.floor(g.xp)));
    if (Number.isFinite(g.level)) body.level = Math.max(1, Math.min(100, Math.floor(g.level)));
    if (g.note) body.note = String(g.note).slice(0, 120);
    if (Number.isFinite(g.coins) && g.coins !== 0) body.coins = Math.max(-1000000, Math.min(1000000, Math.trunc(g.coins)));
    if (Number.isFinite(g.linkCoins) && g.linkCoins !== 0) body.linkCoins = Math.max(-1000000, Math.min(1000000, Math.trunc(g.linkCoins)));
    if (g.ach) { body.ach = String(g.ach).slice(0, 30); body.tier = Math.max(0, Math.min(4, Math.floor(Number(g.tier) || 0))); }
    if (g.card && /^[a-z]{1,20}$/.test(String(g.card)) && Number.isFinite(g.cardN) && g.cardN !== 0) {
      body.card = String(g.card); body.cardN = Math.max(-999, Math.min(999, Math.trunc(g.cardN)));
      if (g.holo) body.holo = true;
    }
    if (Number.isFinite(g.packs) && g.packs !== 0) body.packs = Math.max(-999, Math.min(999, Math.trunc(g.packs)));
    if (g.item && /^[a-z_]{2,30}$/.test(String(g.item))) { body.item = String(g.item); if (g.itemRemove) body.itemRemove = true; }
    if (body.xp === undefined && body.level === undefined && body.coins === undefined && body.linkCoins === undefined && body.ach === undefined && body.card === undefined && body.packs === undefined && body.item === undefined) throw new Error('Indique de l\'XP, un niveau, des Geek Coins, des LinkCoins, un succès, un article, des cartes ou des boosters');
    await this.db('POST', `grants/${uid}`, body);
    if (body.xp === undefined && body.level === undefined) return;
    // lets the player show their new level right away (see publishLevel)
    const patch = { boostAt: SV_TIME };
    if (body.level !== undefined) { patch.level = body.level; patch.levelAt = SV_TIME; }
    await this.db('PATCH', `users/${uid}`, patch).catch(() => {});
  }

  async setRemoteRanks(ranks) {
    if (!this.session) return false;
    await this.db('PUT', 'config/ranks', ranks);
    return true;
  }

  /**
   * Admin dashboard: raw global data (the server only allows this read to the admin).
   * The caller turns it into totals; nothing per-player leaves the main process.
   */
  async adminSnapshot() {
    if (!this.session) throw new Error('Connecte-toi au mode en ligne pour voir le tableau de bord');
    const [users, presence, cards, friends, memberCount] = await Promise.all([
      this.db('GET', 'users'), this.db('GET', 'presence'), this.db('GET', 'cards'), this.db('GET', 'friends'),
      this.db('GET', 'meta/memberCount').catch(() => 0),
    ]);
    return { users: users || {}, presence: presence || {}, cards: cards || {}, friends: friends || {}, memberCount: Number(memberCount) || 0, now: this.now(), offlineAfter: OFFLINE_AFTER_MS };
  }

  /** Pending XP gifts for me + the global rank table. Never breaks the friends poll. */
  async pollAdminData() {
    const uid = this.session.uid;
    const [grants, ranks] = await Promise.all([
      this.db('GET', `grants/${uid}`).catch(() => null),
      this.db('GET', 'config/ranks').catch(() => undefined),
    ]);
    if (ranks !== undefined && this.onRanks) this.onRanks(ranks);
    await this.applyGrants(grants);
  }

  async applyGrants(grants) {
    if (!grants || typeof grants !== 'object' || !this.onGrant || this.applying) return;
    this.applying = true;
    try {
      for (const [gid, g] of Object.entries(grants)) {
        // Delete first so a gift is never applied twice
        try { await this.db('DELETE', `grants/${this.session.uid}/${gid}`); } catch { continue; }
        this.onGrant(g || {});
      }
    } finally { this.applying = false; }
  }

  /** Sends presence; called on a timer and whenever activity changes. */
  async heartbeat(force = false) {
    if (!this.session) return;
    const a = this.getActivity();
    const key = JSON.stringify([a.state, a.game && a.game.id]);
    const changed = key !== this.lastActivityKey;
    if (!changed && !force && this.lastBeat && Date.now() - this.lastBeat < HEARTBEAT_MS - 2000) return;
    const body = { state: a.state, game: a.game || null, lastSeen: SV_TIME };
    if (changed || force) body.since = SV_TIME;
    // older server rules don't know 'dnd' yet: fall back to 'online' rather than stop sending presence
    const res = await this.db('PATCH', `presence/${this.session.uid}`, body).catch((e) => {
      if (body.state !== 'dnd') throw e;
      return this.db('PATCH', `presence/${this.session.uid}`, { ...body, state: 'online' });
    });
    if (res && typeof res.lastSeen === 'number') this.serverOffset = res.lastSeen - Date.now();
    this.lastActivityKey = key;
    this.lastBeat = Date.now();
    if (changed) this.publishCard().catch(() => {});
    this.publishWeekly().catch(() => {});
  }

  /* ---------- Live streams ---------- */
  openOwnStreams() {
    const uid = this.session.uid;
    const later = (fn) => { clearTimeout(this['t_' + fn]); this['t_' + fn] = setTimeout(() => this[fn]().catch(() => {}), 400); };
    this.stream(`friends/${uid}`, () => later('poll'));
    this.stream(`requests/${uid}`, () => later('poll'));
    this.stream(`grants/${uid}`, () => later('pollAdminData'));
  }

  stream(path, onEvent) {
    if (this.streams.has(path)) return;
    this.streams.set(path, new Stream(this, path, onEvent));
  }

  /** One presence stream per friend: their game / online state shows up instantly. */
  syncFriendStreams() {
    if (!this.session) return;
    const want = new Set(this.friendIds.map((f) => `presence/${f}`));
    for (const [p, s] of this.streams) if (p.startsWith('presence/') && !want.has(p)) { s.close(); this.streams.delete(p); }
    for (const p of want) {
      const fid = p.slice('presence/'.length);
      this.stream(p, (type, path, data) => {
        this.presence[fid] = applyEvent(this.presence[fid], type, path, data);
        clearTimeout(this.rebuildTimer);
        this.rebuildTimer = setTimeout(() => this.rebuild(), 150);
      });
    }
  }

  /* ---------- Friends ---------- */
  async poll() {
    if (!this.session) return;
    const uid = this.session.uid;
    try {
      const [friendIds, reqs] = await Promise.all([
        this.db('GET', `friends/${uid}`),
        this.db('GET', `requests/${uid}`),
      ]);
      this.friendIds = Object.keys(friendIds || {});
      await Promise.all(this.friendIds.map(async (fid) => {
        const [u, p, c, tw, live, dc, ep, yt, ytl] = await Promise.all([
          this.db('GET', `users/${fid}`).catch(() => null),
          this.db('GET', `presence/${fid}`).catch(() => null),
          this.db('GET', `cards/${fid}`).catch(() => null),
          this.db('GET', `twitch/${fid}`).catch(() => null),
          this.db('GET', `twitchLive/${fid}`).catch(() => null),
          this.db('GET', `discord/${fid}`).catch(() => null),
          this.db('GET', `epic/${fid}`).catch(() => null),
          this.db('GET', `youtube/${fid}`).catch(() => null),
          this.db('GET', `youtubeLive/${fid}`).catch(() => null),
        ]);
        await this.readAct(fid);
        this.links[fid] = cleanAccounts({ discord: dc, epic: ep, youtube: yt });
        this.ytLives[fid] = this.links[fid].youtube ? cleanYtLive(ytl) : null;
        this.users[fid] = u;
        this.presence[fid] = p;
        this.cards[fid] = c;
        this.twitch[fid] = cleanLink(tw);
        this.lives[fid] = this.twitch[fid] ? cleanLive(live) : null;
      }));
      const [myTw, myLive, myDc, myEp, myYt, myYtl] = await Promise.all([
        this.db('GET', `twitch/${uid}`).catch(() => undefined),
        this.db('GET', `twitchLive/${uid}`).catch(() => null),
        this.db('GET', `discord/${uid}`).catch(() => undefined),
        this.db('GET', `epic/${uid}`).catch(() => undefined),
        this.db('GET', `youtube/${uid}`).catch(() => undefined),
        this.db('GET', `youtubeLive/${uid}`).catch(() => null),
      ]);
      if (myDc !== undefined && myEp !== undefined && myYt !== undefined) { this.myLinks = cleanAccounts({ discord: myDc, epic: myEp, youtube: myYt }); this.myLinksKnown = true; }
      this.myYtLive = this.myLinks.youtube ? cleanYtLive(myYtl) : null;
      if (myTw !== undefined) { this.myTwitch = cleanLink(myTw); this.myTwitchKnown = true; } // undefined = not read (network): keep what we know
      this.myLive = this.myTwitch ? cleanLive(myLive) : null;
      this.requests = Object.entries(reqs || {}).filter(([from]) => !(this.isBlocked && this.isBlocked(from))) // src/safety.js
        .map(([from, r]) => ({ uid: from, name: r.name, photo: r.photo || null, at: r.at }));
      this.lastFull = Date.now();
      this.syncFriendStreams();
      this.rebuild();
    } catch (e) {
      this.emit({ status: 'error', error: e.message });
    }
    try { await this.pollAdminData(); } catch { /* ignore */ }
  }

  /** Every minute: live status of my friends linked to Twitch, and mine. Rebuilds only if something changed. */
  async refreshLives() {
    if (!this.session) return;
    const uid = this.session.uid;
    const who = this.friendIds.filter((fid) => this.twitch[fid]);
    if (this.myTwitch) who.push(uid);
    const yw = this.friendIds.filter((fid) => this.links[fid] && this.links[fid].youtube);
    if (this.myLinks.youtube) yw.push(uid);
    if (!who.length && !yw.length) return;
    const [got, ygot] = await Promise.all([
      Promise.all(who.map((id) => this.db('GET', `twitchLive/${id}`).then(cleanLive, () => undefined))),
      Promise.all(yw.map((id) => this.db('GET', `youtubeLive/${id}`).then(cleanYtLive, () => undefined))),
    ]);
    let changed = false;
    yw.forEach((id, i) => {
      if (ygot[i] === undefined) return;
      const old = id === uid ? this.myYtLive : this.ytLives[id];
      if (JSON.stringify(old || null) === JSON.stringify(ygot[i])) return;
      changed = true;
      if (id === uid) this.myYtLive = ygot[i]; else this.ytLives[id] = ygot[i];
    });
    who.forEach((id, i) => {
      if (got[i] === undefined) return; // not read: keep the last known state
      const old = id === uid ? this.myLive : this.lives[id];
      if (JSON.stringify(old || null) === JSON.stringify(got[i])) return;
      changed = true;
      if (id === uid) this.myLive = got[i]; else this.lives[id] = got[i];
    });
    if (changed) this.rebuild();
  }

  /** Right after linking / unlinking (the server already wrote it). */
  setMyTwitch(link, live) {
    this.myTwitch = cleanLink(link);
    this.myTwitchKnown = true;
    this.myLive = this.myTwitch ? cleanLive(live) : null;
    this.rebuild();
  }

  /** Right after linking / unlinking Discord, Epic or YouTube (the server already wrote it). */
  setMyLink(provider, link) {
    const next = { ...this.myLinks };
    if (link) next[provider] = link; else delete next[provider];
    this.myLinks = cleanAccounts(next);
    this.myLinksKnown = true;
    if (!this.myLinks.youtube) this.myYtLive = null;
    this.rebuild();
  }

  /**
   * Does this friend share their activity? Read with their card. Used by « Le temps joué avec tes amis » only:
   * a failed read keeps the last answer, and without any answer the friend is not counted (src/together.js).
   */
  async readAct(fid) {
    const v = await this.db('GET', `privacy/${fid}/act`).catch(() => undefined);
    if (v !== undefined) this.acts[fid] = v !== false; // never chosen: on
  }

  /** Builds the friends list from what is cached (poll + live streams). */
  rebuild() {
    if (!this.session) return;
    const now = this.now();
    const friends = this.friendIds.map((fid) => {
      const u = this.users[fid];
      const p = this.presence[fid];
      let state = (p && p.state) || 'offline';
      if (!p || !p.lastSeen || now - p.lastSeen > OFFLINE_AFTER_MS) state = 'offline';
      return {
        uid: fid,
        name: (u && u.name) || 'Joueur',
        photo: this.friendPhoto(fid, u),
        customBanner: this.friendBanner(fid, u),
        level: (u && Number(u.level)) || 1,
        admin: !!(u && u.admin),
        card: this.cards[fid] || null,
        member: (u && Number(u.member)) || null,
        frame: (u && typeof u.frame === 'string' && u.frame) || null,
        title: (u && typeof u.title === 'string' && u.title) || null,
        joinedAt: (u && Number(u.joinedAt)) || null,
        state,
        game: state !== 'offline' && p && p.game ? p.game : null,
        since: p && p.since ? p.since - this.serverOffset : null,
        lastSeen: p && p.lastSeen ? p.lastSeen - this.serverOffset : null,
        twitch: this.twitch[fid] || null,
        twitchLive: this.lives[fid] || null,
        links: this.links[fid] || {},
        youtubeLive: this.ytLives[fid] || null,
        sharesPlay: this.acts[fid], // undefined: not known yet
      };
    });
    this.emit({ status: 'online', friends, requests: this.requests, code: this.code, error: null, live: this.live, myTwitch: this.myTwitch, myTwitchKnown: !!this.myTwitchKnown, myLive: this.myLive, myLinks: this.myLinks, myLinksKnown: !!this.myLinksKnown, myYtLive: this.myYtLive });
  }

  async addFriend(rawCode) {
    if (!this.session) throw new Error('Connecte-toi d\'abord avec Google');
    const code = normCode(rawCode);
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw new Error('Code ami invalide (format : ABCD-1234)');
    if (code === this.code) throw new Error('C\'est ton propre code 🙂');
    const fid = await this.db('GET', `codes/${code}`);
    if (!fid) throw new Error('Aucun joueur avec ce code');
    return this.sendRequestTo(fid);
  }

  /** Friend request to a known player (friend code, « Recherche un coéquipier », parrainage). */
  async sendRequestTo(fid) {
    if (!this.session) throw new Error('Connecte-toi d\'abord avec Google');
    const me = this.session.uid;
    if (!fid || fid === me) throw new Error('Joueur inconnu');
    if (await this.db('GET', `friends/${me}/${fid}`)) throw new Error('Vous êtes déjà amis');
    // They already asked me: accept straight away
    if (await this.db('GET', `requests/${me}/${fid}`)) { await this.accept(fid); return 'accepted'; }
    if (this.isBlocked && this.isBlocked(fid)) throw new Error('Tu as bloqué ce joueur : débloque-le d\'abord');
    const id = this.getIdentity();
    const body = { name: id.name || 'Joueur', at: SV_TIME };
    if (id.photo && /^https:\/\//.test(id.photo)) body.photo = id.photo;
    // « Qui peut m'envoyer une demande d'ami » (privacy/{fid}/req, enforced by the rules): all | fof | none
    const who = await this.db('GET', `privacy/${fid}/req`).catch(() => null);
    if (who === 'none') throw new Error('Ce joueur n\'accepte pas les demandes d\'ami');
    if (who === 'fof') {
      const via = await this.mutualFriend(fid);
      if (!via) throw new Error('Ce joueur n\'accepte que les demandes des amis de ses amis');
      body.via = via;
    }
    try {
      await this.rated('req', { [`requests/${fid}/${me}`]: body });
    } catch (e) {
      throw e.denied ? new Error('Ce joueur n\'accepte pas ta demande') : e;
    }
    if (this.onSentRequest) this.onSentRequest(fid); // so deleting the account can withdraw it
    return 'sent';
  }

  /** One of my friends who is also a friend of this player (the rules let me check one name, never list). */
  async mutualFriend(fid) {
    const hits = await Promise.all(this.friendIds.slice(0, 60).map((m) => this.db('GET', `friends/${m}/${fid}`).then((v) => (v ? m : null)).catch(() => null)));
    return hits.find(Boolean) || null;
  }

  async accept(fid) {
    const me = this.session.uid;
    // Single atomic multi-path update
    await this.db('PATCH', '', { [`friends/${me}/${fid}`]: true, [`friends/${fid}/${me}`]: true, [`requests/${me}/${fid}`]: null });
    await this.poll();
  }

  async decline(fid) {
    await this.db('DELETE', `requests/${this.session.uid}/${fid}`);
    await this.poll();
  }

  async remove(fid) {
    const me = this.session.uid;
    await this.db('PATCH', '', { [`friends/${me}/${fid}`]: null, [`friends/${fid}/${me}`]: null });
    await this.poll();
  }

  emit(patch) {
    this.snapshot = { ...this.snapshot, ...patch, configured: this.configured, signedIn: !!this.session };
    this.onUpdate(this.snapshot);
  }
}

module.exports = { Online, normCode, applyEvent };
