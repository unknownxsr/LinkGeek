/**
 * Linkgeek: server relay for the stats Tracker.
 *
 * The launcher is public, so the fortnite-api.com key must never ship with it.
 * The app calls this function with the player's Firebase ID token; the function
 * checks the token, calls fortnite-api.com with the secret key, and returns a
 * compact copy of the stats.
 *
 * Deploy (from the firebase/ folder):  firebase deploy --only functions
 * Secret (once):                       firebase functions:secrets:set FORTNITE_API_KEY
 *
 * Ranked mode (ranked.js): fortniteRanked, ranks and season figures from api-fortnite.com (another service).
 * Secret (once): firebase functions:secrets:set API_FORTNITE_COM_KEY
 *
 * Twitch (twitch.js): twitchLinkStart, twitchLinkPoll, twitchUnlink (verified account link, Device Code Flow)
 * and twitchLiveCheck (every 2 minutes, who is live). Secret: TWITCH_CLIENT_SECRET.
 *
 * Discord / Epic Games / YouTube (links.js): linkProviders, linkStart, linkReturn, linkPoll, linkUnlink (verified
 * account links, OAuth « authorization code » with the return on linkReturn), epicStats (Fortnite summary of a
 * linked Epic account) and the YouTube part of twitchLiveCheck. A link is deployed only when its client ID is set
 * in links-config.js. Secrets: DISCORD_CLIENT_SECRET, DISCORD_BOT_TOKEN, EPIC_CLIENT_SECRET, YOUTUBE_CLIENT_SECRET,
 * YOUTUBE_API_KEY (see firebase/DEPLOYER-LIAISONS.md).
 *
 * Community figures (community.js): communityStats, once a day, no secret (see firebase/DEPLOYER-COMMUNAUTE.md).
 */
const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const twitch = require('./twitch');
const links = require('./links');
const community = require('./community');
const ranked = require('./ranked');
const LINKS_CFG = require('./links-config');

const FORTNITE_API_KEY = defineSecret('FORTNITE_API_KEY');
const API_FORTNITE_COM_KEY = defineSecret('API_FORTNITE_COM_KEY');
const TWITCH_CLIENT_SECRET = defineSecret('TWITCH_CLIENT_SECRET');
const API = 'https://fortnite-api.com/v2/stats/br/v2';

const CACHE_MS = 5 * 60 * 1000;          // same search within 5 min: no new call to fortnite-api.com
const RATE_MAX = 20;                     // searches per player…
const RATE_WINDOW_MS = 60 * 1000;        // …per minute
const ACCOUNT_TYPES = ['epic', 'psn', 'xbl'];
const TIME_WINDOWS = ['season', 'lifetime'];
const INPUTS = ['all', 'keyboardMouse', 'gamepad', 'touch'];
const MODES = ['overall', 'solo', 'duo', 'squad', 'ltm'];
const FIELDS = ['score', 'scorePerMatch', 'wins', 'top3', 'top5', 'top6', 'top10', 'top12', 'top25', 'kills', 'killsPerMatch',
  'deaths', 'kd', 'matches', 'winRate', 'minutesPlayed', 'playersOutlived', 'lastModified'];

let appReady = false;
const cache = new Map(); // key -> { at, body }
const hits = new Map();  // uid -> [timestamps]

/** Keeps only the numbers the launcher shows (smaller answer, nothing unexpected passed on). */
function compact(data) {
  const pickMode = (m) => {
    if (!m || typeof m !== 'object') return null;
    const out = {};
    for (const f of FIELDS) if (m[f] != null) out[f] = f === 'lastModified' ? String(m[f]) : Number(m[f]) || 0;
    return out.matches ? out : null;
  };
  const stats = {};
  for (const input of INPUTS) {
    const s = data && data.stats && data.stats[input];
    if (!s) continue;
    const modes = {};
    for (const m of MODES) { const v = pickMode(s[m]); if (v) modes[m] = v; }
    if (Object.keys(modes).length) stats[input] = modes;
  }
  const bp = data && data.battlePass;
  return {
    account: { id: String((data && data.account && data.account.id) || ''), name: String((data && data.account && data.account.name) || '') },
    battlePass: bp ? { level: Number(bp.level) || 0, progress: Number(bp.progress) || 0 } : null,
    stats,
  };
}

/** Returns an error code, or null when the request is valid. */
function checkParams(q) {
  const timeWindow = TIME_WINDOWS.includes(q.timeWindow) ? q.timeWindow : 'lifetime';
  const accountId = String(q.accountId || '').trim().toLowerCase();
  if (accountId) { // « Mes stats »: the verified Epic account, found by its id (no name ambiguity)
    if (!/^[a-f0-9]{32}$/.test(accountId)) return { error: 'invalid_name' };
    return { accountId, accountType: 'epic', timeWindow, name: '' };
  }
  const name = String(q.name || '').trim();
  if (!name || name.length > 64) return { error: 'invalid_name' };
  const accountType = ACCOUNT_TYPES.includes(q.accountType) ? q.accountType : 'epic';
  return { name, accountType, timeWindow };
}

/** fortnite-api.com address: by account id (/v2/stats/br/v2/{id}) or by name. */
function statsUrl(p) {
  return p.accountId
    ? `${API}/${p.accountId}?${new URLSearchParams({ timeWindow: p.timeWindow })}`
    : `${API}?${new URLSearchParams({ name: p.name, accountType: p.accountType, timeWindow: p.timeWindow })}`;
}

function rateLimited(uid, now = Date.now(), max = RATE_MAX) {
  const list = (hits.get(uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= max) { hits.set(uid, list); return true; }
  list.push(now);
  hits.set(uid, list);
  if (hits.size > 5000) hits.clear(); // keeps memory small on a long-lived instance
  return false;
}

/** fortnite-api.com status → error code the launcher understands. */
function upstreamError(status) {
  if (status === 403) return { code: 403, error: 'private' };
  if (status === 404) return { code: 404, error: 'not_found' };
  if (status === 400) return { code: 400, error: 'invalid_name' };
  if (status === 429) return { code: 429, error: 'busy' };
  return { code: 502, error: 'upstream' };
}

exports.fortniteStats = onRequest(
  { region: 'europe-west1', secrets: [FORTNITE_API_KEY], maxInstances: 3, memory: '256MiB', timeoutSeconds: 20 },
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET') return res.status(405).json({ error: 'method' });

    // 1. Only signed-in Linkgeek players may use the relay
    const m = String(req.get('Authorization') || '').match(/^Bearer (.+)$/);
    if (!m) return res.status(401).json({ error: 'auth' });
    let uid;
    try {
      if (!appReady) { initializeApp(); appReady = true; }
      uid = (await getAuth().verifyIdToken(m[1])).uid;
    } catch {
      return res.status(401).json({ error: 'auth' });
    }
    if (rateLimited(uid)) return res.status(429).json({ error: 'too_many' });

    // 2. Parameters
    const p = checkParams(req.query || {});
    if (p.error) return res.status(400).json(p);
    const key = p.accountId ? `id:${p.accountId}|${p.timeWindow}` : `${p.name.toLowerCase()}|${p.accountType}|${p.timeWindow}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return res.json({ ...hit.body, cachedAt: hit.at });

    // 3. fortnite-api.com, with the secret key
    const url = statsUrl(p);
    const apiKey = String(FORTNITE_API_KEY.value() || '').trim(); // a pasted key can carry spaces or a line break
    if (!apiKey) { console.error('FORTNITE_API_KEY is empty: run firebase functions:secrets:set FORTNITE_API_KEY'); return res.status(502).json({ error: 'upstream' }); }
    let r;
    try {
      r = await fetch(url, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(12000) });
    } catch (err) {
      console.warn('fortnite-api.com unreachable:', err && err.message);
      return res.status(502).json({ error: 'upstream' });
    }
    if (!r.ok) {
      if (![403, 404].includes(r.status)) {
        const txt = await r.text().catch(() => '');
        console.warn(`fortnite-api.com answered ${r.status}:`, txt.slice(0, 300)); // 401 = key refused
      }
      const e = upstreamError(r.status);
      return res.status(e.code).json({ error: e.error });
    }
    const j = await r.json().catch(() => null);
    if (!j || !j.data) return res.status(502).json({ error: 'upstream' });
    const body = { ok: true, timeWindow: p.timeWindow, accountType: p.accountType, data: compact(j.data) };
    const at = Date.now();
    cache.set(key, { at, body });
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    return res.json({ ...body, cachedAt: at });
  },
);

/* ---------------- Twitch ---------------- */
function ready() { if (!appReady) { initializeApp(); appReady = true; } }

/** uid of a player signed in WITH GOOGLE (the Twitch link needs a real Linkgeek account), or null. */
async function googleUid(req) {
  const m = String(req.get('Authorization') || '').match(/^Bearer (.+)$/);
  if (!m) return null;
  try {
    ready();
    const t = await getAuth().verifyIdToken(m[1]);
    return t.firebase && t.firebase.sign_in_provider === 'google.com' ? t.uid : null;
  } catch { return null; }
}

/** The Admin database seen through the 3 calls twitch.js needs. */
function adminDb() {
  ready();
  const d = getDatabase();
  return {
    get: async (p) => (await d.ref(p).get()).val(),
    update: (o) => d.ref().update(o),
    transaction: async (p, fn) => { const r = await d.ref(p).transaction(fn); return { committed: r.committed, value: r.snapshot.val() }; },
    findBy: async (p, child, value) => (await d.ref(p).orderByChild(child).equalTo(value).get()).val(),
  };
}

/* ---------------- Fortnite ranked mode (ranked.js) ---------------- */
const RANKED_RATE = 10; // searches per player and per minute
let rk = null;
const rankedApi = () => rk || (rk = ranked.makeRanked({ fetch, key: () => API_FORTNITE_COM_KEY.value() }));

/** Same frame as fortniteStats. One instance only: the cache and the limit per player are then shared by everybody. */
exports.fortniteRanked = onRequest(
  { region: 'europe-west1', secrets: [API_FORTNITE_COM_KEY], maxInstances: 1, memory: '256MiB', timeoutSeconds: 30 },
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
    const m = String(req.get('Authorization') || '').match(/^Bearer (.+)$/);
    if (!m) return res.status(401).json({ error: 'auth' });
    let uid;
    try { ready(); uid = (await getAuth().verifyIdToken(m[1])).uid; } catch { return res.status(401).json({ error: 'auth' }); }
    if (rateLimited(`fortniteRanked:${uid}`, Date.now(), RANKED_RATE)) return res.status(429).json({ error: 'too_many' });
    try {
      const r = await rankedApi().get({ accountId: (req.query || {}).accountId, uid, db: adminDb(), now: Date.now() });
      return res.status(r.code).json(r.body);
    } catch (err) {
      console.warn('fortniteRanked:', err && err.message);
      return res.status(502).json({ error: 'upstream' });
    }
  },
);

let tw = null;
const twitchApi = () => tw || (tw = twitch.makeTwitch({ fetch, secret: () => TWITCH_CLIENT_SECRET.value() }));

/** Same frame as fortniteStats: POST only, Firebase token (Google), per-player limit. */
function twitchEndpoint(name, run, maxPerMin) {
  return onRequest(
    { region: 'europe-west1', secrets: [TWITCH_CLIENT_SECRET], maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 },
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
      const uid = await googleUid(req);
      if (!uid) return res.status(401).json({ error: 'auth' });
      if (rateLimited(`${name}:${uid}`, Date.now(), maxPerMin)) return res.status(429).json({ error: 'too_many' });
      try {
        const r = await run({ uid, db: adminDb(), tw: twitchApi(), now: Date.now() });
        return res.status(r.code).json(r.body);
      } catch (err) {
        console.warn(`${name}:`, err && err.message);
        return res.status(502).json({ error: 'upstream' });
      }
    },
  );
}

exports.twitchLinkStart = twitchEndpoint('twitchLinkStart', twitch.linkStart, 6);
exports.twitchLinkPoll = twitchEndpoint('twitchLinkPoll', twitch.linkPoll, 30); // the app asks every 5 s or more
exports.twitchUnlink = twitchEndpoint('twitchUnlink', twitch.unlink, 10);

/* ---------------- Discord / Epic Games / YouTube (links.js) ---------------- */
/** Secrets of each link. Only the links with a client ID in links-config.js are deployed, so only their secrets are needed. */
const LINK_SECRETS = { discord: ['DISCORD_CLIENT_SECRET', 'DISCORD_BOT_TOKEN'], epic: ['EPIC_CLIENT_SECRET'], youtube: ['YOUTUBE_CLIENT_SECRET', 'YOUTUBE_API_KEY'] };
const LINKS_ON = links.PROVIDERS.filter((p) => LINKS_CFG[p] && LINKS_CFG[p].clientId);
const SECRETS = {};
for (const p of LINKS_ON) for (const n of LINK_SECRETS[p]) SECRETS[n] = defineSecret(n);
const LINK_SECRET_LIST = Object.values(SECRETS);
const linkProviders = () => links.makeProviders({ fetch, cfg: LINKS_CFG, secret: (n) => (SECRETS[n] ? SECRETS[n].value() : '') });

/** linkProviders (public, GET): which links are switched on, so the launcher can show « bientôt disponible ». */
exports.linkProviders = onRequest({ region: 'europe-west1', maxInstances: 2, memory: '256MiB', timeoutSeconds: 10 }, (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ providers: LINKS_ON });
});

if (LINKS_ON.length) {
  /** Same frame as Twitch: POST only, Firebase token (Google), per-player limit. */
  const linkEndpoint = (name, run, maxPerMin) => onRequest(
    { region: 'europe-west1', secrets: LINK_SECRET_LIST, maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 },
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
      const uid = await googleUid(req);
      if (!uid) return res.status(401).json({ error: 'auth' });
      if (rateLimited(`${name}:${uid}`, Date.now(), maxPerMin)) return res.status(429).json({ error: 'too_many' });
      try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const r = await run({ uid, db: adminDb(), P: linkProviders(), body, now: Date.now() });
        return res.status(r.code).json(r.body);
      } catch (err) {
        console.warn(`${name}:`, err && err.message);
        return res.status(502).json({ error: 'upstream' });
      }
    },
  );
  exports.linkStart = linkEndpoint('linkStart', links.linkStart, 6);
  exports.linkPoll = linkEndpoint('linkPoll', links.linkPoll, 40); // the app asks every 2 s or more
  exports.linkUnlink = linkEndpoint('linkUnlink', links.linkUnlink, 10);

  /** linkReturn (public, GET): the return address pasted in the Discord, Epic and Google portals. */
  exports.linkReturn = onRequest(
    { region: 'europe-west1', secrets: LINK_SECRET_LIST, maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 },
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      res.set('Referrer-Policy', 'no-referrer');
      if (req.method !== 'GET') return res.status(405).send('');
      if (rateLimited(`linkReturn:${req.ip}`, Date.now(), 30)) return res.status(429).type('html').send(links._test.page(429, 'fr', 'upstream').html);
      try {
        const r = await links.linkReturn({ query: req.query, db: adminDb(), P: linkProviders(), now: Date.now() });
        return res.status(r.code).type('html').send(r.html);
      } catch (err) {
        console.warn('linkReturn:', err && err.message);
        return res.status(502).type('html').send(links._test.page(502, 'fr', 'upstream').html);
      }
    },
  );
}

/** Fortnite summary of a linked Epic account, for the profile and the friends' preview (cached 6 h in epicStats/{uid}). */
const EPIC_STATS_MS = 6 * 3600 * 1000;
function statsSummary(data) {
  const o = data && data.stats && data.stats.all && data.stats.all.overall;
  if (!o) return null;
  return { wins: o.wins || 0, kills: o.kills || 0, matches: o.matches || 0, kd: Math.round((o.kd || 0) * 100) / 100, winRate: Math.round((o.winRate || 0) * 10) / 10, level: data.battlePass ? data.battlePass.level : null };
}
if (LINKS_ON.includes('epic')) {
  exports.epicStats = onRequest(
    { region: 'europe-west1', secrets: [FORTNITE_API_KEY], maxInstances: 3, memory: '256MiB', timeoutSeconds: 20 },
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
      const uid = await googleUid(req);
      if (!uid) return res.status(401).json({ error: 'auth' });
      if (rateLimited(`epicStats:${uid}`, Date.now(), 30)) return res.status(429).json({ error: 'too_many' });
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const target = /^[A-Za-z0-9_-]{6,128}$/.test(String(body.uid || '')) ? String(body.uid) : uid;
      const db = adminDb();
      try {
        if (target !== uid && !(await db.get(`friends/${target}/${uid}`))) return res.status(403).json({ error: 'auth' }); // the player and their friends only
        const link = await db.get(`epic/${target}`);
        if (!link || !/^[a-f0-9]{32}$/.test(String(link.id))) return res.json({ ok: true, stats: null });
        const cached = await db.get(`epicStats/${target}`);
        if (cached && cached.id === link.id && Date.now() - cached.at < EPIC_STATS_MS) return res.json({ ok: true, stats: cached });
        const apiKey = String(FORTNITE_API_KEY.value() || '').trim();
        const r = await fetch(statsUrl({ accountId: link.id, timeWindow: 'lifetime' }), { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(12000) });
        if (!r.ok) { const e = upstreamError(r.status); return res.status(e.code).json({ error: e.error }); }
        const j = await r.json().catch(() => null);
        const sum = j && j.data ? statsSummary(compact(j.data)) : null;
        if (!sum) return res.json({ ok: true, stats: null });
        const out = { ...sum, id: link.id, at: Date.now() };
        await db.update({ [`epicStats/${target}`]: Object.fromEntries(Object.entries(out).filter(([, v]) => v !== null)) });
        return res.json({ ok: true, stats: out });
      } catch (err) {
        console.warn('epicStats:', err && err.message);
        return res.status(502).json({ error: 'upstream' });
      }
    },
  );
}

exports.twitchLiveCheck = onSchedule(
  { schedule: 'every 2 minutes', region: 'europe-west1', secrets: [TWITCH_CLIENT_SECRET, ...(SECRETS.YOUTUBE_API_KEY ? [SECRETS.YOUTUBE_API_KEY] : [])], maxInstances: 1, memory: '256MiB', timeoutSeconds: 60, retryCount: 0 },
  async () => {
    const now = Date.now();
    const db = adminDb();
    const r = await twitch.liveCheck({ db, tw: twitchApi(), now });
    if (r.writes) console.log(`twitchLiveCheck: ${r.linked} linked, ${r.live} live, ${r.writes} writes`);
    const tick = Math.floor(now / 120000);
    // YouTube every 6 minutes (one run in three): RSS feeds (free) + videos.list (1 quota unit per 50 videos)
    if (LINKS_ON.includes('youtube') && tick % 3 === 0) {
      try {
        const y = await links.youtubeCheck({ db, yd: linkProviders().youtubeData, now });
        if (y.writes || y.units) console.log(`youtubeCheck: ${y.channels} channels, ${y.units} units, ${y.writes} writes`);
      } catch (e) { console.warn('youtubeCheck:', e && e.message); }
    }
    if (LINKS_ON.length && tick % 30 === 0) await links.cleanStates({ db, now }).catch(() => 0); // every hour
  },
);

/**
 * « Toi et la communauté » (community.js): once a day at 00:50, just before the Linkgeek day (and, on Monday, the week)
 * turns at 1:00 in Paris. Anonymous figures only, from the cards of the players who take part.
 */
exports.communityStats = onSchedule(
  { schedule: '50 0 * * *', timeZone: 'Europe/Paris', region: 'europe-west1', maxInstances: 1, memory: '256MiB', timeoutSeconds: 120, retryCount: 1 },
  async () => {
    const r = await community.run({ db: adminDb(), now: Date.now() });
    console.log(`communityStats: ${r.members} players, week ${r.week ? 'yes' : 'no'}, ${r.games} games`);
  },
);

// for the tests only
exports._test = { compact, checkParams, statsUrl, statsSummary, rateLimited, upstreamError, twitch: twitch._test, links: links._test };
