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
 */
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const FORTNITE_API_KEY = defineSecret('FORTNITE_API_KEY');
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
  const name = String(q.name || '').trim();
  if (!name || name.length > 64) return { error: 'invalid_name' };
  const accountType = ACCOUNT_TYPES.includes(q.accountType) ? q.accountType : 'epic';
  const timeWindow = TIME_WINDOWS.includes(q.timeWindow) ? q.timeWindow : 'lifetime';
  return { name, accountType, timeWindow };
}

function rateLimited(uid, now = Date.now()) {
  const list = (hits.get(uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX) { hits.set(uid, list); return true; }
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
    const key = `${p.name.toLowerCase()}|${p.accountType}|${p.timeWindow}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return res.json({ ...hit.body, cachedAt: hit.at });

    // 3. fortnite-api.com, with the secret key
    const url = `${API}?${new URLSearchParams({ name: p.name, accountType: p.accountType, timeWindow: p.timeWindow })}`;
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

// for the tests only
exports._test = { compact, checkParams, rateLimited, upstreamError };
